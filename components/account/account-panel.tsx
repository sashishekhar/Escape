"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { changePassword, deleteAccount, logoutEverywhereElse, setEmailBrief } from "@/app/actions/account";
import { HudLabel, PX_BTN, PixelTitle } from "@/components/retro";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { PASSWORD_MIN } from "@/lib/password";
import { cn } from "@/lib/utils";

const INPUT = "h-11 rounded-none border-2 border-black bg-ink text-lg";

/** The interactive parts of /account: morning brief, password, other devices, delete. */
export function AccountPanel({ emailBrief, canBrief, otherSessions }: { emailBrief: boolean; canBrief: boolean; otherSessions: number }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [brief, setBrief] = useState(emailBrief);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");

  const toggleBrief = (on: boolean) =>
    startTransition(async () => {
      setBrief(on);
      const res = await setEmailBrief(on);
      if (!res.success) {
        setBrief(!on);
        toast.error(res.error);
      }
    });

  const submitPassword = () =>
    startTransition(async () => {
      const res = await changePassword({ current, next });
      if (!res.success) return void toast.error(res.error);
      setCurrent("");
      setNext("");
      toast.success("Password changed", { description: "Other devices were signed out." });
      router.refresh();
    });

  const signOutOthers = () =>
    startTransition(async () => {
      const res = await logoutEverywhereElse();
      if (!res.success) return void toast.error(res.error);
      toast.success(`Signed out ${res.data?.count ?? 0} other device${res.data?.count === 1 ? "" : "s"}`);
      router.refresh();
    });

  const remove = () =>
    startTransition(async () => {
      const res = await deleteAccount(deletePassword);
      if (!res.success) return void toast.error(res.error);
      // A full load on purpose: every client cache of this account goes with it
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign("/login");
    });

  return (
    <>
      {canBrief && (
        <section className="space-y-2">
          <PixelTitle as="h2">▸ Morning brief</PixelTitle>
          <label className="flex items-center justify-between gap-3 pixel-box bg-panel p-3">
            <span className="text-base text-foreground">Email me today&apos;s list at 07:00 IST</span>
            <Switch checked={brief} onCheckedChange={toggleBrief} disabled={pending} aria-label="Morning brief" />
          </label>
        </section>
      )}

      <section className="space-y-3">
        <PixelTitle as="h2">▸ Password</PixelTitle>
        <label className="block space-y-2">
          <HudLabel>Current password</HudLabel>
          <Input type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} className={INPUT} />
        </label>
        <label className="block space-y-2">
          <HudLabel>New password</HudLabel>
          <Input type="password" autoComplete="new-password" minLength={PASSWORD_MIN} value={next} onChange={(e) => setNext(e.target.value)} className={INPUT} />
        </label>
        <Button onClick={submitPassword} disabled={pending || !current || next.length < PASSWORD_MIN} className={PX_BTN.primary}>
          Change password
        </Button>
      </section>

      <section className="space-y-2">
        <PixelTitle as="h2">▸ Devices</PixelTitle>
        <p className="text-sm text-dim">
          {otherSessions ? `Also signed in on ${otherSessions} other device${otherSessions === 1 ? "" : "s"}.` : "Only signed in here."}
        </p>
        {otherSessions > 0 && (
          <Button onClick={signOutOthers} disabled={pending} className={PX_BTN.secondary}>
            Sign out the others
          </Button>
        )}
      </section>

      <section className="space-y-2">
        <PixelTitle as="h2">▸ Delete account</PixelTitle>
        <p className="text-sm text-dim">Deletes your account and everything you&apos;ve logged. This can&apos;t be undone: download a backup first.</p>
        {confirmDelete ? (
          <div className="space-y-2 border-2 border-rematch p-3">
            <label className="block space-y-2">
              <HudLabel>Password to confirm</HudLabel>
              <Input type="password" autoComplete="current-password" value={deletePassword} onChange={(e) => setDeletePassword(e.target.value)} className={INPUT} />
            </label>
            <div className="flex flex-wrap gap-2">
              <Button onClick={remove} disabled={pending || !deletePassword} className={cn(PX_BTN.secondary, "text-rematch")}>
                Delete everything
              </Button>
              <Button variant="ghost" onClick={() => setConfirmDelete(false)} className={PX_BTN.ghost}>
                Keep it
              </Button>
            </div>
          </div>
        ) : (
          <Button onClick={() => setConfirmDelete(true)} className={PX_BTN.secondary}>
            Delete account…
          </Button>
        )}
      </section>
    </>
  );
}
