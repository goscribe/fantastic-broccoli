/**
 * Runs inside the page (page.evaluate). Finds layout overflow defects in what
 * is on screen now. Pure DOM + computed style; no app knowledge. Every
 * finding names its element with a short CSS-ish path so the allow-list and
 * the report can refer to it.
 */
export type OverflowRule =
  | "page-hscroll"
  | "page-escape"
  | "render-error"
  | "clipped"
  | "no-scroll"
  | "text-overflow"
  | "off-viewport"
  | "covered";

export interface Finding {
  rule: OverflowRule;
  /** The element with the problem. */
  target: string;
  /** The container that clips / the floating element that covers. */
  by?: string;
  detail: string;
  /** Viewport rect of the target, for the screenshot. */
  rect: { x: number; y: number; width: number; height: number };
}

export function detectOverflow(opts: { cover: boolean } = { cover: true }): Finding[] {
  const vw = document.documentElement.clientWidth;
  const vh = window.innerHeight;
  const out: Finding[] = [];
  const seen = new Set<string>();

  const describe = (el: Element): string => {
    const parts: string[] = [];
    let cur: Element | null = el;
    for (let depth = 0; cur && depth < 3 && cur !== document.body; depth++) {
      const tag = cur.tagName.toLowerCase();
      const id = cur.id ? `#${cur.id}` : "";
      const testid = cur.getAttribute("data-testid") ? `[data-testid=${cur.getAttribute("data-testid")}]` : "";
      const cls = typeof cur.className === "string" ? cur.className.trim().split(/\s+/).filter((c) => c && !c.includes(":") && !c.includes("[")).slice(0, 3).map((c) => `.${c}`).join("") : "";
      parts.unshift(`${tag}${id}${testid}${cls}`);
      if (id || testid) break;
      cur = cur.parentElement;
    }
    const text = (el.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 40);
    return `${parts.join(" > ")}${text ? ` "${text}"` : ""}`;
  };

  const push = (f: Finding) => {
    const key = `${f.rule}|${f.target}|${f.by ?? ""}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push(f);
  };
  const rectOf = (r: DOMRect) => ({ x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height) });

  const isVisible = (el: Element): boolean => {
    const s = getComputedStyle(el);
    if (s.display === "none" || s.visibility === "hidden" || Number(s.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };
  const hiddenFromUsers = (el: Element): boolean => !!el.closest('[aria-hidden="true"],.sr-only,[hidden],[inert],template,nextjs-portal');

  // 1. Horizontal page scroll.
  const root = document.scrollingElement ?? document.documentElement;
  if (root.scrollWidth > root.clientWidth + 1) {
    // Name the widest culprit.
    let worst: Element | null = null;
    let right = vw;
    for (const el of Array.from(document.body.querySelectorAll("*"))) {
      const r = el.getBoundingClientRect();
      if (r.right > right + 1 && isVisible(el)) {
        right = r.right;
        worst = el;
      }
    }
    push({ rule: "page-hscroll", target: worst ? describe(worst) : "html", detail: `page scrolls sideways: ${root.scrollWidth}px content in ${root.clientWidth}px`, rect: worst ? rectOf(worst.getBoundingClientRect()) : { x: 0, y: 0, width: vw, height: vh } });
  }

  // 1b. The app is a fixed-height shell with its own scroller, yet the page
  // itself scrolls: something positioned against the page (an absolute
  // element with no positioned ancestor) escaped the shell. Scrolling past
  // the shell's end then slides it up and shows blank page below.
  const bodyH = document.body.getBoundingClientRect().height;
  if (root.scrollHeight > root.clientHeight + 1 && bodyH <= vh + 1) {
    const culprit = Array.from(document.body.querySelectorAll<HTMLElement>("*"))
      .filter((el) => getComputedStyle(el).position === "absolute" && (el.offsetParent === null || el.offsetParent === document.body) && el.getBoundingClientRect().bottom > vh + 1)
      .sort((a, b) => b.getBoundingClientRect().bottom - a.getBoundingClientRect().bottom)[0];
    push({ rule: "page-escape", target: culprit ? describe(culprit) : "html", detail: `page scrolls ${root.scrollHeight - root.clientHeight}px past a ${Math.round(bodyH)}px app shell (blank space below it)`, rect: { x: 0, y: Math.max(0, vh - 40), width: vw, height: 40 } });
  }

  // 0. The page crashed into the error boundary: nothing real to audit.
  const alert = document.querySelector<HTMLElement>('[role="alert"] h1');
  if (alert && /something went wrong/i.test(alert.textContent ?? "")) {
    push({ rule: "render-error", target: describe(alert), detail: "the route rendered the error boundary (missing mock fixture or a crash)", rect: rectOf(alert.getBoundingClientRect()) });
  }

  // Things a person reads or uses.
  const subjects = Array.from(document.body.querySelectorAll<HTMLElement>("button, a[href], input:not([type=hidden]), select, textarea, [role=button], [role=radio], h1, h2, h3, p, li, label, td, th, span, dt, dd, figcaption")).filter((el) => {
    if (hiddenFromUsers(el) || !isVisible(el)) return false;
    // Text-bearing spans only (not icon wrappers).
    if (el.tagName === "SPAN" && !Array.from(el.childNodes).some((n) => n.nodeType === 3 && n.textContent!.trim())) return false;
    return true;
  });

  const overflowOf = (s: CSSStyleDeclaration, axis: "x" | "y") => (axis === "x" ? s.overflowX : s.overflowY);

  for (const el of subjects) {
    const r = el.getBoundingClientRect();
    // 2/3. Clipped by an ancestor (overflow hidden/clip, or a scroller that cannot scroll that way).
    for (let a = el.parentElement; a && a !== document.documentElement; a = a.parentElement) {
      const s = getComputedStyle(a);
      if (s.overflowX === "visible" && s.overflowY === "visible") continue;
      const ar = a.getBoundingClientRect();
      for (const axis of ["x", "y"] as const) {
        const ov = overflowOf(s, axis);
        if (ov === "visible") continue;
        const past = axis === "x" ? Math.max(ar.left - r.left, r.right - ar.right) : Math.max(ar.top - r.top, r.bottom - ar.bottom);
        if (past <= 2) continue;
        // Wholly outside: a carousel slide, a closed drawer, an off-screen row. Only partly cut text is a defect.
        const outside = axis === "x" ? r.right <= ar.left || r.left >= ar.right : r.bottom <= ar.top || r.top >= ar.bottom;
        const scrollable = (ov === "auto" || ov === "scroll") && (axis === "x" ? a.scrollWidth > a.clientWidth : a.scrollHeight > a.clientHeight);
        if (scrollable) break; // the reader can scroll to it
        if (ov === "auto" || ov === "scroll") {
          if (!outside) push({ rule: "no-scroll", target: describe(el), by: describe(a), detail: `${axis}: cut ${Math.round(past)}px inside a scroller that cannot scroll`, rect: rectOf(r) });
        } else if (!outside) {
          const s2 = getComputedStyle(el);
          const ellipsis = s2.textOverflow === "ellipsis" || s.textOverflow === "ellipsis" || s2.webkitLineClamp !== "none" || s.webkitLineClamp !== "none";
          if (!ellipsis) push({ rule: "clipped", target: describe(el), by: describe(a), detail: `${axis}: ${Math.round(past)}px cut off by overflow:${ov}`, rect: rectOf(r) });
        }
      }
      break; // the nearest clipping ancestor decides
    }

    // 4. Text that spills out of its own box (no wrap, no ellipsis).
    const s = getComputedStyle(el);
    // Measured on the element's own text runs (not scrollWidth, which also
    // counts a rotated icon or a child's shadow).
    if (s.display !== "inline" && s.overflowX === "visible" && el.clientWidth > 0 && s.textOverflow !== "ellipsis") {
      let past = 0;
      for (const n of Array.from(el.childNodes)) {
        if (n.nodeType !== 3 || !n.textContent!.trim()) continue;
        const range = document.createRange();
        range.selectNodeContents(n);
        for (const tr of Array.from(range.getClientRects())) past = Math.max(past, tr.right - r.right, r.left - tr.left);
      }
      if (past > 2) push({ rule: "text-overflow", target: describe(el), detail: `text runs ${Math.round(past)}px past its ${Math.round(r.width)}px box`, rect: rectOf(r) });
    }

    // 5. Outside the viewport sideways (and not in something that scrolls sideways).
    if (r.right > vw + 1 || r.left < -1) {
      let inScroller = false;
      let offCanvas = false;
      for (let a = el.parentElement; a; a = a.parentElement) {
        const as = getComputedStyle(a);
        if (/(auto|scroll)/.test(as.overflowX) && a.scrollWidth > a.clientWidth) inScroller = true;
        const ar = a.getBoundingClientRect();
        if ((ar.right <= 0 || ar.left >= vw) && ar.width > 0) offCanvas = true; // a closed drawer
      }
      if (!inScroller && !offCanvas && !(r.right <= 0 || r.left >= vw)) push({ rule: "off-viewport", target: describe(el), detail: `spans x ${Math.round(r.left)}..${Math.round(r.right)} in a ${vw}px viewport`, rect: rectOf(r) });
    }
  }

  // 6. Floating things (fixed, not a top bar, not a full-screen dialog) over controls.
  const floaters = Array.from(document.body.querySelectorAll<HTMLElement>("*")).filter((el) => {
    const s = getComputedStyle(el);
    if (s.position !== "fixed" || !isVisible(el) || hiddenFromUsers(el)) return false;
    const r = el.getBoundingClientRect();
    if (r.top < 72) return false; // top bars and anything anchored at the top
    if (r.width * r.height > vw * vh * 0.6) return false; // a modal / full-screen sheet
    if (s.pointerEvents === "none") return false;
    return true;
  });
  if (opts.cover && floaters.length) {
    const controls = Array.from(document.body.querySelectorAll<HTMLElement>("button, a[href], input:not([type=hidden]), select, textarea, [role=button], [role=radio]")).filter((c) => isVisible(c) && !hiddenFromUsers(c));
    for (const c of controls) {
      const cr = c.getBoundingClientRect();
      if (cr.bottom <= 0 || cr.top >= vh || cr.right <= 0 || cr.left >= vw) continue;
      for (const f of floaters) {
        if (f.contains(c) || c.contains(f)) continue;
        const fr = f.getBoundingClientRect();
        if (cr.right <= fr.left || cr.left >= fr.right || cr.bottom <= fr.top || cr.top >= fr.bottom) continue;
        const cx = Math.min(Math.max((cr.left + cr.right) / 2, 0), vw - 1);
        const cy = Math.min(Math.max((cr.top + cr.bottom) / 2, 0), vh - 1);
        const hit = document.elementFromPoint(cx, cy);
        if (hit && f.contains(hit)) push({ rule: "covered", target: describe(c), by: describe(f), detail: "a floating element sits over this control's centre", rect: rectOf(cr) });
      }
    }
  }
  return out;
}

/** Scroll every scroller (and the page) to its end: what is covered there cannot be scrolled clear. */
export function scrollAllToEnd(): void {
  const els = [document.scrollingElement!, ...Array.from(document.querySelectorAll<HTMLElement>("*")).filter((el) => /(auto|scroll)/.test(getComputedStyle(el).overflowY) && el.scrollHeight > el.clientHeight + 4)];
  for (const el of els) el.scrollTop = el.scrollHeight;
}
