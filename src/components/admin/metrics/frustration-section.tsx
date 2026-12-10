"use client";

import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { adminMetricsApi, type FrustrationDays } from "@/lib/api/admin-metrics";
import { barWidths } from "@/lib/admin-metrics";
import { cn } from "@/lib/utils";
import { Bar, Card, MetricTile, Section, TD, TH } from "./metrics-ui";

const SIGNAL_LABELS: Record<string, { label: string; definition: string }> = {
  "frustration.rage_click": { label: "Rage clicks", definition: "3+ clicks within 1s inside ~30px." },
  "frustration.dead_click": { label: "Dead clicks", definition: "A click on something clickable with no DOM change, navigation or request within 1s." },
  "frustration.js_error": { label: "JS errors", definition: "Uncaught errors, unhandled promise rejections and the root error screen." },
  "frustration.slow_wait": { label: "Long waits", definition: "A wait or loading state on screen for more than 20s." },
  "frustration.back_bounce": { label: "Quick backs", definition: "Browser back within 5s of arriving on a page." },
  "frustration.overflow_seen": { label: "Clipped content", definition: "A layout region cutting off 24px+ of content, or the page scrolling sideways (sampled sessions)." },
};

const label = (signal: string) => SIGNAL_LABELS[signal]?.label ?? signal;

/**
 * Client frustration signals (lib/frustration): events and distinct users per
 * signal, by route, the selector hints that come up most and the most common
 * (reduced) error messages. Its own 7 / 14 day range.
 */
export function FrustrationSection({ n }: { n: number }) {
  const [days, setDays] = useState<FrustrationDays>(7);
  const { data, error, isLoading } = useQuery({
    queryKey: ["admin", "metrics", "frustration", days],
    queryFn: () => adminMetricsApi.frustration(days),
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });
  const routeWidths = barWidths(data ? data.byRoute.map((r) => r.events) : []);
  return (
    <Section
      id="frustration"
      n={n}
      title="UI frustration"
      description="Signals sent by the app: rage and dead clicks, JS errors, long waits, quick backs and clipped content. At most one per signal per page per 10 seconds; no text is recorded, only route patterns and tag / role / test-id hints. Real users only."
      error={error}
      loading={isLoading}
    >
      <div className="mb-3 flex items-center gap-1 text-[13px]" role="group" aria-label="Frustration range">
        {([7, 14] as const).map((d) => (
          <button
            key={d}
            type="button"
            aria-pressed={days === d}
            onClick={() => setDays(d)}
            className={cn("rounded-full border px-3 py-1", days === d ? "border-accent text-accent" : "border-border text-muted-foreground")}
          >
            {d} days
          </button>
        ))}
        {data && <span className="ml-2 text-faint">{data.users} users with any signal</span>}
      </div>
      {data && (
        <div className="grid gap-3">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {data.bySignal.map((s) => (
              <MetricTile
                key={s.signal}
                label={label(s.signal)}
                definition={`${s.users} users. ${SIGNAL_LABELS[s.signal]?.definition ?? ""}`}
                value={s.events}
              />
            ))}
          </div>
          <Card title="By route" note="Signal × route pattern, most events first">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border">
                  <th className={TH}>Signal</th>
                  <th className={TH}>Route</th>
                  <th className={`${TH} w-1/4`} />
                  <th className={`${TH} text-right`}>Events</th>
                  <th className={`${TH} text-right`}>Users</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.byRoute.length === 0 && (
                  <tr>
                    <td className={TD} colSpan={5}>
                      None in this period.
                    </td>
                  </tr>
                )}
                {data.byRoute.map((r, i) => (
                  <tr key={`${r.signal}|${r.route}`} className="hover:bg-muted/40">
                    <td className={TD}>{label(r.signal)}</td>
                    <td className={`${TD} font-mono text-[12px]`}>{r.route}</td>
                    <td className={TD}>
                      <Bar width={routeWidths[i] ?? 0} />
                    </td>
                    <td className={`${TD} text-right`}>{r.events}</td>
                    <td className={`${TD} text-right text-faint`}>{r.users}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
          <div className="grid gap-3 lg:grid-cols-2">
            <Card title="Top selector hints" note="Where it happened (tag / role / test id)">
              <table className="w-full text-sm">
                <tbody className="divide-y divide-border">
                  {data.topSelectors.length === 0 && (
                    <tr>
                      <td className={TD}>None in this period.</td>
                    </tr>
                  )}
                  {data.topSelectors.map((s) => (
                    <tr key={`${s.signal}|${s.route}|${s.selector}`}>
                      <td className={TD}>
                        <p className="break-all font-mono text-[12px]">{s.selector}</p>
                        <p className="text-[11px] text-faint">
                          {label(s.signal)} · {s.route}
                        </p>
                      </td>
                      <td className={`${TD} text-right`}>{s.events}</td>
                      <td className={`${TD} text-right text-faint`}>{s.users}u</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
            <Card title="Top JS errors" note="Reduced messages: no numbers, emails, URLs or quoted text">
              <table className="w-full text-sm">
                <tbody className="divide-y divide-border">
                  {data.topErrors.length === 0 && (
                    <tr>
                      <td className={TD}>None in this period.</td>
                    </tr>
                  )}
                  {data.topErrors.map((e) => (
                    <tr key={e.msgHash}>
                      <td className={TD}>
                        <p className="break-words font-mono text-[12px]">{e.msg || "(no message)"}</p>
                        <p className="text-[11px] text-faint">{e.msgHash}</p>
                      </td>
                      <td className={`${TD} text-right`}>{e.events}</td>
                      <td className={`${TD} text-right text-faint`}>{e.users}u</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          </div>
        </div>
      )}
    </Section>
  );
}
