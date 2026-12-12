import { notesOgImage, OG_SIZE } from "@/lib/notes-public/og";

/**
 * The /mocks share card: the notes cards' afternoon scene with the cat and
 * the campaign line on the white card. Drawn at build time (no request-time
 * API here), like the notes index card.
 */
export const alt = "Scribe: your January mocks are coming. Get a revision plan in seconds.";
export const size = OG_SIZE;
export const contentType = "image/png";

export default function Image() {
  return notesOgImage({
    eyebrow: "Scribe",
    title: "Your January mocks are coming",
    subtitle: "Add your subjects and mock dates. Get a day-by-day revision plan in seconds.",
  });
}
