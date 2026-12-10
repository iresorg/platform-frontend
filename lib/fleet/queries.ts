"use client";

import { useAuth } from "@/components/auth/auth-provider";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFleetToken, fetchFleetDevices, fetchFleetTokens, revokeFleetToken } from "@/lib/fleet/api";
import type { CreateEnrollmentTokenInput } from "@/lib/fleet/types";

function useFleetScope() {
  const { user } = useAuth();
  const tenantId = user?.customer_id;
  const scope = ["fleet", user?.id, tenantId] as const;
  return {
    tenantId,
    enabled: Boolean(tenantId),
    tokensKey: [...scope, "tokens"] as const,
    devicesKey: [...scope, "devices"] as const,
  };
}

export function useFleetTokensQuery() {
  const { tokensKey, tenantId, enabled } = useFleetScope();
  return useQuery({ queryKey: tokensKey, queryFn: () => fetchFleetTokens(tenantId), enabled, retry: false });
}

export function useCreateFleetTokenMutation() {
  const queryClient = useQueryClient();
  const { tokensKey, tenantId } = useFleetScope();
  return useMutation({
    mutationFn: (input: CreateEnrollmentTokenInput) => createFleetToken(input, tenantId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: tokensKey }),
  });
}

export function useRevokeFleetTokenMutation() {
  const queryClient = useQueryClient();
  const { tokensKey, tenantId } = useFleetScope();
  return useMutation({
    mutationFn: (id: string) => revokeFleetToken(id, tenantId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: tokensKey }),
  });
}

// Drives both the device inventory and the "enrolling now" panel (devices
// with status PENDING) — there's no separate pending-devices endpoint, so
// callers filter this list client-side.
export function useFleetDevicesQuery(poll = false) {
  const { devicesKey, tenantId, enabled } = useFleetScope();
  return useQuery({
    queryKey: devicesKey,
    queryFn: () => fetchFleetDevices(tenantId),
    enabled,
    retry: false,
    refetchInterval: poll ? 4000 : false,
  });
}
