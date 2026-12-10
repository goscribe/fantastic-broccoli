/**
 * Which client render errors reach ContentRenderReport.
 *
 * A reply that is still streaming is cut mid-token all the time: KaTeX sees
 * `\frac{9\times8\times7\times6}` before the second group has arrived, a
 * mermaid block before its last line. Those "errors" fixed themselves a few
 * hundred milliseconds later and made up the whole table, so nothing is
 * reported until the content is final. Once it is, the same block is checked
 * again (BrokenBlock re-runs on `final`) and a real defect is reported once.
 */

export interface RenderReportLike {
  surface: string;
  kind: string;
  snippet: string;
}

export interface RenderReportState {
  /** True while the text is still arriving (a streaming chat reply). */
  streaming: boolean;
}

export function reportKey(input: RenderReportLike): string {
  return `${input.surface}|${input.kind}|${input.snippet.slice(0, 400)}`;
}

/**
 * A reporter that drops anything rendered while streaming and sends each
 * distinct final defect once per page load. `send` does the network call.
 */
export function createRenderReporter<T extends RenderReportLike>(send: (input: T) => void) {
  const reported = new Set<string>();
  return function report(input: T, state: RenderReportState = { streaming: false }): boolean {
    if (state.streaming) return false;
    const key = reportKey(input);
    if (reported.has(key)) return false;
    reported.add(key);
    send(input);
    return true;
  };
}
