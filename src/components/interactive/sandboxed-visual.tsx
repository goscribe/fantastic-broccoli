"use client";

import { useEffect, useMemo, useReducer, useRef, useState } from "react";
import type { ReadingVisualFigure } from "@/types";
import { MathText } from "@/components/ui/markdown-text";
import {
  READY_TIMEOUT_MS,
  VISUAL_SANDBOX,
  buildVisualDocument,
  nextVisualState,
  readVisualMessage,
  runnableCode,
  safeFallbackSvg,
  type VisualEvent,
  type VisualState,
} from "@/lib/visual-sandbox";

function hasWebGL(): boolean {
  try {
    const canvas = document.createElement("canvas");
    return !!(canvas.getContext("webgl2") || canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

/** The static view: fallback PNG, else the inline SVG, with its alt text. */
function VisualFallback({ figure, className }: { figure: ReadingVisualFigure; className?: string }) {
  const svg = safeFallbackSvg(figure.fallbackSvg);
  if (figure.fallbackPng?.startsWith("data:image/png;base64,")) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={figure.fallbackPng} alt={figure.alt} className={className ?? "mx-auto block h-auto max-w-full"} />;
  }
  if (svg) {
    return (
      <div
        role="img"
        aria-label={figure.alt}
        className={className ?? "mx-auto max-w-full [&>svg]:h-auto [&>svg]:max-w-full"}
        // Checked by safeFallbackSvg: no scripts, event handlers or external references.
        dangerouslySetInnerHTML={{ __html: svg }}
      />
    );
  }
  return <p className="px-3.5 py-3 text-sm text-muted-foreground">{figure.alt}</p>;
}

/**
 * A model-written 3D or interactive visual inside a reading (see
 * lib/visual-sandbox.ts for the isolation). The frame is only created when
 * the reading scrolls near it; it is replaced by its static fallback if it
 * throws, has not rendered within READY_TIMEOUT_MS, needs WebGL the device
 * lacks, or when printing.
 */
export function SandboxedVisual({ figure, staticOnly = false }: { figure: ReadingVisualFigure; staticOnly?: boolean }) {
  const holder = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const runnable = !staticOnly && runnableCode(figure.code);
  const [state, dispatch] = useReducer(
    (s: VisualState, e: VisualEvent) => nextVisualState(s, e),
    runnable ? "idle" : "fallback",
  );
  const [height, setHeight] = useState(320);
  const doc = useMemo(() => buildVisualDocument(figure.code, figure.libs), [figure.code, figure.libs]);

  // Lazy: only near the viewport.
  useEffect(() => {
    if (state !== "idle" || !holder.current) return;
    if (figure.kind === "3d" && !hasWebGL()) {
      dispatch({ kind: "no-webgl" });
      return;
    }
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) dispatch({ kind: "visible" });
    }, { rootMargin: "300px 0px" });
    io.observe(holder.current);
    return () => io.disconnect();
  }, [state, figure.kind]);

  // Messages from this frame only; a timeout if it never renders.
  useEffect(() => {
    if (state !== "loading" && state !== "live") return;
    const onMessage = (e: MessageEvent) => {
      const message = readVisualMessage(e, frame.current?.contentWindow);
      if (!message) return;
      if (message.type !== "error") setHeight(message.height);
      dispatch({ kind: "message", message });
    };
    window.addEventListener("message", onMessage);
    const timer = state === "loading" ? window.setTimeout(() => dispatch({ kind: "timeout" }), READY_TIMEOUT_MS) : undefined;
    return () => {
      window.removeEventListener("message", onMessage);
      if (timer) window.clearTimeout(timer);
    };
  }, [state]);

  const live = state === "loading" || state === "live";
  return (
    <figure ref={holder} className="my-2 overflow-hidden rounded-xl border border-border bg-card animate-fade-up" data-visual-state={state}>
      {live && (
        <iframe
          ref={frame}
          title={figure.title || figure.alt}
          sandbox={VISUAL_SANDBOX}
          srcDoc={doc}
          referrerPolicy="no-referrer"
          loading="lazy"
          style={{ height, visibility: state === "live" ? "visible" : "hidden" }}
          className="w-full border-0 bg-white print:hidden"
        />
      )}
      {/* Fallback: shown when not live, and always in print/export. */}
      <div className={live ? "hidden print:block" : "p-2"}>
        <VisualFallback figure={figure} />
      </div>
      {(figure.title || figure.alt) && (
        <figcaption className="px-3.5 py-2 text-[11px] text-muted-foreground border-t border-border">
          <MathText text={figure.title || figure.alt} />
          <span className="sr-only"> {figure.alt}</span>
        </figcaption>
      )}
    </figure>
  );
}
