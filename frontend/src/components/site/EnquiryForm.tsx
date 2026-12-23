import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { CheckCircle2, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { apiPost } from "@/lib/api";
import { errorMessage } from "@/lib/format";
import type { Enquiry, EnquiryIn } from "@/lib/types";
import { fieldClass } from "./ui-helpers";

interface Props {
  propertyId?: string;
  source: "contact" | "property";
  successMessage: string;
  defaultMessage?: string;
  testIdPrefix: string;
}

const EMPTY = { name: "", phone: "", email: "", message: "", website: "" };

export default function EnquiryForm({ propertyId = "", source, successMessage, defaultMessage = "", testIdPrefix }: Props) {
  const [form, setForm] = useState({ ...EMPTY, message: defaultMessage });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [sent, setSent] = useState(false);

  const mutation = useMutation({
    mutationFn: (body: EnquiryIn) => apiPost<Enquiry>("/enquiries", body),
    onSuccess: () => {
      setSent(true);
      setForm({ ...EMPTY, message: defaultMessage });
      toast.success(successMessage);
    },
    onError: (err) => toast.error(errorMessage(err, "Could not send your message")),
  });

  function validate(): boolean {
    const e: Record<string, string> = {};
    if (form.name.trim().length < 2) e.name = "Please enter your name";
    if (!/^[0-9+()\-\s]{7,20}$/.test(form.phone.trim())) e.phone = "Please enter a valid phone number";
    if (form.email.trim() && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.email.trim())) e.email = "Please enter a valid email";
    if (form.message.trim().length < 5) e.message = "Please write a short message";
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  function submit(ev: React.FormEvent) {
    ev.preventDefault();
    if (!validate()) return;
    mutation.mutate({ ...form, propertyId, source });
  }

  const set = (k: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  if (sent) {
    return (
      <div className="flex flex-col items-start gap-3 rounded-lg border border-wa/30 bg-[#DCFCE7]/50 p-6" data-testid={`${testIdPrefix}-success`}>
        <CheckCircle2 className="size-8 text-wa-dark" aria-hidden />
        <p className="font-medium text-ink">{successMessage}</p>
        <button type="button" onClick={() => setSent(false)} className="text-sm font-semibold text-maroon hover:underline" data-testid={`${testIdPrefix}-send-another`}>
          Send another message
        </button>
      </div>
    );
  }

  const field = (key: "name" | "phone" | "email", label: string, type: string, required: boolean, autoComplete: string) => (
    <div>
      <label htmlFor={`${testIdPrefix}-${key}`} className="mb-1.5 block text-sm font-medium text-ink">
        {label} {required && <span className="text-maroon">*</span>}
      </label>
      <input
        id={`${testIdPrefix}-${key}`}
        type={type}
        value={form[key]}
        onChange={set(key)}
        autoComplete={autoComplete}
        className={fieldClass}
        aria-invalid={!!errors[key]}
        data-testid={`${testIdPrefix}-${key}-input`}
      />
      {errors[key] && <p className="mt-1 text-xs text-destructive" data-testid={`${testIdPrefix}-${key}-error`}>{errors[key]}</p>}
    </div>
  );

  return (
    <form onSubmit={submit} noValidate className="space-y-4" data-testid={`${testIdPrefix}-form`}>
      {field("name", "Your Name", "text", true, "name")}
      <div className="grid gap-4 sm:grid-cols-2">
        {field("phone", "Phone Number", "tel", true, "tel")}
        {field("email", "Email Address", "email", false, "email")}
      </div>
      <div>
        <label htmlFor={`${testIdPrefix}-message`} className="mb-1.5 block text-sm font-medium text-ink">
          Message <span className="text-maroon">*</span>
        </label>
        <textarea
          id={`${testIdPrefix}-message`}
          rows={5}
          value={form.message}
          onChange={set("message")}
          className={`${fieldClass} h-auto py-2.5`}
          aria-invalid={!!errors.message}
          data-testid={`${testIdPrefix}-message-input`}
        />
        {errors.message && <p className="mt-1 text-xs text-destructive" data-testid={`${testIdPrefix}-message-error`}>{errors.message}</p>}
      </div>
      {/* Honeypot: hidden from people, irresistible to bots */}
      <input type="text" name="website" tabIndex={-1} autoComplete="off" value={form.website} onChange={set("website")} className="hidden" aria-hidden />
      <button
        type="submit"
        disabled={mutation.isPending}
        className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-md bg-maroon font-semibold text-white transition-[background-color,transform] hover:bg-maroon-dark active:scale-[0.99] disabled:opacity-70"
        data-testid={`${testIdPrefix}-submit-button`}
      >
        {mutation.isPending && <Loader2 className="size-4 animate-spin" aria-hidden />} Send Message
      </button>
    </form>
  );
}
