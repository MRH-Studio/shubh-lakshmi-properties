import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { apiGet, apiPost } from "@/lib/api";
import { errorMessage } from "@/lib/format";
import { queryClient } from "@/lib/queryClient";
import type { AdminUser } from "@/lib/types";
import { Field, inputCls, PageHeader, Section } from "@/components/admin/shared";

export default function AdminAccount() {
  const me = useQuery({ queryKey: ["admin-me"], queryFn: () => apiGet<{ user: AdminUser }>("/admin/me") });
  const [email, setEmail] = useState({ newEmail: "", currentPassword: "" });
  const [pw, setPw] = useState({ currentPassword: "", newPassword: "", confirm: "" });
  const [pwErr, setPwErr] = useState("");

  const changeEmail = useMutation({
    mutationFn: () => apiPost<{ user: AdminUser; message: string }>("/admin/change-email", email),
    onSuccess: (r) => {
      toast.success(r.message);
      setEmail({ newEmail: "", currentPassword: "" });
      queryClient.setQueryData(["admin-me"], { user: r.user });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const changePw = useMutation({
    mutationFn: () => apiPost<{ message: string }>("/admin/change-password", { currentPassword: pw.currentPassword, newPassword: pw.newPassword }),
    onSuccess: (r) => {
      toast.success(r.message);
      setPw({ currentPassword: "", newPassword: "", confirm: "" });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  function submitPw(e: React.FormEvent) {
    e.preventDefault();
    setPwErr("");
    if (pw.newPassword.length < 8) return setPwErr("New password must be at least 8 characters");
    if (!/[A-Za-z]/.test(pw.newPassword) || !/\d/.test(pw.newPassword)) return setPwErr("Use at least one letter and one number");
    if (pw.newPassword !== pw.confirm) return setPwErr("The two new passwords do not match");
    changePw.mutate();
  }
  function submitEmail(e: React.FormEvent) {
    e.preventDefault();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.newEmail)) return toast.error("Enter a valid email address");
    if (!email.currentPassword) return toast.error("Enter your current password to confirm");
    changeEmail.mutate();
  }

  return (
    <>
      <PageHeader title="My Account" description="Your admin login. This is separate from the public business email shown on the website." />
      <div className="grid gap-5 lg:grid-cols-2">
        <Section title="Change login email">
          <p className="mb-4 text-sm">Current: <strong data-testid="account-current-email">{me.data?.user.email}</strong></p>
          <form onSubmit={submitEmail} noValidate className="space-y-4" data-testid="change-email-form">
            <Field label="New login email" htmlFor="acc-new-email"><input id="acc-new-email" type="email" autoComplete="username" value={email.newEmail} onChange={(e) => setEmail({ ...email, newEmail: e.target.value })} className={inputCls} data-testid="change-email-new-input" /></Field>
            <Field label="Current password" htmlFor="acc-email-pw" hint="Required to confirm it's you"><input id="acc-email-pw" type="password" autoComplete="current-password" value={email.currentPassword} onChange={(e) => setEmail({ ...email, currentPassword: e.target.value })} className={inputCls} data-testid="change-email-password-input" /></Field>
            <Button type="submit" disabled={changeEmail.isPending} className="bg-maroon hover:bg-maroon-dark" data-testid="change-email-submit-button">{changeEmail.isPending && <Loader2 className="size-4 animate-spin" />} Update email</Button>
          </form>
        </Section>
        <Section title="Change password">
          <form onSubmit={submitPw} noValidate className="space-y-4" data-testid="change-password-form">
            <Field label="Current password" htmlFor="acc-cur-pw"><input id="acc-cur-pw" type="password" autoComplete="current-password" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} className={inputCls} data-testid="change-password-current-input" /></Field>
            <Field label="New password" htmlFor="acc-new-pw" hint="At least 8 characters with a letter and a number"><input id="acc-new-pw" type="password" autoComplete="new-password" value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} className={inputCls} data-testid="change-password-new-input" /></Field>
            <Field label="Confirm new password" htmlFor="acc-confirm-pw"><input id="acc-confirm-pw" type="password" autoComplete="new-password" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} className={inputCls} data-testid="change-password-confirm-input" /></Field>
            {pwErr && <p className="text-sm text-destructive" data-testid="change-password-error">{pwErr}</p>}
            <Button type="submit" disabled={changePw.isPending} className="bg-maroon hover:bg-maroon-dark" data-testid="change-password-submit-button">{changePw.isPending && <Loader2 className="size-4 animate-spin" />} Update password</Button>
          </form>
        </Section>
      </div>
      <p className="mt-5 text-xs text-ink-muted">Changing your email or password signs out every other device. Sessions expire after 12 hours of inactivity.</p>
    </>
  );
}
