"use client";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/components/auth/auth-provider";
import { apiRequest } from "@/lib/http";
import { toast } from "sonner";

export type Page<T> = { count: number; next: string | null; previous: string | null; results: T[] };
export type Action = { text: string; device: string; deadline: string | null };
export type Publication = { title: string; summary: string; severity_word: string; actions: Action[] };
export type Review = Publication & {
  id: string;
  case_id: string | null;
  finding_id: string | null;
  created_at: string;
  acknowledged_at: string | null;
  version: number;
};
export type Asset = {
  id: string;
  agent_id: string;
  tenant_id: string;
  tenant_name: string;
  branch: string;
  hostname: string;
  ip: string;
  os: string;
  last_sync: string;
  criticality: "low" | "medium" | "high" | "critical";
  internet_facing: boolean;
  open_findings: number;
  open_cases: number;
};
export type Update = {
  id: string;
  cve: string | null;
  device: string;
  package: string;
  version: string;
  severity: string;
  deadline: string | null;
  description: string;
  ires_ai_guidance?: Review | null;
};
export type Finding = Update & {
  ai?: import("@/lib/ai/types").AnalysisJob | null;
  title: string;
  asset: Asset | null;
  tenant_id: string;
  risk_score: number | null;
  epss: string | null;
  cvss: string | null;
  kev: boolean;
  band: string;
  status: string;
  reopened: boolean;
  first_seen: string;
  sources: string[];
  events: { kind: string; created_at: string; detail: string }[];
  other_assets: Asset[];
  evidence: { source: string; package: string; version: string; reference: string; status: string }[];
};
export type Exposure = {
  synced_devices?: number;
  last_sync?: string | null;
  inventory_status?:
    "pending" | "running" | "complete" | "partial" | "failed" | "access_denied" | "endpoint_error" | "stale";
  separate_scopes?: { tenant_id: string; name: string; devices: number }[];
  posture: number | null;
  open: number;
  devices: number;
  trend: { day: string; severity: string; open_count: number; fixed_count: number; new_count: number }[];
  bands: { band: string; count: number }[];
  fix_first: {
    id: string;
    device: string;
    package: string;
    deadline: string;
    count: number;
    version: string;
    risk: number;
  }[];
  due: number;
  overdue: number;
  kev: number;
  fixed: number;
  mttr: number | null;
  matrix: { band: string; severity: string; count: number }[];
  runway: { day: string; count: number }[];
  exposure_map: {
    tenant_id: string;
    tenant__name: string;
    asset__branch: string;
    asset__agent_id: string;
    asset__hostname: string;
    count: number;
    urgent: number;
    soon: number;
  }[];
};

export function useSecurity<T>(path: string, interval = 60000) {
  const { user } = useAuth();
  const tenant = user?.customer_id;
  const headers: Record<string, string> = tenant ? { "X-Tenant-ID": tenant } : {};
  if (user?.role === "admin" && path.includes("tenant=all")) delete headers["X-Tenant-ID"];
  return useQuery<T>({
    queryKey: ["security", user?.id, tenant, path],
    enabled: !!path && !!user,
    queryFn: () => apiRequest<T>("/api/v1/" + path, { headers }),
    retry: false,
    refetchInterval: interval,
  });
}

export function useSecurityAction() {
  const { user } = useAuth();
  const cache = useQueryClient();
  return useMutation({
    mutationFn: ({
      path,
      data,
      method = "POST",
      key,
      tenant = user?.customer_id,
    }: {
      path: string;
      data?: unknown;
      method?: string;
      key?: string;
      tenant?: string;
    }) => {
      const headers: Record<string, string> = {};
      if (tenant) headers["X-Tenant-ID"] = tenant;
      if (key) headers["Idempotency-Key"] = key;
      return apiRequest("/api/v1/" + path, { method, headers, body: data ? JSON.stringify(data) : undefined });
    },
    onSuccess: async () => {
      await Promise.all(["security", "ai", "portal", "metrics"].map((k) => cache.invalidateQueries({ queryKey: [k] })));
      toast.success("Saved");
    },
    onError: (err) => toast.error(err.message),
  });
}

export async function download(path: string, filename: string, tenant?: string) {
  try {
    const headers: Record<string, string> = tenant ? { "X-Tenant-ID": tenant } : {};
    const data = await apiRequest<Blob>("/api/v1/" + path, { headers });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(data);
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  } catch {
    toast.error("Download failed. Please try again.");
  }
}
