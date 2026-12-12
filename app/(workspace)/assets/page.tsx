"use client";

import { useMemo, useState } from "react";
import { Search, ShieldCheck } from "lucide-react";

import { Can } from "@/components/auth/can";
import { DataTable, type DataTableColumn } from "@/components/shared/data-table";
import { RelativeTime } from "@/components/shared/relative-time";
import { ColorBadge, type BadgeTone } from "@/components/ui/color-badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useSecurity, useSecurityAction, type Page, type Asset } from "@/lib/security";
import { Pager } from "@/components/ai/report-center";
type Criticality = Asset["criticality"];

const CRITICALITY_TONE: Record<Criticality, BadgeTone> = {
  critical: "red",
  high: "orange",
  medium: "amber",
  low: "slate",
};

function AssetDrawer({ asset, onClose }: { asset: Asset | null; onClose: () => void }) {
  const update = useSecurityAction();
  return (
    <Dialog open={Boolean(asset)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        {asset && (
          <>
            <DialogHeader>
              <DialogTitle>{asset.hostname}</DialogTitle>
              <DialogDescription>
                {asset.tenant_name} · {asset.os}
              </DialogDescription>
            </DialogHeader>
            <div className="flex flex-col gap-3 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">IP</span>
                <span className="font-mono text-xs">{asset.ip}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Discovered by</span>
                <span className="capitalize">Wazuh agent · {asset.agent_id}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Open cases</span>
                <span>{asset.open_cases}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Open findings</span>
                <span>{asset.open_findings}</span>
              </div>
              <div className="flex items-center justify-between">
                <span>Internet-facing</span>
                <Can code="asset.write" fallback={<span>{asset.internet_facing ? "Yes" : "No"}</span>}>
                  <input
                    aria-label="Internet-facing"
                    type="checkbox"
                    checked={asset.internet_facing}
                    disabled={update.isPending}
                    onChange={(e) =>
                      update.mutate(
                        {
                          path: "assets/" + asset.id + "/",
                          method: "PATCH",
                          data: { internet_facing: e.target.checked },
                        },
                        { onSuccess: onClose },
                      )
                    }
                  />
                </Can>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Criticality</span>
                <Can
                  code="asset.write"
                  fallback={<ColorBadge tone={CRITICALITY_TONE[asset.criticality]}>{asset.criticality}</ColorBadge>}
                >
                  <Select
                    value={asset.criticality}
                    onValueChange={(v) => {
                      update.mutate(
                        { path: "assets/" + asset.id + "/", method: "PATCH", data: { criticality: v } },
                        { onSuccess: () => onClose() },
                      );
                    }}
                  >
                    <SelectTrigger size="sm" className="w-32">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {(["critical", "high", "medium", "low"] as const).map((c) => (
                        <SelectItem key={c} value={c} className="capitalize">
                          {c}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Can>
              </div>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

export default function AssetsPage() {
  const [criticality, setCriticality] = useState<string>("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const { data, isLoading, isError } = useSecurity<Page<Asset>>(
    "assets/?" +
      new URLSearchParams({ page: String(page), ...(q ? { q } : {}), ...(criticality ? { criticality } : {}) }),
  );
  const assets = data?.results;
  const [selected, setSelected] = useState<Asset | null>(null);

  const columns: DataTableColumn<Asset>[] = useMemo(
    () => [
      {
        key: "hostname",
        header: "Asset",
        render: (a) => (
          <div>
            <p className="font-medium">{a.hostname}</p>
            <p className="text-xs text-muted-foreground">{a.tenant_name}</p>
          </div>
        ),
      },
      {
        key: "type",
        header: "Branch",
        render: (a) => <span className="text-sm capitalize text-muted-foreground">{a.branch || "—"}</span>,
      },
      { key: "os", header: "OS", render: (a) => <span className="text-sm text-muted-foreground">{a.os}</span> },
      {
        key: "criticality",
        header: "Criticality",
        render: (a) => <ColorBadge tone={CRITICALITY_TONE[a.criticality]}>{a.criticality}</ColorBadge>,
      },
      {
        key: "open",
        header: "Open",
        render: (a) => (
          <span className="text-sm">
            {a.open_cases} cases · {a.open_findings} findings
          </span>
        ),
      },
      { key: "last_seen", header: "Last synced", render: (a) => <RelativeTime iso={a.last_sync} /> },
    ],
    [],
  );

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-xl">Assets</h1>
        <p className="text-sm text-muted-foreground">Monitored devices in this workspace.</p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Select
          value={criticality || "all"}
          onValueChange={(v) => {
            setPage(1);
            setCriticality(v === "all" ? "" : v);
          }}
        >
          <SelectTrigger size="sm" aria-label="Filter by criticality">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All criticality</SelectItem>
            {(["critical", "high", "medium", "low"] as const).map((c) => (
              <SelectItem key={c} value={c} className="capitalize">
                {c}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <div className="relative min-w-48 max-w-xs flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            value={q}
            onChange={(e) => {
              setPage(1);
              setQ(e.target.value);
            }}
            placeholder="Search hostname…"
            className="h-9 pl-8"
          />
        </div>
      </div>

      <DataTable
        columns={columns}
        rows={assets}
        rowKey={(a) => a.id}
        loading={isLoading}
        onRowClick={setSelected}
        hasFilters={Boolean(criticality || q)}
        onClearFilters={() => {
          setCriticality("");
          setQ("");
        }}
        emptyIcon={ShieldCheck}
        emptyTitle="No assets found"
      />

      {isError && <p role="alert">Couldn’t load assets.</p>}
      <Pager page={page} data={data} setPage={setPage} />
      <AssetDrawer asset={selected} onClose={() => setSelected(null)} />
    </div>
  );
}
