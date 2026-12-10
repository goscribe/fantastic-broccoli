import { registerTranslations } from "../i18n-registry";

// A Quick 5's wait screen (src/app/workspace/[id]/session/[sessionId]/page.tsx),
// its confidence question when it is switched on (src/components/session/wait-confidence.tsx,
// off by default: ASK_QUICK5_CONFIDENCE) and its end screen (its score out of 5 and the
// harder-questions line). Imported for side effect. English only for now, except the wait line.
//
// The questions are Scribe's own multiple-choice questions, not written in any board's paper
// format, so nothing here says "exam" or "exam-level"; and there is no warm-up to promise.
const en = {
  "quick5Conf.whileWriting": "While your 5 questions are written",
  "quick5Conf.whileWritingSession": "While your session is written",
  "quick5Conf.ready": "Your 5 questions are ready",
  "quick5Conf.picks": "Your answer picks which 5 questions you get.",
  "quick5Conf.next.gentle": "The notes first, then one easier question to start.",
  "quick5Conf.next.standard": "Straight into the questions.",

  // The wait for a Quick 5 that was not written ahead: no question to answer, just what is happening.
  "quick5Wait.writing": "Writing your 5 questions on {topic}…",
  "quick5Wait.writingThis": "Writing your 5 questions…",

  "quick5Conf.saidGot": "You said {a}/10. You got {b}/{n}.",
  // "Harder" = the medium and hard questions after an easy first one (only a student struggling on the topic gets one).
  "quick5Conf.examLevel": "{r} of {n} harder questions right.",
  "quick5Conf.examLevelMissed": "Those go a step beyond the first question, so missing some is normal. They show exactly what to practise next.",
  "quick5Conf.examLevelAll": "Those go a step beyond the first question. Nicely done.",
  // The standard mix (all medium and hard): the hard ones only.
  "quick5Conf.hardLine": "{r} of {n} hard questions right.",
  "quick5Conf.hardLineMissed": "The hard ones are meant to stretch you, so missing some is normal. They show exactly what to practise next.",
  "quick5Conf.hardLineAll": "Even the hard ones. Nicely done.",
};

registerTranslations(en, {
  es: { "quick5Wait.writing": "Escribiendo tus 5 preguntas sobre {topic}…", "quick5Wait.writingThis": "Escribiendo tus 5 preguntas…" },
  fr: { "quick5Wait.writing": "Rédaction de tes 5 questions sur {topic}…", "quick5Wait.writingThis": "Rédaction de tes 5 questions…" },
  de: { "quick5Wait.writing": "Deine 5 Fragen zu {topic} werden geschrieben…", "quick5Wait.writingThis": "Deine 5 Fragen werden geschrieben…" },
  zh: { "quick5Wait.writing": "正在为「{topic}」编写你的 5 道题…", "quick5Wait.writingThis": "正在编写你的 5 道题…" },
  hi: { "quick5Wait.writing": "{topic} पर तुम्हारे 5 सवाल लिखे जा रहे हैं…", "quick5Wait.writingThis": "तुम्हारे 5 सवाल लिखे जा रहे हैं…" },
  tl: { "quick5Wait.writing": "Isinusulat ang 5 tanong mo tungkol sa {topic}…", "quick5Wait.writingThis": "Isinusulat ang 5 tanong mo…" },
});
