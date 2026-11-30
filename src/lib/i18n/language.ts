import { registerTranslations } from "@/lib/i18n";

// Language practice: conjugation tables, timed writing, "Your writing".
// Imported for side effect by conjugation-activity, long-answer-activity and the subject page.
registerTranslations(
  {
    "conj.eyebrow": "Verb table · fill in the blanks",
    "conj.pronoun": "Pronoun",
    "conj.form": "Form",
    "conj.optional": "optional",
    "conj.accents": "Accents",
    "conj.check": "Check",
    "conj.checking": "Checking…",
    "conj.next": "Next verb",
    "conj.continue": "Continue",
    "conj.score": "{n} of {total} right",
    "conj.allRight": "All right!",
    "conj.its": "It's {form}",
    "conj.placeholder": "type the form",
    "writing.eyebrow": "Timed writing · {min} min · {lo}–{hi} words",
    "writing.eyebrowNoLength": "Timed writing · {min} min",
    "writing.timedEssay": "Timed answer · {m} marks · {min} min",
    "writing.start": "Start the {min}-minute timer",
    "writing.pause": "Pause",
    "writing.resume": "Resume",
    "writing.left": "left",
    "writing.paused": "Paused",
    "writing.timesUp": "Time's up — finish your sentence and submit.",
    "writing.aim": "aim for {lo}–{hi}",
    "writing.placeholder": "Write your piece here…",
    "writing.corrections": "Corrections",
    "writing.onTime": "Finished in {t} — on time",
    "writing.overTime": "Took {t} — {over} over the timer",
    "writing.kept": "Kept in Your writing on the subject page.",
    "writing.yours": "Your writing",
    "writing.none": "Timed writing and long answers you submit are kept here with their marks.",
    "writing.marks": "{a}/{t} marks",
    "writing.words": "{n} words",
    "studyTopic.cta": "Just study the topic",
    "studyTopic.sub": "Notes only, no questions",
  },
  {
    es: {
      "conj.eyebrow": "Tabla de verbos · completa los huecos", "conj.pronoun": "Pronombre", "conj.form": "Forma", "conj.optional": "opcional", "conj.accents": "Acentos", "conj.check": "Comprobar", "conj.checking": "Comprobando…", "conj.next": "Siguiente verbo", "conj.continue": "Continuar", "conj.score": "{n} de {total} bien", "conj.allRight": "¡Todo bien!", "conj.its": "Es {form}", "conj.placeholder": "escribe la forma",
      "writing.eyebrow": "Escritura con tiempo · {min} min · {lo}–{hi} palabras", "writing.eyebrowNoLength": "Escritura con tiempo · {min} min", "writing.timedEssay": "Respuesta con tiempo · {m} puntos · {min} min", "writing.start": "Iniciar el temporizador de {min} minutos", "writing.pause": "Pausa", "writing.resume": "Seguir", "writing.left": "restantes", "writing.paused": "En pausa", "writing.timesUp": "Se acabó el tiempo: termina la frase y envía.", "writing.aim": "objetivo {lo}–{hi}", "writing.placeholder": "Escribe tu texto aquí…", "writing.corrections": "Correcciones", "writing.onTime": "Terminado en {t}, a tiempo", "writing.overTime": "Tardaste {t}, {over} más del tiempo", "writing.kept": "Guardado en Tus textos, en la página de la asignatura.", "writing.yours": "Tus textos", "writing.none": "Aquí se guardan, con su nota, los textos con tiempo y las respuestas largas que envíes.", "writing.marks": "{a}/{t} puntos", "writing.words": "{n} palabras",
      "studyTopic.cta": "Solo estudiar el tema", "studyTopic.sub": "Solo apuntes, sin preguntas",
    },
  },
);
