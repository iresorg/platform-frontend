"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import * as z from "zod";
import { useAuth } from "@/components/auth/auth-provider";
import { AuthHeading, AuthSplitLayout, authButtonClass, authInputClass, authLabelClass } from "@/components/auth/auth-split-layout";
import { AppLoadingScreen } from "@/components/shared/app-loading-screen";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApiError } from "@/lib/api-error";
import { acceptInvite, getInvitePreview, type InvitePreview } from "@/lib/auth/invite-api";
import { roleHome } from "@/lib/auth/roles";
import { storeRefreshToken } from "@/lib/auth/storage";
import { switchTenant } from "@/lib/tenants/api";

const EYEBROW = "CLIENT PORTAL";
const HEADLINE = "Your security team is already watching.";
const DESCRIPTION = "Set a password to see your devices, incidents and plain-language guidance — nothing technical, just what matters to you.";

const PASSWORD_MIN = 12;

const schema = z
  .object({
    password: z.string().min(PASSWORD_MIN, `Use at least ${PASSWORD_MIN} characters.`),
    confirm: z.string().min(1, "Confirm your password."),
  })
  .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "Passwords don't match." });
type Values = z.infer<typeof schema>;

type LinkState = "loading" | "valid" | "expired" | "error";

function AcceptInviteForm() {
  const router = useRouter();
  const { refreshSession } = useAuth();
  const searchParams = useSearchParams();
  // Read once and kept in state: the effect below strips it from the
  // address bar, and Next syncs replaceState into useSearchParams, so
  // reading it on every render would lose it straight away.
  const [token] = useState(() => searchParams.get("token") ?? "");
  const [linkState, setLinkState] = useState<LinkState>("loading");
  const [lookupAttempt, setLookupAttempt] = useState(0);
  const [preview, setPreview] = useState<InvitePreview | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema) });

  useEffect(() => {
    // Strip the token from the address bar the moment the page loads —
    // it should never end up in logs, analytics or browser history.
    if (typeof window !== "undefined" && window.location.search) {
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, []);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    getInvitePreview(token)
      .then((data) => {
        if (cancelled) return;
        setPreview(data);
        setLinkState("valid");
      })
      .catch((err) => {
        if (cancelled) return;
        // 410 (used/expired) and 400/404 (unknown token) mean the link is
        // dead; anything else (429, 5xx, network) is worth retrying.
        const dead = err instanceof ApiError && [400, 404, 410].includes(err.status);
        setLinkState(dead ? "expired" : "error");
      });
    return () => {
      cancelled = true;
    };
  }, [token, lookupAttempt]);

  async function onSubmit(values: Values) {
    setFormError(null);
    if (preview && values.password.trim().toLowerCase() === preview.email.trim().toLowerCase()) {
      setError("password", { message: "Your password can't be your email address." });
      return;
    }
    let data;
    try {
      data = await acceptInvite({ token, password: values.password });
    } catch (err) {
      if (err instanceof ApiError && err.status === 410) {
        setLinkState("expired");
      } else if (err instanceof ApiError && err.status === 422) {
        setError("password", { message: err.message || "That password isn't allowed. Try a different one." });
      } else if (err instanceof ApiError && err.status === 429) {
        setFormError("Too many attempts. Wait a minute, then try again.");
      } else {
        setFormError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
      }
      return;
    }
    if (!data.access_token) {
      setFormError("Your password is set, but we couldn't sign you in. Sign in with your new password.");
      return;
    }
    try {
      let user = await refreshSession(data.access_token);
      storeRefreshToken(data.refresh_token);
      // Open the portal of the organization that sent the invite, even if
      // the account belongs to more than one.
      const tenantId = data.active_tenant?.id;
      if (!preview?.is_staff && tenantId && user.customer_id !== tenantId) {
        const switched = await switchTenant({ tenant_id: tenantId });
        storeRefreshToken(switched.refresh_token);
        user = await refreshSession(switched.access_token ?? data.access_token);
      }
      router.replace(roleHome(user.role));
    } catch {
      setFormError("Your password is set, but we couldn't sign you in. Sign in with your new password.");
    }
  }

  const banner = preview?.is_staff ? {
    eyebrow: "STAFF WORKSPACE",
    headline: "Join iRES Security Operations",
    description: "Set your password to access the staff workspace and your assigned clients.",
  } : preview ? { eyebrow: EYEBROW, headline: HEADLINE, description: DESCRIPTION } : {
    eyebrow: "iRES",
    headline: "Your iRES invitation",
    description: "Use the latest invitation email to finish setting up your account.",
  };

  const effectiveState: LinkState = !token ? "expired" : linkState;

  if (effectiveState === "loading") {
    return (
      <AuthSplitLayout {...banner}>
        <AuthHeading eyebrow="ONE MOMENT" title="Checking your invite..." subtitle="" />
      </AuthSplitLayout>
    );
  }

  if (effectiveState === "expired") {
    return (
      <AuthSplitLayout {...banner}>
        <AuthHeading eyebrow="INVITE LINK" title="This link isn't valid" subtitle="" />
        <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          This invite link has expired or was already used. Ask your iRES contact to send you a new link.
        </p>
        <p className="text-center text-sm text-muted-foreground">
          <Link href="/login" className="font-medium text-primary hover:underline">
            Back to sign in
          </Link>
        </p>
      </AuthSplitLayout>
    );
  }

  if (effectiveState === "error") {
    return (
      <AuthSplitLayout {...banner}>
        <AuthHeading eyebrow="INVITE LINK" title="We couldn't check your invite" subtitle="" />
        <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          Something went wrong on our side, or there were too many attempts. Wait a moment and try again.
        </p>
        <Button
          type="button"
          size="lg"
          className={authButtonClass}
          onClick={() => {
            setLinkState("loading");
            setLookupAttempt((n) => n + 1);
          }}
        >
          Try again
        </Button>
      </AuthSplitLayout>
    );
  }

  return (
    <AuthSplitLayout {...banner}>
      <AuthHeading
        eyebrow="SET YOUR PASSWORD"
        title={preview?.is_staff ? "Set up your staff account" : `Welcome, ${preview?.customer_name ?? ""}`}
        subtitle={preview?.is_staff && preview.role_name ? `You’ve been invited as ${preview.role_name}.` : "Choose a password to finish setting up your account."}
      />

      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-5" noValidate>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="email" className={authLabelClass}>
            Email
          </Label>
          <Input id="email" value={preview?.email ?? ""} readOnly disabled className={authInputClass} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="password" className={authLabelClass}>
            New password
          </Label>
          <Input
            id="password"
            type="password"
            autoComplete="new-password"
            className={authInputClass}
            aria-invalid={!!errors.password}
            aria-describedby="password-rules"
            {...register("password")}
          />
          <p id="password-rules" className="text-xs text-muted-foreground">At least {PASSWORD_MIN} characters, and not your email address.</p>
          {errors.password && <p className="text-xs text-destructive">{errors.password.message}</p>}
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="confirm" className={authLabelClass}>
            Confirm password
          </Label>
          <Input
            id="confirm"
            type="password"
            autoComplete="new-password"
            className={authInputClass}
            aria-invalid={!!errors.confirm}
            {...register("confirm")}
          />
          {errors.confirm && <p className="text-xs text-destructive">{errors.confirm.message}</p>}
        </div>
        {formError && (
          <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {formError}
          </p>
        )}
        <Button type="submit" disabled={isSubmitting} size="lg" className={`mt-1 ${authButtonClass}`}>
          {isSubmitting ? "Setting up your account..." : "Set password and sign in"}
        </Button>
      </form>
    </AuthSplitLayout>
  );
}

export default function AcceptInvitePage() {
  return (
    <Suspense fallback={<AppLoadingScreen />}>
      <AcceptInviteForm />
    </Suspense>
  );
}
