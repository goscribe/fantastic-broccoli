"use client";

import { useRef } from "react";
import { IndentDecrease, IndentIncrease } from "lucide-react";
import type { CodeLanguage } from "@/types";
import { backspace, indent, insertText, keyBarKeys, lineCount, newline, typeBracket, type Edit } from "@/lib/coding/code-question";
import { useI18n } from "@/lib/i18n";
import "@/lib/i18n/coding";
import { cn } from "@/lib/utils";

const BRACKETS = new Set(["(", "[", "{", ")", "]", "}", '"', "'"]);

/**
 * A small code editor for phones and desktops: monospace, line numbers,
 * Enter keeps the indentation (and indents after `:` or `{`), Tab indents
 * (Shift+Tab dedents), brackets and quotes close themselves. Under it, a key
 * bar types what a phone keyboard hides (Tab, brackets, `:` `=` `;`). Lines
 * do not wrap: a long line scrolls inside the editor, never the page.
 */
export function CodeEditor({
  value,
  onChange,
  language,
  label,
  disabled,
  minLines = 6,
  keys,
}: {
  value: string;
  onChange: (value: string) => void;
  language: CodeLanguage;
  /** Key bar keys instead of the language's (LMC: the mnemonics). */
  keys?: string[];
  label: string;
  disabled?: boolean;
  minLines?: number;
}) {
  const { t } = useI18n();
  const ref = useRef<HTMLTextAreaElement>(null);
  const lines = Math.max(lineCount(value), minLines);

  const apply = (edit: Edit) => {
    onChange(edit.value);
    requestAnimationFrame(() => {
      const el = ref.current;
      if (!el) return;
      el.focus({ preventScroll: true });
      el.setSelectionRange(edit.selectionStart ?? edit.caret, edit.caret);
    });
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const el = e.currentTarget;
    const { selectionStart: s, selectionEnd: end } = el;
    if (e.nativeEvent.isComposing || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === "Tab") {
      e.preventDefault();
      apply(indent(el.value, s, end, e.shiftKey));
    } else if (e.key === "Enter") {
      e.preventDefault();
      apply(newline(el.value, s, end));
    } else if (e.key === "Backspace") {
      const edit = backspace(el.value, s, end);
      if (edit) {
        e.preventDefault();
        apply(edit);
      }
    } else if (BRACKETS.has(e.key)) {
      e.preventDefault();
      apply(typeBracket(el.value, s, end, e.key));
    }
  };

  const typeKey = (key: string) => {
    const el = ref.current;
    if (!el || disabled) return;
    const { selectionStart: s, selectionEnd: end } = el;
    if (key === "\t") apply(indent(el.value, s, end));
    else if (key === "\b") apply(indent(el.value, s, end, true));
    else if (/^[A-Z]{3}$/.test(key)) apply(insertText(el.value, s, end, `${key} `));
    else apply(typeBracket(el.value, s, end, key));
  };

  return (
    <div className={cn("overflow-hidden rounded-[16px] border-2 border-border bg-zinc-50 focus-within:border-foreground dark:bg-zinc-950", disabled && "opacity-80")} data-code-editor>
      <div className="flex max-h-[60vh] overflow-auto">
        <div aria-hidden className="sticky left-0 z-[1] select-none border-r border-border bg-muted/70 py-3 pl-2 pr-2 text-right font-mono text-[16px] leading-[1.6] text-faint tabular-nums sm:text-[15px]">
          {Array.from({ length: lines }, (_, i) => (
            <div key={i}>{i + 1}</div>
          ))}
        </div>
        <textarea
          ref={ref}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={onKeyDown}
          aria-label={label}
          disabled={disabled}
          rows={lines}
          wrap="off"
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          autoComplete="off"
          data-gramm="false"
          className="block min-w-0 flex-1 resize-none overflow-hidden whitespace-pre bg-transparent px-3 py-3 font-mono text-[16px] leading-[1.6] text-foreground outline-none [tab-size:4] sm:text-[15px]"
          style={{ minWidth: `${Math.max(...value.split("\n").map((l) => l.length), 20) + 2}ch` }}
        />
      </div>
      {!disabled && (
        <div className="flex gap-1 overflow-x-auto border-t border-border bg-card px-1.5 py-1.5 [scrollbar-width:none]" role="toolbar" aria-label={t("coding.keys")} data-key-bar>
          <KeyButton label={t("coding.keyTab")} onPress={() => typeKey("\t")}>
            <IndentIncrease className="size-4" aria-hidden />
          </KeyButton>
          <KeyButton label={t("coding.keyDedent")} onPress={() => typeKey("\b")}>
            <IndentDecrease className="size-4" aria-hidden />
          </KeyButton>
          {(keys ?? keyBarKeys(language)).map((k) => (
            <KeyButton key={k} label={k} onPress={() => typeKey(k)}>
              {k}
            </KeyButton>
          ))}
        </div>
      )}
    </div>
  );
}

function KeyButton({ label, onPress, children }: { label: string; onPress: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      tabIndex={-1}
      aria-label={label}
      // Keep the caret (and the phone keyboard) in the editor.
      onMouseDown={(e) => e.preventDefault()}
      onPointerDown={(e) => e.preventDefault()}
      onClick={onPress}
      className="grid h-10 min-w-10 shrink-0 touch-manipulation place-items-center rounded-[10px] border border-border bg-muted/60 px-2 font-mono text-[16px] font-semibold text-foreground hover:bg-muted active:bg-[var(--edge)]"
    >
      {children}
    </button>
  );
}

/** Code to read (predict, trace, the model answer): line numbers, no wrapping, scrolls inside itself. */
export function CodeBlock({ code, className, label }: { code: string; className?: string; label?: string }) {
  const lines = code.replace(/\s+$/, "").split("\n");
  return (
    <figure className={cn("overflow-hidden rounded-[16px] border border-border bg-zinc-50 dark:bg-zinc-950", className)} aria-label={label}>
      <div className="overflow-x-auto">
        <pre className="w-max min-w-full py-3 font-mono text-[14px] leading-[1.6] text-foreground sm:text-[15px]">
          {lines.map((line, i) => (
            <div key={i} className="flex">
              <span aria-hidden className="w-9 shrink-0 select-none pr-3 text-right text-faint tabular-nums">
                {i + 1}
              </span>
              <code className="whitespace-pre pr-4">{line || " "}</code>
            </div>
          ))}
        </pre>
      </div>
    </figure>
  );
}
