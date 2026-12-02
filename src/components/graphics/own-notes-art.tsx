import { useId } from "react";

/*
 * Art for "Start from your notes" on the first screen, drawn like the subject
 * tiles' art (public/design/subjects/*.svg): a 360 box, a faint disc behind
 * in `currentColor` (the card sets its hue), white and pale-tint shapes in the
 * card's own hue, one warm yellow accent. They sit on a light tint of that
 * hue, with a soft drop shadow so the white shapes stand off it.
 * Decorative: the card's title is the label.
 */

type ArtProps = { className?: string };

const frame = { xmlns: "http://www.w3.org/2000/svg", viewBox: "0 0 360 360", "aria-hidden": true, focusable: false } as const;

/** Upload notes: a page of notes and a photo of one, lifting off on a cloud with an arrow. Violet (the "general" hue). */
export function UploadNotesArt({ className }: ArtProps) {
  const id = useId();
  return (
    <svg {...frame} className={className}>
      <defs>
        <linearGradient id={`${id}p`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#eae7fc" />
        </linearGradient>
        <linearGradient id={`${id}y`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffd166" />
          <stop offset="1" stopColor="#ffb347" />
        </linearGradient>
      </defs>
      <circle cx="180" cy="180" r="178" fill="currentColor" opacity=".08" />
      <g transform="translate(14 14) scale(.84)">
        {/* A photo of a page, behind. */}
        <g transform="rotate(-12 120 210)">
          <rect x="40" y="120" width="160" height="190" rx="16" fill="#b5abf5" />
          <rect x="54" y="134" width="132" height="128" rx="8" fill="#eae7fc" />
          <path d="M54 240l40-44 30 30 22-20 40 40v16H54Z" fill="#9e91f2" />
          <circle cx="152" cy="168" r="14" fill={`url(#${id}y)`} />
        </g>
        {/* The notes, in front. */}
        <g transform="rotate(6 220 220)">
          <path d="M140 96h112l44 44v186a14 14 0 0 1-14 14H140a14 14 0 0 1-14-14V110a14 14 0 0 1 14-14Z" fill={`url(#${id}p)`} />
          <path d="M252 96v30a14 14 0 0 0 14 14h30Z" fill="#d3cdf9" />
          <rect x="152" y="132" width="78" height="10" rx="5" fill="#5a43d1" />
          <rect x="152" y="166" width="118" height="8" rx="4" fill="#b5abf5" />
          <rect x="152" y="190" width="104" height="8" rx="4" fill="#b5abf5" />
          <rect x="152" y="214" width="118" height="8" rx="4" fill="#b5abf5" />
          <rect x="152" y="238" width="70" height="8" rx="4" fill="#b5abf5" />
          <rect x="152" y="272" width="96" height="8" rx="4" fill="#d3cdf9" />
        </g>
        {/* Up it goes. */}
        <g transform="translate(250 34)">
          <path d="M22 92a34 34 0 0 1 8-66 44 44 0 0 1 82 8 30 30 0 0 1-2 58Z" fill="#ffffff" />
          <circle cx="66" cy="66" r="30" fill={`url(#${id}y)`} />
          <path d="M66 82V50M52 62l14-14 14 14" stroke="#5a43d1" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </g>
      </g>
    </svg>
  );
}

/** Paste text: a clipboard with a page of text clipped to it, and a slip of text being pasted in. Teal (the "chemistry" hue). */
export function PasteTextArt({ className }: ArtProps) {
  const id = useId();
  return (
    <svg {...frame} className={className}>
      <defs>
        <linearGradient id={`${id}p`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#d5f2ef" />
        </linearGradient>
        <linearGradient id={`${id}y`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffd166" />
          <stop offset="1" stopColor="#ffb347" />
        </linearGradient>
      </defs>
      <circle cx="180" cy="180" r="178" fill="currentColor" opacity=".08" />
      <g transform="translate(14 14) scale(.84)">
        {/* The board. */}
        <rect x="70" y="64" width="208" height="270" rx="26" fill="#0b5e58" />
        <rect x="70" y="58" width="208" height="270" rx="26" fill="#69d2c6" />
        {/* The page on it. */}
        <rect x="94" y="96" width="160" height="208" rx="12" fill={`url(#${id}p)`} />
        <rect x="114" y="130" width="96" height="10" rx="5" fill="#0f766e" />
        <rect x="114" y="162" width="120" height="8" rx="4" fill="#a6e4dd" />
        <rect x="114" y="186" width="106" height="8" rx="4" fill="#a6e4dd" />
        <rect x="114" y="210" width="120" height="8" rx="4" fill="#a6e4dd" />
        <rect x="114" y="234" width="78" height="8" rx="4" fill="#a6e4dd" />
        {/* The clip. */}
        <path d="M134 46a40 40 0 0 1 80 0h14a12 12 0 0 1 12 12v18a8 8 0 0 1-8 8H116a8 8 0 0 1-8-8V58a12 12 0 0 1 12-12Z" fill={`url(#${id}y)`} />
        <circle cx="174" cy="44" r="12" fill="#0f766e" />
        {/* A slip of text, pasted in. */}
        <g transform="rotate(-8 280 250)">
          <rect x="214" y="206" width="124" height="88" rx="14" fill="#ffffff" />
          <rect x="232" y="228" width="72" height="8" rx="4" fill="#14b8a6" />
          <rect x="232" y="248" width="88" height="8" rx="4" fill="#a6e4dd" />
          <rect x="232" y="268" width="56" height="8" rx="4" fill="#a6e4dd" />
        </g>
        <path d="M318 168l6 14 14 6-14 6-6 14-6-14-14-6 14-6Z" fill="#ffffff" />
      </g>
    </svg>
  );
}

/** Type a topic: a speech bubble with a topic being written in it, and the pencil writing it. Amber (the "economics" hue). */
export function TypeTopicArt({ className }: ArtProps) {
  const id = useId();
  return (
    <svg {...frame} className={className}>
      <defs>
        <linearGradient id={`${id}p`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#fdecc8" />
        </linearGradient>
        <linearGradient id={`${id}y`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffd166" />
          <stop offset="1" stopColor="#ffb347" />
        </linearGradient>
      </defs>
      <circle cx="180" cy="180" r="178" fill="currentColor" opacity=".08" />
      <g transform="translate(14 14) scale(.84)">
        {/* A smaller bubble behind: the question that comes back. */}
        <path d="M222 40h82a26 26 0 0 1 26 26v40a26 26 0 0 1-26 26h-10l4 26-30-26h-46a26 26 0 0 1-26-26V66a26 26 0 0 1 26-26Z" fill="#fbbf6a" />
        <path d="M252 72a14 14 0 1 1 20 12c-6 3-8 6-8 12" stroke="#ffffff" strokeWidth="8" strokeLinecap="round" fill="none" />
        <circle cx="264" cy="114" r="5" fill="#ffffff" />
        {/* The topic they type. */}
        <path d="M60 112h170a30 30 0 0 1 30 30v92a30 30 0 0 1-30 30H124l-46 40 8-40H60a30 30 0 0 1-30-30v-92a30 30 0 0 1 30-30Z" fill={`url(#${id}p)`} />
        <rect x="60" y="150" width="120" height="12" rx="6" fill="#b45309" />
        <rect x="60" y="182" width="166" height="9" rx="4.5" fill="#fcd9a0" />
        <rect x="60" y="208" width="92" height="9" rx="4.5" fill="#fcd9a0" />
        <rect x="190" y="146" width="6" height="22" rx="3" fill="#f59e0b" />
        {/* The pencil. */}
        <g transform="translate(244 300) rotate(-48)">
          <rect x="0" y="-15" width="120" height="30" rx="4" fill={`url(#${id}y)`} />
          <rect x="0" y="-15" width="120" height="10" fill="#ffffff" opacity=".35" />
          <rect x="104" y="-15" width="24" height="30" rx="6" fill="#f472b6" />
          <rect x="96" y="-15" width="12" height="30" fill="#e5e7eb" />
          <path d="M0-15L-34 0 0 15Z" fill="#fde7c4" />
          <path d="M-22-5L-34 0-22 5Z" fill="#7c2d12" />
        </g>
      </g>
    </svg>
  );
}
