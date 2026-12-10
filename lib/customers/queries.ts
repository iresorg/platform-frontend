"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createCustomerUser,
  disableCustomerUser,
  fetchCustomer,
  fetchCustomerAIAnalysisAccess,
  fetchCustomerEndpoints,
  fetchCustomerOnboarding,
  fetchCustomerUsers,
  fetchCustomers,
  onboardCustomer,
  updateCustomerAIAnalysisAccess,
} from "@/lib/customers/api";
import { resendInvite } from "@/lib/auth/invite-api";
import type { AdminCreateUserPayload, AdminCustomerOnboardPayload } from "@/lib/customers/types";

export const customerKeys = {
  list: ["customers"] as const,
  detail: (id: string) => ["customers", id] as const,
  aiAnalysisAccess: (id: string) => ["customers", id, "ai-analysis-access"] as const,
  endpoints: (id: string) => ["customers", id, "endpoints"] as const,
  onboarding: (id: string) => ["customers", id, "onboarding"] as const,
  users: (id: string) => ["customers", id, "users"] as const,
};

export function useCustomersQuery(enabled = true) {
  return useQuery({ queryKey: customerKeys.list, queryFn: fetchCustomers, enabled, retry: false });
}

export function useCustomerQuery(id: string | undefined) {
  return useQuery({
    queryKey: customerKeys.detail(id ?? ""),
    queryFn: () => fetchCustomer(id as string),
    enabled: Boolean(id),
    retry: false,
  });
}

export function useCustomerAIAnalysisAccessQuery(customerId: string) {
  return useQuery({
    queryKey: customerKeys.aiAnalysisAccess(customerId),
    queryFn: () => fetchCustomerAIAnalysisAccess(customerId),
    retry: false,
  });
}

export function useUpdateCustomerAIAnalysisAccessMutation(customerId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (enabled: boolean) => updateCustomerAIAnalysisAccess(customerId, enabled),
    onSuccess: (access) => queryClient.setQueryData(customerKeys.aiAnalysisAccess(customerId), access),
  });
}

export function useCustomerEndpointsQuery(id: string | undefined) {
  return useQuery({
    queryKey: customerKeys.endpoints(id ?? ""),
    queryFn: () => fetchCustomerEndpoints(id as string),
    enabled: Boolean(id),
    retry: false,
  });
}

// Polled every 30s per the addendum.
export function useCustomerOnboardingQuery(id: string | undefined) {
  return useQuery({
    queryKey: customerKeys.onboarding(id ?? ""),
    queryFn: () => fetchCustomerOnboarding(id as string),
    enabled: Boolean(id),
    refetchInterval: 30_000,
    retry: false,
  });
}

export function useCustomerUsersQuery(id: string | undefined) {
  return useQuery({
    queryKey: customerKeys.users(id ?? ""),
    queryFn: () => fetchCustomerUsers(id as string),
    enabled: Boolean(id),
    retry: false,
  });
}

export function useCreateCustomerUserMutation(customerId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: AdminCreateUserPayload) => createCustomerUser(customerId, payload),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: customerKeys.users(customerId) }),
  });
}

export function useDisableCustomerUserMutation(customerId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) => disableCustomerUser(userId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: customerKeys.users(customerId) }),
  });
}

export function useResendInviteMutation(customerId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) => resendInvite(userId, customerId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: customerKeys.users(customerId) }),
  });
}

export function useOnboardCustomerMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: AdminCustomerOnboardPayload) => onboardCustomer(payload),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: customerKeys.list }),
  });
}
