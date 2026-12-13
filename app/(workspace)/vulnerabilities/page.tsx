"use client";
import { Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/components/auth/auth-provider";
import { useSecurity, type Page, type Finding, type Exposure, download } from "@/lib/security";
import { useNow } from "@/hooks/use-now";
import { card, field, Pager } from "@/components/ai/report-center";
import { Button } from "@/components/ui/button";
import { Posture, Charts, Severity, levels } from "@/components/exposure/charts";
import { Detail } from "@/components/exposure/detail";

type Group = {
  count: number;
  assets: number;
  risk: number | null;
  cve: string;
  package: string;
  version: string;
  asset__hostname: string;
  asset__agent_id: string;
  asset__last_sync: string;
} & Record<string, number | string | null>;
const options = {
  view: ["finding", "cve", "asset", "package"],
  severity: levels,
  band: ["7d", "30d", "next", "pending"],
  source: ["wazuh", "scan"],
  status: ["open", "fixed", "accepted", "agent_removed"],
};
const inventoryMessages = {
  pending: "Waiting for the first inventory sync. Check that the inventory worker is running.",
  running: "Refreshing device inventory. This page updates automatically.",
  partial: "Some devices could not be refreshed. Totals may be incomplete.",
  failed: "Inventory refresh failed. Check the worker logs for the last sync.",
  access_denied:
    "Inventory access was denied. Check the worker’s gateway and indexer credentials and read permissions.",
  endpoint_error: "Device inventory could not be verified. Check the manager connection and endpoint sync.",
  stale: "The inventory refresh is overdue. Check the worker and scheduler.",
  complete: "",
};

function ExposurePage() {
  const query = useSearchParams();
  const router = useRouter();
  const { user } = useAuth();
  const now = useNow(60000).getTime();
  const params = new URLSearchParams(query);
  const id = params.get("id") || "";
  params.delete("id");
  const scope = new URLSearchParams();
  for (const key of ["branch", "agent_id", "customer_id", "tenant"])
    if (params.get(key)) scope.set(key, params.get(key)!);
  const global = params.get("tenant") === "all" && user?.role === "admin";
  const summary = useSecurity<Exposure>("vulnerabilities/summary/?" + scope);
  const list = useSecurity<Page<Finding | Group>>("findings/?" + params);
  const grouped = (params.get("view") || "finding") !== "finding";
  const data = summary.data;
  const customer = params.get("customer_id");
  const allClients = global && !customer;
  const noInventory = data?.posture === null && !data.open && !data.fixed && !data.trend.length;
  const message = data?.inventory_status && inventoryMessages[data.inventory_status];
  const selectedName = data?.exposure_map.find((x) => x.tenant_id === customer)?.tenant__name;
  const stale = data?.last_sync && now - Date.parse(data.last_sync) > 3600000;
  function set(changes: Record<string, string>) {
    const next = new URLSearchParams(query);
    if (!("id" in changes)) next.delete("page");
    for (const [key, value] of Object.entries(changes))
      if (value) next.set(key, value);
      else next.delete(key);
    router.replace("?" + next.toString(), { scroll: false });
  }
  const recent = (days: number) => new Date(now - days * 86400000).toISOString();
  const tiles: [string, number | string, Record<string, string>][] = data
    ? [
        ["Open", data.open, {}],
        ["Due ≤ 7 days", data.due, { due: "7" }],
        ["Overdue", data.overdue, { overdue: "true" }],
        ["On KEV", data.kev, { kev: "true" }],
        ["Fixed · 30 days", data.fixed, { status: "fixed", fixed_since: recent(30) }],
        ["Mean time to fix", data.mttr === null ? "—" : data.mttr + "d", { status: "fixed", fixed_since: recent(30) }],
      ]
    : [];
  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl">Vulnerabilities</h1>
        <Button
          variant="outline"
          onClick={() => download("findings/export/?" + params, "findings.csv", global ? undefined : user?.customer_id)}
        >
          Export CSV
        </Button>
      </header>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        {user?.role === "admin" && (
          <Button
            size="sm"
            variant="outline"
            onClick={() => router.replace(global ? "/vulnerabilities" : "/vulnerabilities?tenant=all")}
          >
            {global ? "View " + (user.tenant_name || "selected client") : "All tenants"}
          </Button>
        )}
        {global && customer && (
          <Button variant="outline" size="sm" onClick={() => router.replace("/vulnerabilities?tenant=all")}>
            All tenants
          </Button>
        )}
        <strong>
          {global ? (customer ? selectedName || "Selected inventory" : "All tenants") : user?.tenant_name}
        </strong>
        {["branch", "agent_id"].map((k) => (
          <select
            key={k}
            className={field}
            aria-label={k}
            value={params.get(k) || ""}
            onChange={(e) =>
              set(k === "branch" ? { branch: e.target.value, agent_id: "" } : { agent_id: e.target.value })
            }
          >
            <option value="">{k === "branch" ? "All branches" : "All agents"}</option>
            {Array.from(
              new Set([
                params.get(k),
                ...(data?.exposure_map ?? []).map((x) => (k === "branch" ? x.asset__branch : x.asset__agent_id)),
              ]),
            )
              .filter(Boolean)
              .map((v) => (
                <option key={v} value={v!}>
                  {v}
                </option>
              ))}
          </select>
        ))}
      </div>
      {summary.isError ? (
        <p role="alert">Couldn’t load exposure for this scope.</p>
      ) : data ? (
        <>
          <div className="space-y-2 text-sm">
            {allClients && (
              <p className="text-muted-foreground">
                Global totals exclude test clients, internal devices and unassigned devices.
              </p>
            )}
            {data.last_sync && (
              <p className="text-muted-foreground">
                {data.synced_devices} synced {data.synced_devices === 1 ? "device" : "devices"} · Latest device sync{" "}
                {new Date(data.last_sync).toLocaleString()}
              </p>
            )}
            {(message || noInventory || stale) && (
              <div role="status" className={card + " space-y-1"}>
                {noInventory && <p className="font-semibold">No device inventory in this scope yet</p>}
                {message ? <p>{message}</p> : stale ? <p>Device data is more than an hour old.</p> : null}
                {noInventory && !message && (
                  <p>Check the scope and device assignments. A successful sync is needed to confirm exposure.</p>
                )}
              </div>
            )}
            {!!data.separate_scopes?.length && (
              <div className="flex flex-wrap items-center gap-2">
                <span>Separate inventories</span>
                {data.separate_scopes.map((item) => (
                  <Button
                    key={item.tenant_id}
                    size="sm"
                    variant="outline"
                    onClick={() => router.replace("/vulnerabilities?tenant=all&customer_id=" + item.tenant_id)}
                  >
                    {item.name} · {item.devices} {item.devices === 1 ? "device" : "devices"}
                  </Button>
                ))}
              </div>
            )}
          </div>
          {!noInventory && (
            <>
              <section className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-border sm:grid-cols-4 xl:grid-cols-8">
                <div className="col-span-2 bg-card p-4">
                  <Posture value={data.posture} />
                </div>
                {tiles.map(([name, value, change]) => (
                  <button
                    key={name}
                    className="bg-card p-4 text-left hover:bg-muted"
                    onClick={() =>
                      set({
                        status: "open",
                        view: "finding",
                        due: "",
                        overdue: "",
                        kev: "",
                        fixed_since: "",
                        ...change,
                      })
                    }
                  >
                    <span className="block text-xl font-semibold">{value}</span>
                    <span className="text-xs text-muted-foreground">{name}</span>
                  </button>
                ))}
              </section>
              <Charts data={data} set={set} />
              {allClients && data.exposure_map.length > 0 && (
                <section className={card}>
                  <h2 className="mb-3 font-semibold">Exposure by client and branch</h2>
                  <div className="flex flex-wrap gap-1">
                    {data.exposure_map.map((r) => (
                      <button
                        className={
                          "min-w-36 rounded p-3 text-left text-xs " +
                          (r.urgent
                            ? "bg-tone-red-bg text-tone-red-fg"
                            : r.soon
                              ? "bg-tone-amber-bg text-tone-amber-fg"
                              : "bg-muted")
                        }
                        key={r.tenant_id + r.asset__agent_id}
                        style={{ flexGrow: r.count }}
                        onClick={() =>
                          set({
                            customer_id: r.tenant_id,
                            branch: r.asset__branch || "",
                            agent_id: r.asset__agent_id || "",
                          })
                        }
                      >
                        {r.tenant__name} · {r.asset__branch}
                        <br />
                        {r.asset__hostname} · {r.count}
                      </button>
                    ))}
                  </div>
                </section>
              )}
            </>
          )}
        </>
      ) : (
        <p>Loading exposure…</p>
      )}
      <section className={card + " space-y-4"}>
        <div className="flex flex-wrap gap-2">
          {Object.entries(options).map(([key, choices]) => (
            <select
              key={key}
              className={field + " capitalize"}
              aria-label={key}
              value={params.get(key) || ""}
              onChange={(e) => set({ [key]: e.target.value })}
            >
              {key !== "view" && <option value="">{key}</option>}
              {choices.map((v) => (
                <option key={v} value={v}>
                  {key === "view" ? (v === "cve" ? "CVEs" : v + "s") : v}
                </option>
              ))}
            </select>
          ))}
          {["kev", "overdue", "new_since"].map((k) => (
            <Button
              size="sm"
              key={k}
              variant={params.has(k) ? "default" : "outline"}
              onClick={() => set({ [k]: params.has(k) ? "" : k === "new_since" ? recent(7) : "true" })}
            >
              {k === "kev" ? "KEV" : k === "overdue" ? "Overdue" : "New 7d"}
            </Button>
          ))}
          <form
            key={params.get("q") + ":" + params.get("os")}
            className="flex flex-wrap gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const values = new FormData(e.currentTarget);
              set({ q: String(values.get("q")), os: String(values.get("os")) });
            }}
          >
            <input
              className={field}
              placeholder="CVE, package or device"
              name="q"
              defaultValue={params.get("q") || ""}
            />
            <input className={field + " w-28"} placeholder="OS" name="os" defaultValue={params.get("os") || ""} />
            <Button size="sm">Search</Button>
          </form>
          <Button size="sm" variant="ghost" onClick={() => router.replace("/vulnerabilities")}>
            Clear
          </Button>
        </div>
        {list.isError ? (
          <p role="alert">Couldn’t load findings.</p>
        ) : list.isLoading ? (
          <p>Loading findings…</p>
        ) : !list.data?.count ? (
          <p>{noInventory ? "No findings are available for this scope yet." : "No matching findings."}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="text-xs text-muted-foreground">
                  {(grouped
                    ? ["Group", "Findings", "Devices", "Highest risk", "Severity"]
                    : ["Risk", "Finding", "Device · branch", "Package", "Severity", "KEV", "Deadline", "Status"]
                  ).map((t) => (
                    <th className="p-2" key={t}>
                      {t}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {grouped
                  ? (list.data.results as Group[]).map((g, i) => (
                      <tr key={i} className="border-t">
                        <td className="p-2">
                          <button
                            className="text-primary"
                            onClick={() =>
                              set({
                                view: "finding",
                                q: g.cve || g.package || "",
                                agent_id: g.asset__agent_id || params.get("agent_id") || "",
                              })
                            }
                          >
                            {g.cve || g.asset__hostname || g.package || "Unmatched"} {g.version}
                          </button>
                          <div className="text-xs">{g.asset__last_sync?.slice(0, 16)}</div>
                        </td>
                        <td>{g.count}</td>
                        <td>{g.assets}</td>
                        <td>{g.risk ?? "Pending"}</td>
                        <td>
                          {levels.map((s) =>
                            g[s] ? (
                              <span className="mr-2" key={s}>
                                <Severity value={s} /> {g[s]}
                              </span>
                            ) : null,
                          )}
                        </td>
                      </tr>
                    ))
                  : (list.data.results as Finding[]).map((f) => {
                      const hours = f.deadline ? Math.ceil((Date.parse(f.deadline) - now) / 3600000) : null;
                      return (
                        <tr key={f.id} className="border-t hover:bg-muted/40">
                          <td className="p-2 font-semibold">
                            {f.risk_score ?? "Score pending"} {f.band}
                          </td>
                          <td className="p-2">
                            <button className="text-left font-medium text-primary" onClick={() => set({ id: f.id })}>
                              {f.cve || f.title}
                            </button>
                            <div className="flex flex-wrap gap-1">
                              {f.sources.map((s) => (
                                <span className="rounded bg-muted px-1 text-xs" key={s}>
                                  {s === "scan" ? "iRES AI scan" : "Wazuh agent"}
                                </span>
                              ))}
                            </div>
                          </td>
                          <td className="p-2">
                            {f.device || "Review asset match"}
                            <p className="text-xs text-muted-foreground">{f.asset?.branch}</p>
                          </td>
                          <td className="p-2">
                            {f.package} {f.version}
                          </td>
                          <td>
                            <Severity value={f.severity} />
                          </td>
                          <td>{f.kev ? "Yes" : "—"}</td>
                          <td className="whitespace-nowrap">
                            {hours === null
                              ? "Pending"
                              : f.status !== "open"
                                ? f.deadline?.slice(0, 10)
                                : hours <= 0
                                  ? "Overdue"
                                  : hours < 48
                                    ? hours + "h"
                                    : Math.ceil(hours / 24) + "d"}
                          </td>
                          <td className="capitalize">
                            {f.status}{" "}
                            {f.reopened ? "· Reopened" : now - Date.parse(f.first_seen) < 86400000 ? "· New" : ""}
                          </td>
                        </tr>
                      );
                    })}
              </tbody>
            </table>
          </div>
        )}
        <Pager data={list.data} page={Number(params.get("page") || 1)} setPage={(p) => set({ page: String(p) })} />
      </section>
      <Detail id={id} scope={scope.toString()} close={() => set({ id: "" })} />
    </div>
  );
}
export default function PageView() {
  return (
    <Suspense>
      <ExposurePage />
    </Suspense>
  );
}
