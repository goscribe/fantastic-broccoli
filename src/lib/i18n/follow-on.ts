// Strings for a finished Quick 5 carrying on into its follow-on, and for the
// end screen's choices (lib/follow-on.ts). Imported for side effect by the end screen.

import { registerTranslations } from "../i18n-registry";

const english = {
  "followOn.sub": "About {n} more minutes on {topic}: a reading, then practice.",
  "followOn.subOpen": "Pick up where you left off on {topic}: about {n} minutes left.",
  "followOn.unfinished": "Unfinished: {title}",
  "followOn.unfinishedSub": "~{n} min left",
  "followOn.subWriting": "About {n} more minutes on {topic}. Scribe is still writing it, so there may be a short wait.",
};

registerTranslations(english, {
  es: {
    "followOn.sub": "Unos {n} minutos más sobre {topic}: una lectura y luego práctica.",
    "followOn.subOpen": "Sigue donde lo dejaste en {topic}: quedan unos {n} minutos.",
    "followOn.unfinished": "Sin terminar: {title}",
    "followOn.unfinishedSub": "~{n} min restantes",
    "followOn.subWriting": "Unos {n} minutos más sobre {topic}. Scribe aún la está escribiendo, puede que tengas que esperar un poco.",
  },
  fr: {
    "followOn.sub": "Environ {n} minutes de plus sur {topic} : une lecture, puis de la pratique.",
    "followOn.subOpen": "Reprends là où tu t'étais arrêté sur {topic} : environ {n} minutes restantes.",
    "followOn.unfinished": "Pas terminé : {title}",
    "followOn.unfinishedSub": "~{n} min restantes",
    "followOn.subWriting": "Environ {n} minutes de plus sur {topic}. Scribe l'écrit encore, il peut y avoir une courte attente.",
  },
  de: {
    "followOn.sub": "Etwa {n} Minuten mehr zu {topic}: ein Text, dann Übungen.",
    "followOn.subOpen": "Mach bei {topic} weiter, wo du aufgehört hast: noch etwa {n} Minuten.",
    "followOn.unfinished": "Nicht fertig: {title}",
    "followOn.unfinishedSub": "noch ~{n} Min.",
    "followOn.subWriting": "Etwa {n} Minuten mehr zu {topic}. Scribe schreibt sie noch, es kann kurz dauern.",
  },
});

// The end screen's choices (endChoices): fix what went wrong, continue, or finish. {n}: how many, {m} and {n} min: how long.
registerTranslations(
  {
    "endChoice.fixOne": "Fix your mistake · {m} min",
    "endChoice.fix": "Fix your {n} mistakes · {m} min",
    "endChoice.continue": "Continue studying · {n} min",
    "endChoice.finish": "Finish for today",
  },
  {
    es: {
      "endChoice.fixOne": "Corrige tu error · {m} min",
      "endChoice.fix": "Corrige tus {n} errores · {m} min",
      "endChoice.continue": "Sigue estudiando · {n} min",
      "endChoice.finish": "Terminar por hoy",
    },
    fr: {
      "endChoice.fixOne": "Corrige ton erreur · {m} min",
      "endChoice.fix": "Corrige tes {n} erreurs · {m} min",
      "endChoice.continue": "Continuer à étudier · {n} min",
      "endChoice.finish": "Terminer pour aujourd'hui",
    },
    de: {
      "endChoice.fixOne": "Fehler korrigieren · {m} Min.",
      "endChoice.fix": "{n} Fehler korrigieren · {m} Min.",
      "endChoice.continue": "Weiterlernen · {n} Min.",
      "endChoice.finish": "Für heute fertig",
    },
    zh: {
      "endChoice.fixOne": "订正你的错题 · {m} 分钟",
      "endChoice.fix": "订正你的 {n} 道错题 · {m} 分钟",
      "endChoice.continue": "继续学习 · {n} 分钟",
      "endChoice.finish": "今天就到这里",
    },
    hi: {
      "endChoice.fixOne": "अपनी गलती सुधारें · {m} मिनट",
      "endChoice.fix": "अपनी {n} गलतियाँ सुधारें · {m} मिनट",
      "endChoice.continue": "पढ़ाई जारी रखें · {n} मिनट",
      "endChoice.finish": "आज के लिए बस",
    },
    tl: {
      "endChoice.fixOne": "Itama ang mali mo · {m} min",
      "endChoice.fix": "Itama ang {n} mali mo · {m} min",
      "endChoice.continue": "Ituloy ang pag-aaral · {n} min",
      "endChoice.finish": "Tapusin muna para ngayong araw",
    },
  },
);
