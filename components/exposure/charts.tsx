"use client";
import { useNow } from "@/hooks/use-now";
import { ResponsiveContainer, ComposedChart, Area, Line, Tooltip, XAxis, YAxis, BarChart, Bar, Cell } from "recharts";
import { type Exposure } from "@/lib/security";
import { card } from "@/components/ai/report-center";
export const levels = ["Critical", "High", "Medium", "Low", "Untriaged"];
const colors = ["#bd3446", "#da7427", "#cd9a14", "#158479", "#8490a2"];
export function Severity({ value }: { value: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="size-2 rounded-full" style={{ backgroundColor: colors[levels.indexOf(value)] ?? colors[4] }} />
      {value}
    </span>
  );
}
export function Posture({ value }: { value: number | null }) {
  return (
    <div className="flex items-center gap-3">
      <div
        className="grid size-16 place-items-center rounded-full"
        style={{ background: "conic-gradient(var(--ocean, #107d80) " + (value ?? 0) + "%,var(--muted) 0)" }}
      >
        <strong className="grid size-13 place-items-center rounded-full bg-card tabular-nums">
          {value === null ? "—" : value + "%"}
        </strong>
      </div>
      <span className="max-w-40 text-xs text-muted-foreground">Devices without urgent or overdue updates</span>
    </div>
  );
}

export function Trend({ data, portal = false }: { data: Exposure; portal?: boolean }) {
  const series = new Map<string, Record<string, number | string>>();
  for (const r of data.trend) {
    const row: Record<string, string | number> = series.get(r.day) ?? { day: r.day.slice(5), New: 0, Fixed: 0 };
    row[r.severity] = r.open_count;
    row.Fixed = Number(row.Fixed) + r.fixed_count;
    row.New = Number(row.New) + r.new_count;
    series.set(r.day, row);
  }
  return (
    <section className={card}>
      <h2 className="mb-3 font-semibold">{portal ? "New and fixed issues" : "Exposure trend"} · 90 days</h2>
      {series.size ? (
        <ResponsiveContainer height={175} width="100%">
          <ComposedChart data={Array.from(series.values())}>
            <XAxis dataKey="day" fontSize={11} />
            <YAxis width={36} allowDecimals={false} fontSize={11} />
            <Tooltip contentStyle={{ background: "var(--card)", borderColor: "var(--border)" }} />
            {portal ? (
              <Line dataKey="New" stroke={colors[1]} isAnimationActive={false} />
            ) : (
              levels.map((name, i) => (
                <Area
                  key={name}
                  type="step"
                  stackId="open"
                  dataKey={name}
                  stroke={colors[i]}
                  fill={colors[i]}
                  fillOpacity={0.58}
                  isAnimationActive={false}
                />
              ))
            )}
            <Line dataKey="Fixed" stroke="currentColor" strokeWidth={2} isAnimationActive={false} />
          </ComposedChart>
        </ResponsiveContainer>
      ) : (
        <p className="text-sm text-muted-foreground">History appears after the first daily snapshot.</p>
      )}
    </section>
  );
}

type SetFilters = (changes: Record<string, string>) => void;
export function Charts({ data, set }: { data: Exposure; set: SetFilters }) {
  const now = useNow(60000);
  const days = Array.from({ length: 30 }, (_, index) => {
    const day = new Date(now.getTime() + index * 86400000).toISOString().slice(0, 10);
    return { day: day.slice(5), count: data.runway.find((v) => v.day === day)?.count ?? 0 };
  });
  return (
    <>
      <div className="grid gap-4 xl:grid-cols-3">
        <section className={card}>
          <h2 className="mb-3 font-semibold">Risk matrix</h2>
          <div className="grid grid-cols-[1.4fr_repeat(4,1fr)] items-center gap-1 text-center text-xs">
            <span />
            {["7 days", "30 days", "Next", "Pending"].map((b) => (
              <span key={b}>{b}</span>
            ))}
            {levels.map((s, i) => (
              <div key={s} className="contents">
                <Severity value={s} />
                {["7d", "30d", "next", ""].map((b) => {
                  const n = data.matrix.find((r) => r.band === b && r.severity === s)?.count ?? 0;
                  return (
                    <button
                      key={b}
                      disabled={!n}
                      aria-label={s + " " + (b || "pending") + " " + n}
                      className="rounded p-2 font-medium hover:ring-1"
                      style={{ backgroundColor: n ? colors[i] + "38" : "var(--muted)" }}
                      onClick={() => set({ severity: s, band: b || "pending", status: "open", view: "finding" })}
                    >
                      {n}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </section>
        <Trend data={data} />
        <section className={card}>
          <h2 className="mb-3 font-semibold">Fix first</h2>
          {!data.fix_first.length && <p className="text-sm text-muted-foreground">No outstanding package updates.</p>}
          {data.fix_first.slice(0, 5).map((v) => (
            <button
              key={v.package + v.version}
              className="flex w-full items-center justify-between gap-3 border-b py-2 text-left text-sm hover:text-primary"
              onClick={() => set({ q: v.package, status: "open", view: "finding" })}
            >
              <span className="truncate">
                {v.package} {v.version}
              </span>
              <strong>{v.count}</strong>
            </button>
          ))}
        </section>
      </div>
      <details className={card}>
        <summary className="cursor-pointer text-sm font-medium">Deadline runway · next 30 days</summary>
        <ResponsiveContainer width="100%" height={145}>
          <BarChart data={[{ day: "Overdue", count: data.overdue }, ...days]}>
            <XAxis dataKey="day" fontSize={11} />
            <YAxis width={32} allowDecimals={false} />
            <Tooltip />
            <Bar dataKey="count" isAnimationActive={false}>
              {[0, ...days].map((_, i) => (
                <Cell key={i} fill={i ? colors[3] : colors[0]} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </details>
    </>
  );
}
