"use client";

import { ReadingBody } from "@/components/session/reading-activity";
import type { ReadingContent } from "@/types";
import { MOLECULE_CODE, MOLECULE_SVG, VECTORS_CODE, VECTORS_SVG } from "./samples";

/**
 * Design preview of model-written 3D visuals inside readings (sandboxed
 * frames, lib/visual-sandbox.ts). /design is a dev-only route.
 */
const molecule: ReadingContent = {
  type: "reading",
  completed: false,
  text:
    "## Methane is tetrahedral\n\nThe four C–H bonds in methane repel each other equally, so they point to the corners of a tetrahedron. Every H–C–H angle is **109.5°**.\n\n[[figure:m1]]\n\nAny molecule with four bonding pairs and no lone pairs around the central atom has this shape.",
  figures: [{ id: "m1", type: "visual", kind: "3d", title: "Methane (CH₄): ball-and-stick", alt: "A carbon atom bonded to four hydrogen atoms at 109.5°, pointing to the corners of a tetrahedron.", libs: ["three"], code: MOLECULE_CODE, fallbackSvg: MOLECULE_SVG }],
};
const vectors: ReadingContent = {
  type: "reading",
  completed: false,
  text:
    "## Adding vectors in 3D\n\nTo add two vectors, add their components: **a** = (2, 1, 0) and **b** = (0, 1, 2) give **a + b** = (2, 2, 2).\n\n[[figure:v1]]\n\nGeometrically, a + b is the diagonal of the parallelogram that a and b make.",
  figures: [{ id: "v1", type: "visual", kind: "3d", title: "a + b in three dimensions", alt: "Axes x, y and z with vectors a = (2, 1, 0), b = (0, 1, 2) and their sum (2, 2, 2).", libs: ["three"], code: VECTORS_CODE, fallbackSvg: VECTORS_SVG }],
};

export default function VisualsPreview() {
  return (
    <div className="mx-auto w-full max-w-[720px] space-y-12 px-4 pb-24 pt-6 sm:px-6">
      <section data-testid="molecule"><ReadingBody content={molecule} /></section>
      <section data-testid="vectors"><ReadingBody content={vectors} /></section>
    </div>
  );
}
