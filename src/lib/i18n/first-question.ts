import { registerTranslations } from "../i18n-registry";

// Question one while the rest of a Quick 5 is written (src/lib/first-question.ts,
// src/components/session/mcq-activity.tsx), and the file's own questions. Imported for side effect.
const en = {
  "firstQuestion.writingNext": "Writing question {n}…",
  "firstQuestion.writingNextHint": "It will be here in a moment. Your answers are saved.",
  "firstQuestion.fromYourFile": "From your file",
  "firstQuestion.fromYourFileNumber": "Question {n} from your file",
};

registerTranslations(en, {
  es: {
    "firstQuestion.writingNext": "Escribiendo la pregunta {n}…",
    "firstQuestion.writingNextHint": "Llega en un momento. Tus respuestas están guardadas.",
    "firstQuestion.fromYourFile": "De tu archivo",
    "firstQuestion.fromYourFileNumber": "Pregunta {n} de tu archivo",
  },
  fr: {
    "firstQuestion.writingNext": "Écriture de la question {n}…",
    "firstQuestion.writingNextHint": "Elle arrive dans un instant. Tes réponses sont enregistrées.",
    "firstQuestion.fromYourFile": "De ton fichier",
    "firstQuestion.fromYourFileNumber": "Question {n} de ton fichier",
  },
  de: {
    "firstQuestion.writingNext": "Frage {n} wird geschrieben…",
    "firstQuestion.writingNextHint": "Sie ist gleich da. Deine Antworten sind gespeichert.",
    "firstQuestion.fromYourFile": "Aus deiner Datei",
    "firstQuestion.fromYourFileNumber": "Frage {n} aus deiner Datei",
  },
  zh: {
    "firstQuestion.writingNext": "正在出第 {n} 题…",
    "firstQuestion.writingNextHint": "马上就好。你的答案已保存。",
    "firstQuestion.fromYourFile": "来自你的文件",
    "firstQuestion.fromYourFileNumber": "你文件中的第 {n} 题",
  },
  hi: {
    "firstQuestion.writingNext": "प्रश्न {n} लिखा जा रहा है…",
    "firstQuestion.writingNextHint": "यह बस आने ही वाला है। आपके उत्तर सहेजे गए हैं।",
    "firstQuestion.fromYourFile": "आपकी फ़ाइल से",
    "firstQuestion.fromYourFileNumber": "आपकी फ़ाइल का प्रश्न {n}",
  },
  tl: {
    "firstQuestion.writingNext": "Isinusulat ang tanong {n}…",
    "firstQuestion.writingNextHint": "Darating na ito sandali. Naka-save ang mga sagot mo.",
    "firstQuestion.fromYourFile": "Mula sa file mo",
    "firstQuestion.fromYourFileNumber": "Tanong {n} mula sa file mo",
  },
});
