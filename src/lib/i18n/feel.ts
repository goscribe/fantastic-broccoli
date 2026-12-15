import { registerTranslations } from "../i18n-registry";

// The session's momentum row (session-feel.tsx): the cat on the progress bar,
// what it says after an answer, and the points counter. Also the end screen's
// score when written marks are part of it. `{n}` and `{c}` are replaced by
// the caller. Imported for side effect by the session components.
registerTranslations(
  {
    "feel.backOnTrack": "Back on track",
    "feel.optionalLeft": "Nice. One optional step left",
    "feel.allRight": "All {n} right",
    "feel.points": "Your points: {n}",
    "feel.marksOf": "{c} of {n} marks",
    "feel.rightOfQuizzes": "{c} of {n} right in quizzes and cards",
  },
  {
    es: {
      "feel.backOnTrack": "Otra vez bien",
      "feel.optionalLeft": "¡Bien! Queda un paso opcional",
      "feel.allRight": "Las {n} correctas",
      "feel.points": "Tus puntos: {n}",
      "feel.marksOf": "{c} de {n} puntos",
      "feel.rightOfQuizzes": "{c} de {n} correctas en tests y tarjetas",
    },
    fr: {
      "feel.backOnTrack": "C'est reparti",
      "feel.optionalLeft": "Bien joué. Il reste une étape facultative",
      "feel.allRight": "Les {n} justes",
      "feel.points": "Tes points : {n}",
      "feel.marksOf": "{c} points sur {n}",
      "feel.rightOfQuizzes": "{c} sur {n} justes aux quiz et aux cartes",
    },
    de: {
      "feel.backOnTrack": "Wieder drin",
      "feel.optionalLeft": "Gut gemacht. Ein optionaler Schritt bleibt",
      "feel.allRight": "Alle {n} richtig",
      "feel.points": "Deine Punkte: {n}",
      "feel.marksOf": "{c} von {n} Punkten",
      "feel.rightOfQuizzes": "{c} von {n} richtig in Quiz und Karten",
    },
    zh: {
      "feel.backOnTrack": "找回状态了",
      "feel.optionalLeft": "不错，还有一个可选步骤",
      "feel.allRight": "{n} 题全对",
      "feel.points": "你的积分：{n}",
      "feel.marksOf": "{n} 分中得 {c} 分",
      "feel.rightOfQuizzes": "选择题和卡片：{n} 题对 {c} 题",
    },
    hi: {
      "feel.backOnTrack": "वापस पटरी पर",
      "feel.optionalLeft": "बढ़िया। एक वैकल्पिक चरण बाकी है",
      "feel.allRight": "सभी {n} सही",
      "feel.points": "आपके पॉइंट: {n}",
      "feel.marksOf": "{n} में से {c} अंक",
      "feel.rightOfQuizzes": "क्विज़ और कार्ड में {n} में से {c} सही",
    },
    tl: {
      "feel.backOnTrack": "Balik sa tama",
      "feel.optionalLeft": "Ayos. May isa pang opsyonal na hakbang",
      "feel.allRight": "Tama lahat ng {n}",
      "feel.points": "Mga puntos mo: {n}",
      "feel.marksOf": "{c} sa {n} marka",
      "feel.rightOfQuizzes": "{c} sa {n} tama sa quiz at cards",
    },
  },
);
