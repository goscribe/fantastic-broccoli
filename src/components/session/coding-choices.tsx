"use client";

import { useId } from "react";
import { CODING_DIFFICULTIES, CODING_PROPORTIONS, codingEffectKey, type CodingAnswer, type CodingStartOptions } from "@/lib/start-step";
import { useI18n } from "@/lib/i18n";
import "@/lib/i18n/coding";
import { cn } from "@/lib/utils";

/** What the sheet starts with: the remembered answers, else half coding at exam level. */
export function initialCodingAnswer(options: CodingStartOptions | undefined): CodingAnswer {
  if (!options) return {};
  return {
    proportion: options.proportion ?? "half",
    language: options.language ?? options.languageOptions[0] ?? null,
    difficulty: options.difficulty ?? "exam",
  };
}

/**
 * "How much of this session should be coding?" with the language (only when
 * the course allows several) and how hard, as chips. Used on the start step
 * and in the subject's settings; the parent decides when to save.
 */
export function CodingChoices({
  options,
  value,
  onChange,
  showAll = false,
}: {
  options: Pick<CodingStartOptions, "askLanguage" | "askDifficulty" | "languageOptions" | "why">;
  value: CodingAnswer;
  onChange: (next: CodingAnswer) => void;
  /** Settings: every choice, not only the ones not answered yet. */
  showAll?: boolean;
}) {
  const { t } = useI18n();
  const id = useId();
  const proportion = value.proportion ?? "half";
  const coding = proportion !== "none";
  const showLanguage = coding && options.languageOptions.length > 1 && (showAll || options.askLanguage);
  const showDifficulty = coding && (showAll || options.askDifficulty);

  return (
    <div className="space-y-3">
      <fieldset>
        <legend className="text-ui font-extrabold text-foreground">{t("coding.howMuch")}</legend>
        <p className="mt-0.5 text-small leading-[1.35] text-muted-foreground">{t(`coding.why.${options.why}`)}</p>
        <div className="mt-2 grid grid-cols-4 gap-1.5" role="radiogroup">
          {CODING_PROPORTIONS.map((p) => (
            <Chip key={p} name={`${id}-proportion`} on={proportion === p} onSelect={() => onChange({ ...value, proportion: p })} data-proportion={p} wide>
              {t(`coding.proportion.${p}`)}
            </Chip>
          ))}
        </div>
        <p className="mt-2 min-h-[20px] text-small font-semibold leading-[1.35] text-muted-foreground" aria-live="polite" data-coding-effect>
          {t(codingEffectKey(proportion))}
        </p>
      </fieldset>

      {showLanguage && (
        <fieldset>
          <legend className="text-ui font-extrabold text-foreground">{t("coding.language")}</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {options.languageOptions.map((l) => (
              <Chip key={l} name={`${id}-language`} on={value.language === l} onSelect={() => onChange({ ...value, language: l })}>
                {t(`coding.lang.${l}`)}
              </Chip>
            ))}
          </div>
        </fieldset>
      )}

      {showDifficulty && (
        <fieldset>
          <legend className="text-ui font-extrabold text-foreground">{t("coding.difficulty")}</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {CODING_DIFFICULTIES.map((d) => (
              <Chip key={d} name={`${id}-difficulty`} on={(value.difficulty ?? "exam") === d} onSelect={() => onChange({ ...value, difficulty: d })}>
                {t(`coding.difficulty.${d}`)}
              </Chip>
            ))}
          </div>
        </fieldset>
      )}

      {!showAll && <p className="text-caption leading-[1.35] text-muted-foreground">{t("coding.changeLater")}</p>}
    </div>
  );
}

function Chip({
  name,
  on,
  onSelect,
  children,
  wide,
  ...rest
}: {
  name: string;
  on: boolean;
  onSelect: () => void;
  children: React.ReactNode;
  wide?: boolean;
  [data: `data-${string}`]: string;
}) {
  return (
    <label
      {...rest}
      className={cn(
        "inline-flex min-h-10 cursor-pointer items-center justify-center rounded-full border-2 px-3.5 text-center text-small font-extrabold leading-tight transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-foreground",
        wide && "px-1.5",
        on ? "border-foreground bg-foreground text-background" : "border-border text-foreground hover:border-border-strong",
      )}
    >
      <input type="radio" name={name} className="sr-only" checked={on} onChange={onSelect} />
      {children}
    </label>
  );
}
