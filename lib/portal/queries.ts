"use client";

import { useAuth } from "@/components/auth/auth-provider";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { fetchVulnerabilityPosture } from "@/lib/dashboard/api";
import {
  acknowledgePortalCase,
  fetchPortalActionPlan,
  fetchPortalAssessments,
  fetchPortalCase,
  fetchPortalCases,
  fetchPortalEndpoints,
  fetchPortalOverview,
  fetchPortalReport,
} from "@/lib/portal/api";
import type { PortalCaseDetail, PortalCaseStatus, PortalReportType } from "@/lib/portal/types";
import { CASE_POLL_INTERVAL_MS, REALTIME_MODE } from "@/lib/config";

// Slower than the analyst side (30-60s vs 15-30s) — the guide calls this
// out explicitly: nothing on the portal is urgent to the second.
const PORTAL_POLL_INTERVAL_MS = CASE_POLL_INTERVAL_MS * 2;
const POLL_REFETCH_INTERVAL = REALTIME_MODE === "poll" ? PORTAL_POLL_INTERVAL_MS : false;

function usePortalScope() {
  const { user } = useAuth();
  const tenantId = user?.customer_id;
  return {
    key: ["portal", user?.id, user?.role, tenantId] as const,
    tenantId,
    enabled: Boolean(user && (user.role !== "admin" || tenantId)),
    refetchInterval: user?.role === "admin" ? false as const : POLL_REFETCH_INTERVAL,
    retry: false as const,
  };
}

export function usePortalOverviewQuery() {
  const { key, tenantId, ...options } = usePortalScope();
  return useQuery({
    ...options,
    queryKey: [...key, "overview"],
    queryFn: () => fetchPortalOverview(tenantId),
  });
}

export function usePortalCasesQuery(params?: { status?: PortalCaseStatus; page?: number; page_size?: number }) {
  const { key, tenantId, ...options } = usePortalScope();
  return useQuery({
    ...options,
    queryKey: [...key, "cases", "list", params?.status, params?.page, params?.page_size],
    queryFn: () => fetchPortalCases(params, tenantId),
    placeholderData: keepPreviousData,
  });
}

export function usePortalCaseQuery(id: string) {
  const { key, tenantId, ...options } = usePortalScope();
  return useQuery({
    ...options,
    queryKey: [...key, "cases", "detail", id],
    queryFn: () => fetchPortalCase(id, tenantId),
    enabled: options.enabled && Boolean(id),
  });
}

export function usePortalEndpointsQuery() {
  const { key, tenantId, ...options } = usePortalScope();
  return useQuery({
    ...options,
    queryKey: [...key, "endpoints"],
    queryFn: () => fetchPortalEndpoints(tenantId),
  });
}

export function usePortalVulnerabilityPostureQuery() {
  const { key, tenantId, ...options } = usePortalScope();
  return useQuery({
    ...options,
    queryKey: [...key, "vulnerability-posture"],
    queryFn: () => fetchVulnerabilityPosture(tenantId),
    enabled: options.enabled && Boolean(tenantId),
  });
}

export function usePortalActionPlanQuery(page: number) {
  const { key, tenantId, ...options } = usePortalScope();
  return useQuery({
    ...options,
    queryKey: [...key, "action-plan", page],
    queryFn: () => fetchPortalActionPlan(page, tenantId),
    enabled: options.enabled && Boolean(tenantId),
  });
}

export function usePortalAssessmentsQuery(deviceId: string, page: number) {
  const { key, tenantId } = usePortalScope();
  return useQuery({
    queryKey: [...key, "compliance", deviceId, page],
    queryFn: () => fetchPortalAssessments(deviceId, page, tenantId),
    enabled: Boolean(tenantId && deviceId),
    staleTime: 60_000,
    retry: false,
    refetchOnWindowFocus: false,
  });
}

export function usePortalReportQuery(reportType: PortalReportType, period: string) {
  const { key, tenantId } = usePortalScope();
  return useQuery({
    queryKey: [...key, "report", reportType, period],
    queryFn: () => fetchPortalReport(reportType, period, tenantId),
    enabled: Boolean(tenantId && period),
    retry: false,
  });
}

export function useAcknowledgeCaseMutation() {
  const queryClient = useQueryClient();
  const { key, tenantId } = usePortalScope();
  return useMutation({
    mutationFn: ({ id, guidanceRevision }: { id: string; guidanceRevision?: number }) =>
      acknowledgePortalCase(id, tenantId, guidanceRevision),
    onSuccess: (res, { id }) => {
      queryClient.setQueryData<PortalCaseDetail>([...key, "cases", "detail", id], (old) =>
        old ? { ...old, acknowledged_at: res.acknowledged_at } : old
      );
      queryClient.invalidateQueries({ queryKey: [...key, "overview"] });
      queryClient.invalidateQueries({ queryKey: [...key, "action-plan"] });
      queryClient.invalidateQueries({ queryKey: [...key, "report"] });
    },
  });
}
