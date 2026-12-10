// Strings for the "quiz from my notes" path (lib/quiz-intent): the first
// screen's upload view and the first quiz's end screen. Imported for side
// effect by the components that use these keys. Other languages fall back to
// English (the path's traffic is the English "ai quiz generator" search).

import { registerTranslations } from "../i18n-registry";

const english = {
  "quizPath.signupSubtitle": "Then upload your notes and get your first quiz",
  // From the grade calculator, with a course named (?intent=course).
  "quizPath.courseSignupSubtitle": "Then your free 5-question check on {course} starts straight away",
  "quizPath.courseSignupSubtitleAny": "Then your free 5-question check on your course starts straight away",
  "quizPath.uploadTitle": "Upload your notes for your first quiz",
  "quizPath.uploadLead": "A PDF, slides, a doc or a photo of your notes. Scribe reads them and writes 5 questions on what's in them.",
  "quizPath.moreWays": "More ways to start",
  "quizPath.pasteInstead": "Paste text instead",
  "quizPath.fullCta": "Full session on these notes",
  "quizPath.fullSub": "About {n} minutes: readings, then practice on the same notes.",
};

registerTranslations(english, {});
