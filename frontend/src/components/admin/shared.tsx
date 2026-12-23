import { useRef, useState } from "react";
import { ImagePlus, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { errorMessage, mediaUrl } from "@/lib/format";
import { uploadWithProgress } from "@/lib/upload";
import type { ImageMeta } from "@/lib/types";

export const inputCls =
  "h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-ink placeholder:text-ink-muted/60 transition-[border-color,box-shadow] focus:border-maroon focus:outline-none focus:ring-2 focus:ring-maroon/15 disabled:bg-cream-deep";

export function Field({ label, htmlFor, hint, required, children, className = "" }: { label: string; htmlFor: string; hint?: string; required?: boolean; children: React.ReactNode; className?: string }) {
  return (
    <div className={className}>
      <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-medium text-ink">
        {label} {required && <span className="text-maroon">*</span>}
      </label>
      {children}
      {hint && <p className="mt-1 text-xs text-ink-muted">{hint}</p>}
    </div>
  );
}

export function Section({ title, description, children, testId }: { title: string; description?: string; children: React.ReactNode; testId?: string }) {
  return (
    <section className="rounded-xl border border-line bg-white p-5 sm:p-6" data-testid={testId}>
      <h2 className="text-lg font-semibold text-ink" style={{ fontFamily: "var(--font-sans)" }}>{title}</h2>
      {description && <p className="mt-1 text-sm text-ink-muted">{description}</p>}
      <div className="mt-5">{children}</div>
    </section>
  );
}

export function PageHeader({ title, description, actions }: { title: string; description?: string; actions?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-2xl font-bold text-ink" style={{ fontFamily: "var(--font-sans)" }} data-testid="admin-page-title">{title}</h1>
        {description && <p className="mt-1 text-sm text-ink-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = "Delete",
  onConfirm,
  pending,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  description: React.ReactNode;
  confirmLabel?: string;
  onConfirm: () => void;
  pending?: boolean;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-testid="confirm-dialog">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription render={<div />}>{description}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" data-testid="confirm-dialog-cancel" />}>Cancel</DialogClose>
          <Button variant="destructive" onClick={onConfirm} disabled={pending} data-testid="confirm-dialog-confirm">
            {pending && <Loader2 className="size-4 animate-spin" />} {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Single-image slot for branding/content (logo, favicon, hero, OG image, category image). */
export function ImageSlot({
  value,
  onChange,
  category,
  label,
  testId,
  aspect = "aspect-video",
}: {
  value: string;
  onChange: (relPath: string) => void;
  category: "branding" | "content";
  label: string;
  testId: string;
  aspect?: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<number | null>(null);
  async function pick(file: File | undefined) {
    if (!file) return;
    const form = new FormData();
    form.append("category", category);
    form.append("file", file);
    setProgress(0);
    try {
      const meta = await uploadWithProgress<ImageMeta>("/admin/images", form, setProgress);
      onChange(meta.relPath);
      toast.success(`${label} uploaded — remember to save`);
    } catch (err) {
      toast.error(errorMessage(err, "Upload failed"));
    } finally {
      setProgress(null);
      if (ref.current) ref.current.value = "";
    }
  }
  return (
    <div data-testid={testId}>
      <div className={`relative overflow-hidden rounded-lg border border-dashed border-line bg-cream-deep ${aspect}`}>
        {value ? (
          <img src={mediaUrl(value)} alt={label} className="h-full w-full object-contain" data-testid={`${testId}-preview`} />
        ) : (
          <div className="flex h-full items-center justify-center text-xs text-ink-muted">No image</div>
        )}
        {progress !== null && (
          <div className="absolute inset-x-0 bottom-0 h-1.5 bg-white/60"><div className="h-full bg-maroon transition-[width]" style={{ width: `${progress}%` }} /></div>
        )}
      </div>
      <div className="mt-2 flex gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => ref.current?.click()} disabled={progress !== null} data-testid={`${testId}-upload-button`}>
          {progress !== null ? <Loader2 className="size-3.5 animate-spin" /> : <ImagePlus className="size-3.5" />} {value ? "Replace" : "Upload"}
        </Button>
        {value && (
          <Button type="button" variant="ghost" size="sm" onClick={() => onChange("")} data-testid={`${testId}-remove-button`}>
            <Trash2 className="size-3.5" /> Remove
          </Button>
        )}
      </div>
      <input ref={ref} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => pick(e.target.files?.[0])} data-testid={`${testId}-file-input`} />
    </div>
  );
}
