// Session and deck titles the app writes itself (the server names the rest).
// They are study content, so they follow the subject's content language
// (lib/content-language.ts `titleLanguage`), not only the UI locale: a
// French subject in an English UI gets "Optique : tous les thèmes".
// `{subject}`, `{first}`, `{n}` are replaced by the caller. Imported for side
// effect by lib/subject-page.ts.

import { registerTranslations } from "../i18n-registry";

const english = {
  "title.allTopics": "{subject}: all topics",
  "title.andMore": "{first} + {n} more",
  "title.thisSubject": "This subject",
  "title.review": "Review: {subject}",
};

registerTranslations(english, {
  es: {
    "title.allTopics": "{subject}: todos los temas",
    "title.andMore": "{first} y {n} más",
    "title.thisSubject": "Esta asignatura",
    "title.review": "Repaso: {subject}",
  },
  fr: {
    "title.allTopics": "{subject} : tous les thèmes",
    "title.andMore": "{first} et {n} autres",
    "title.thisSubject": "Cette matière",
    "title.review": "Révision : {subject}",
  },
  de: {
    "title.allTopics": "{subject}: alle Themen",
    "title.andMore": "{first} und {n} weitere",
    "title.thisSubject": "Dieses Fach",
    "title.review": "Wiederholung: {subject}",
  },
  zh: {
    "title.allTopics": "{subject}：全部主题",
    "title.andMore": "{first} 及另外 {n} 个",
    "title.thisSubject": "本科目",
    "title.review": "复习：{subject}",
  },
  hi: {
    "title.allTopics": "{subject}: सभी टॉपिक",
    "title.andMore": "{first} और {n} अन्य",
    "title.thisSubject": "यह विषय",
    "title.review": "दोहराव: {subject}",
  },
  tl: {
    "title.allTopics": "{subject}: lahat ng paksa",
    "title.andMore": "{first} at {n} pa",
    "title.thisSubject": "Ang asignaturang ito",
    "title.review": "Balik-aral: {subject}",
  },
  ja: {
    "title.allTopics": "{subject}：すべての単元",
    "title.andMore": "{first} ほか{n}件",
    "title.thisSubject": "この科目",
    "title.review": "復習：{subject}",
  },
  ko: {
    "title.allTopics": "{subject}: 전체 주제",
    "title.andMore": "{first} 외 {n}개",
    "title.thisSubject": "이 과목",
    "title.review": "복습: {subject}",
  },
  pt: {
    "title.allTopics": "{subject}: todos os temas",
    "title.andMore": "{first} e mais {n}",
    "title.thisSubject": "Esta disciplina",
    "title.review": "Revisão: {subject}",
  },
  it: {
    "title.allTopics": "{subject}: tutti gli argomenti",
    "title.andMore": "{first} e altri {n}",
    "title.thisSubject": "Questa materia",
    "title.review": "Ripasso: {subject}",
  },
  ar: {
    "title.allTopics": "{subject}: كل المواضيع",
    "title.andMore": "{first} و{n} أخرى",
    "title.thisSubject": "هذه المادة",
    "title.review": "مراجعة: {subject}",
  },
  ru: {
    "title.allTopics": "{subject}: все темы",
    "title.andMore": "{first} и ещё {n}",
    "title.thisSubject": "Этот предмет",
    "title.review": "Повторение: {subject}",
  },
  vi: {
    "title.allTopics": "{subject}: tất cả chủ đề",
    "title.andMore": "{first} và {n} mục khác",
    "title.thisSubject": "Môn học này",
    "title.review": "Ôn tập: {subject}",
  },
  id: {
    "title.allTopics": "{subject}: semua topik",
    "title.andMore": "{first} dan {n} lainnya",
    "title.thisSubject": "Mata pelajaran ini",
    "title.review": "Ulasan: {subject}",
  },
  tr: {
    "title.allTopics": "{subject}: tüm konular",
    "title.andMore": "{first} ve {n} tane daha",
    "title.thisSubject": "Bu ders",
    "title.review": "Tekrar: {subject}",
  },
});
