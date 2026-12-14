"use client";

import { useState } from "react";
import { UserPlus } from "lucide-react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import * as z from "zod";
import { ClientChecklist } from "@/components/team/client-checklist";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useInviteStaffMutation } from "@/lib/staff/queries";
import type { StaffRole } from "@/lib/staff/types";

const schema = z.object({
  email: z.string().trim().min(1, "Email is required.").email("Enter a valid email."),
  first_name: z.string().trim().max(150),
  last_name: z.string().trim().max(150),
  role_id: z.string().uuid("Choose a staff role."),
  password: z.union([z.literal(""), z.string().min(12, "At least 12 characters.").refine((v) => v === v.trim(), "Remove leading or trailing spaces.")]),
});
type Values = z.infer<typeof schema>;

export function InviteStaffDialog({ roles }: { roles: StaffRole[] }) {
  const [open, setOpen] = useState(false);
  const [activateNow, setActivateNow] = useState(false);
  const available = roles.filter((role) => !role.is_suspended);
  const [clientIds, setClientIds] = useState<string[]>([]);
  const invite = useInviteStaffMutation();
  const {
    register,
    handleSubmit,
    control,
    reset,
    resetField,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { email: "", first_name: "", last_name: "", role_id: "", password: "" },
  });

  function close(next: boolean) {
    setOpen(next);
    if (!next) {
      setActivateNow(false);
      invite.reset();
      setClientIds([]);
      reset();
    }
  }

  async function onSubmit(values: Values) {
    if (activateNow && !values.password) {
      setError("password", { message: "Enter a password to activate the account." });
      return;
    }
    if (!available.some((role) => role.id === values.role_id)) {
      toast.error("Choose an available staff role.");
      return;
    }
    try {
      const res = await invite.mutateAsync({
        email: values.email,
        first_name: values.first_name || undefined,
        last_name: values.last_name || undefined,
        role_id: values.role_id,
        password: activateNow ? values.password : undefined,
        tenant_ids: clientIds.length ? clientIds : undefined,
      });
      toast.success(res.status === "invited" ? `Invitation created for ${res.email}. The email link expires in 72 hours.` : `${res.email} added as ${res.role_name}.`);
      close(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't add that staff member.");
    }
  }

  return (
    <>
      <Button disabled={!available.length} onClick={() => setOpen(true)}>
        <UserPlus aria-hidden="true" />
        Invite staff
      </Button>
      <Dialog open={open} onOpenChange={(next) => !isSubmitting && close(next)}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{activateNow ? "Add a staff member" : "Invite a staff member"}</DialogTitle>
            <DialogDescription>
              {activateNow ? "The account will be active immediately. No invitation email will be sent." :
                "They’ll receive a single-use email link to set their password. It expires in 72 hours."}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="staff-email">Email</Label>
              <Input autoComplete="email" id="staff-email" type="email" aria-invalid={!!errors.email} {...register("email")} />
              {errors.email && <p className="text-xs text-destructive">{errors.email.message}</p>}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="staff-first">First name</Label>
                <Input id="staff-first" maxLength={150} {...register("first_name")} />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="staff-last">Last name</Label>
                <Input id="staff-last" maxLength={150} {...register("last_name")} />
              </div>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label id="staff-role-label">Staff role</Label>
              <Controller
                control={control}
                name="role_id"
                render={({ field }) => (
                  <>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger className="w-full" aria-labelledby="staff-role-label" aria-invalid={!!errors.role_id}>
                        <SelectValue placeholder="Choose a staff role" />
                      </SelectTrigger>
                      <SelectContent>
                        {available.map((role) => <SelectItem key={role.id} value={role.id}>{role.name}</SelectItem>)}
                      </SelectContent>
                    </Select>
                    {available.some((role) => role.id === field.value && role.tier === "admin") && (
                      <p className="text-sm text-destructive">This grants administrator access across all clients.</p>
                    )}
                  </>
                )}
              />
              {errors.role_id && <p className="text-xs text-destructive">{errors.role_id.message}</p>}
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Clients (optional)</Label>
              <ClientChecklist idPrefix="invite-client" value={clientIds} onChange={setClientIds} />
            </div>
            <label className="flex cursor-pointer items-center gap-2 text-sm">
              <input type="checkbox" checked={activateNow} className="size-4 accent-primary" onChange={(e) => {
                setActivateNow(e.target.checked);
                resetField("password");
              }} />
              Set a password and activate immediately
            </label>
            {activateNow && (
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="staff-password">Password (at least 12 characters)</Label>
                <Input id="staff-password" type="password" autoComplete="new-password" aria-invalid={!!errors.password} {...register("password")} />
                {errors.password && <p className="text-xs text-destructive">{errors.password.message}</p>}
              </div>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" disabled={isSubmitting} onClick={() => close(false)}>Cancel</Button>
              <Button type="submit" disabled={isSubmitting || !available.length}>
                {isSubmitting ? "Submitting…" : activateNow ? "Add staff member" : "Send invitation"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
