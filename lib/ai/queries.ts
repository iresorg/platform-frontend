"use client";

import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useAuth } from "@/components/auth/auth-provider";
import {
  approveDraft,
  denyDraft,
  editDraft,
  fetchAnalysisJob,
  fetchDraft,
  fetchDrafts,
  requestAnalysis,
} from "@/lib/ai/api";
import { ANALYSIS_ACTIVE, type AnalysisSubjectType, type ApproveDraftPayload } from "@/lib/ai/types";
import { alertKeys } from "@/lib/alerts/queries";
import { incidentKeys } from "@/lib/incidents/queries";

const JOB_POLL_MS = 3000;

// Keys carry the tenant, so switching tenant stops the old polls and
// never shows one tenant's drafts under another.
export const aiKeys = {
  all: ["ai"] as const,
  job: (tenant: string, id: string) => ["ai", tenant, "job", id] as const,
  drafts: (tenant: string, page: number) => ["ai", tenant, "drafts", page] as const,
  draft: (tenant: string, id: string) => ["ai", tenant, "draft", id] as const,
};

function useTenantId() {
  return useAuth().user?.customer_id ?? "";
}

// The alert or case detail carries the latest job in ai_analysis.
function refreshSubject(queryClient: QueryClient, type: AnalysisSubjectType, id: string) {
  if(type==="finding" || type==="scan"){void queryClient.invalidateQueries({queryKey:["security"]}); return}
  void queryClient.invalidateQueries({ queryKey: type === "alert" ? alertKeys.detail(id) : incidentKeys.detail(id) });
}

// Polls while the job is queued or running; stops on any other status.
export function useAnalysisJobQuery(id: string | undefined, enabled: boolean) {
  const tenant = useTenantId();
  return useQuery({
    queryKey: aiKeys.job(tenant, id ?? ""),
    queryFn: () => fetchAnalysisJob(id as string),
    enabled: Boolean(id && tenant) && enabled,
    refetchInterval: (q) => (q.state.data && !ANALYSIS_ACTIVE.includes(q.state.data.status) ? false : JOB_POLL_MS),
    retry: false,
  });
}

export function useRequestAnalysisMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ type, id, key }: { type: AnalysisSubjectType; id: string; key: string }) => requestAnalysis(type, id, key),
    onSettled: (_job, _err, { type, id }) => refreshSubject(queryClient, type, id),
  });
}

export function useDraftsQuery(page: number) {
  const tenant = useTenantId();
  return useQuery({
    queryKey: aiKeys.drafts(tenant, page),
    queryFn: () => fetchDrafts(page), refetchInterval:15000,
    enabled: Boolean(tenant),
    retry: false,
  });
}

export function useDraftQuery(id: string | null) {
  const tenant = useTenantId();
  return useQuery({
    queryKey: aiKeys.draft(tenant, id ?? ""),
    queryFn: () => fetchDraft(id as string),
    enabled: Boolean(id && tenant),
    retry: false,
  });
}

// After any decision: the draft, the queue, the subject's detail and the
// Overview badge all change.
function useAfterDecision() {
  const queryClient = useQueryClient();
  return (draft: { subject_type: AnalysisSubjectType; subject_id: string }) => {
    void queryClient.invalidateQueries({ queryKey: aiKeys.all });
    void queryClient.invalidateQueries({ queryKey: ["metrics", "overview"] });
    void queryClient.invalidateQueries({queryKey:["security"]});
    refreshSubject(queryClient, draft.subject_type, draft.subject_id);
  };
}

export function useEditDraftMutation() {
  const after = useAfterDecision();
  return useMutation({
    mutationFn: ({ id, revision, summary }: { id: string; revision: number; summary: string }) => editDraft(id, revision, summary),
    onSuccess: after,
  });
}

export function useApproveDraftMutation() {
  const after = useAfterDecision();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: ApproveDraftPayload }) => approveDraft(id, payload),
    onSuccess: after,
  });
}

export function useDenyDraftMutation() {
  const after = useAfterDecision();
  return useMutation({
    mutationFn: ({ id, revision }: { id: string; revision: number }) => denyDraft(id, revision),
    onSuccess: after,
  });
}
