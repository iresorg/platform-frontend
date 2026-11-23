"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Plus } from "lucide-react";
import { RequirePermission } from "@/components/auth/require-permission";
import { DraftsSection } from "@/components/ai/drafts-section";
import { ScanDialog } from "@/components/ai/scan-dialog";
import { ScansSection } from "@/components/ai/scans-section";
import { WorkerStrip } from "@/components/ai/worker-strip";
import { MockDataBanner } from "@/components/shared/mock-data-banner";
import { Button } from "@/components/ui/button";
import { useCan } from "@/hooks/use-can";
import type { AiScan } from "@/lib/ai/types";

// The iRES AI page (formerly AI Review). Drafts are live; scans, Create
// scan, Investigate and the worker strip still run on demo data.
function IresAiScreen() {
  const params = useSearchParams();
  const can = useCan();
  const canScan = can("ai.review");
  const [dialog, setDialog] = useState<{ open: boolean; scan: AiScan | null }>({ open: false, scan: null });

  return (
    <RequirePermission code="ai.view">
      <div className="flex flex-col gap-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-xl">iRES AI</h1>
            <p className="text-sm text-muted-foreground">
              Analysis drafts for the selected client. Nothing reaches the client until it&rsquo;s approved here.
            </p>
          </div>
          {canScan && (
            <Button onClick={() => setDialog({ open: true, scan: null })}>
              <Plus aria-hidden="true" />
              Create scan
            </Button>
          )}
        </div>

        <DraftsSection initialDraftId={params.get("draft")} />

        {canScan && (
          <>
            <h2 className="mt-2 font-heading text-lg font-bold">Scans and worker</h2>
            <MockDataBanner endpoint="/ai/scans and /ai/worker" />
            <WorkerStrip />
            <ScansSection onEdit={(scan) => setDialog({ open: true, scan })} />
          </>
        )}

        <ScanDialog open={dialog.open} scan={dialog.scan} onOpenChange={(open) => setDialog((d) => ({ ...d, open }))} />
      </div>
    </RequirePermission>
  );
}

export default function IresAiPage() {
  return (
    <Suspense>
      <IresAiScreen />
    </Suspense>
  );
}
