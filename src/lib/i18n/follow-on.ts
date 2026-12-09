// Strings for a finished Quick 5 carrying on into its follow-on (lib/follow-on.ts).
// Imported for side effect by the end screen.

import { registerTranslations } from "@/lib/i18n";

const english = {
  "followOn.cta": "Keep going",
  "followOn.sub": "About {n} more minutes on {topic}: a reading, then practice.",
  "followOn.subOpen": "Pick up today's session: about {n} minutes left.",
  "followOn.subWriting": "About {n} more minutes on {topic}. Scribe is still writing it, so there may be a short wait.",
  "followOn.countdown": "Starting in {s}s",
  "followOn.stay": "Stay here",
};

registerTranslations(english, {
  es: {
    "followOn.cta": "Sigue",
    "followOn.sub": "Unos {n} minutos más sobre {topic}: una lectura y luego práctica.",
    "followOn.subOpen": "Retoma la sesión de hoy: quedan unos {n} minutos.",
    "followOn.subWriting": "Unos {n} minutos más sobre {topic}. Scribe aún la está escribiendo, puede que tengas que esperar un poco.",
    "followOn.countdown": "Empieza en {s} s",
    "followOn.stay": "Quedarme aquí",
  },
  fr: {
    "followOn.cta": "Continuer",
    "followOn.sub": "Environ {n} minutes de plus sur {topic} : une lecture, puis de la pratique.",
    "followOn.subOpen": "Reprends la session du jour : environ {n} minutes restantes.",
    "followOn.subWriting": "Environ {n} minutes de plus sur {topic}. Scribe l'écrit encore, il peut y avoir une courte attente.",
    "followOn.countdown": "Début dans {s} s",
    "followOn.stay": "Rester ici",
  },
  de: {
    "followOn.cta": "Weitermachen",
    "followOn.sub": "Etwa {n} Minuten mehr zu {topic}: ein Text, dann Übungen.",
    "followOn.subOpen": "Mach mit der heutigen Session weiter: noch etwa {n} Minuten.",
    "followOn.subWriting": "Etwa {n} Minuten mehr zu {topic}. Scribe schreibt sie noch, es kann kurz dauern.",
    "followOn.countdown": "Startet in {s} s",
    "followOn.stay": "Hier bleiben",
  },
});
