"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { useStaffPermissionsQuery, useStaffRoleMutation } from "@/lib/staff/queries";
import type { StaffRole } from "@/lib/staff/types";

export function StaffRoleDialog({ role, onClose }: { role?: StaffRole; onClose: () => void }) {
  const [name, setName] = useState(role?.name ?? "");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState(role?.permissions ?? []);
  const permissions = useStaffPermissionsQuery();
  const save = useStaffRoleMutation();
  const filter = search.trim().toLowerCase();
  const matches = permissions.data?.filter((p) => `${p.name} ${p.code}`.toLowerCase().includes(filter));
  const ready = permissions.isSuccess && !!permissions.data.length && !!name.trim() && selected.length > 0;

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!ready || save.isPending) return;
    const payload = { name: name.trim(), permission_codes: selected };
    save.mutate(role ? { action: "edit", id: role.id, payload } : { action: "create", payload }, {
      onSuccess: () => {
        toast.success(role ? "Staff role updated." : "Staff role created.");
        onClose();
      },
    });
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !save.isPending && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{role ? "Edit staff role" : "Create staff role"}</DialogTitle>
          <DialogDescription>Permissions apply to everyone assigned this iRES staff role.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <div className="grid gap-1.5">
            <Label htmlFor="staff-role-name">Role name</Label>
            <Input id="staff-role-name" required maxLength={150} value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <fieldset className="grid min-w-0 gap-2">
            <legend className="mb-2 font-medium">Permissions <span className="font-normal text-muted-foreground">({selected.length} selected)</span></legend>
            {permissions.isLoading && <Skeleton className="h-32" />}
            {permissions.isError && (
              <p role="alert" className="text-destructive">
                Couldn&rsquo;t load staff permissions. <button type="button" className="underline" onClick={() => void permissions.refetch()}>Retry</button>
              </p>
            )}
            {permissions.isSuccess && (
              <>
                <Input type="search" placeholder="Search permissions" aria-label="Search permissions" value={search} onChange={(e) => setSearch(e.target.value)} />
                <div className="max-h-[36dvh] divide-y overflow-y-auto rounded-md border">
                  {matches?.map(({ code, name }) => (
                    <label key={code} className="flex cursor-pointer items-center gap-3 px-3 py-2 hover:bg-muted">
                      <input type="checkbox" className="size-4 shrink-0 accent-primary" checked={selected.includes(code)}
                        onChange={(e) => setSelected(e.target.checked ? [...selected, code] : selected.filter((c) => c !== code))} />
                      <span>{name}<span className="block font-mono text-xs text-muted-foreground">{code}</span></span>
                    </label>
                  ))}
                  {!matches?.length && <p className="p-3 text-muted-foreground">{filter ? "No matching permissions." : "No staff permissions available."}</p>}
                </div>
              </>
            )}
          </fieldset>
          {save.error && <p role="alert" className="text-destructive">{save.error.message}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={save.isPending} onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={!ready || save.isPending}>{save.isPending ? "Saving…" : role ? "Save changes" : "Create role"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
