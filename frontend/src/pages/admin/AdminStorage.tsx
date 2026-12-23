import { useMutation, useQuery } from "@tanstack/react-query";
import { HardDrive, Loader2, RefreshCw, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { apiGet, apiPost } from "@/lib/api";
import { errorMessage, formatBytes } from "@/lib/format";
import { queryClient } from "@/lib/queryClient";
import type { CleanupResult, StorageStats } from "@/lib/types";
import { ConfirmDialog, PageHeader, Section } from "@/components/admin/shared";

const CAT_LABEL: Record<string, string> = { properties: "Property images", branding: "Branding images", content: "Content images", temp: "Temporary files", logs: "Logs", config: "Configuration", app: "Application files", other: "Other files", uploads_other: "Other uploads" };

export default function AdminStorage() {
  const [confirm, setConfirm] = useState(false);
  const stats = useQuery({ queryKey: ["admin-storage"], queryFn: () => apiGet<StorageStats>("/admin/storage/stats") });
  const cleanup = useMutation({
    mutationFn: () => apiPost<CleanupResult>("/admin/storage/cleanup-orphans"),
    onSuccess: (r) => {
      toast.success(`Deleted ${r.deleted} unused file(s), freed ${formatBytes(r.freedBytes)}`);
      setConfirm(false);
      queryClient.invalidateQueries({ queryKey: ["admin-storage"] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const temp = useMutation({
    mutationFn: () => apiPost<CleanupResult>("/admin/storage/cleanup-temp"),
    onSuccess: (r) => {
      toast.success(`Cleared ${formatBytes(r.freedBytes)} of stale temporary files`);
      queryClient.invalidateQueries({ queryKey: ["admin-storage"] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const d = stats.data;
  const pct = d ? Math.min(100, d.percentUsed) : 0;
  const barColor = pct >= 95 ? "bg-destructive" : pct >= 80 ? "bg-gold" : "bg-wa-dark";

  return (
    <>
      <PageHeader
        title="Storage"
        description="Live usage of the server storage folder — measured on disk, not estimated."
        actions={<Button variant="outline" onClick={() => stats.refetch()} disabled={stats.isFetching} data-testid="storage-refresh-button"><RefreshCw className={`size-4 ${stats.isFetching ? "animate-spin" : ""}`} /> Refresh</Button>}
      />
      {stats.isPending && <Loader2 className="size-6 animate-spin text-maroon" />}
      {stats.isError && <p className="text-sm text-destructive">{errorMessage(stats.error)}</p>}
      {d && (
        <div className="space-y-5">
          {d.warnings.length > 0 && (
            <div className={`rounded-xl border p-4 text-sm font-medium ${pct >= 95 ? "border-destructive/40 bg-destructive/5 text-destructive" : "border-gold bg-gold/10 text-[#5c4a0d]"}`} role="alert" data-testid="storage-warning">
              {pct >= 100 ? "Storage limit reached — new uploads are blocked. Delete unused images to free space." : d.warnings[d.warnings.length - 1]}
            </div>
          )}
          <Section title="Usage">
            <div className="flex items-center gap-3">
              <HardDrive className="size-8 text-maroon" />
              <div className="flex-1">
                <div className="flex justify-between text-sm"><span data-testid="storage-used">{formatBytes(d.usedBytes)} used</span><span data-testid="storage-limit">of {formatBytes(d.limitBytes)}</span></div>
                <div className="mt-2 h-3 overflow-hidden rounded-full bg-cream-deep"><div className={`h-full ${barColor} transition-[width]`} style={{ width: `${Math.max(pct, 0.5)}%` }} data-testid="storage-bar" /></div>
              </div>
            </div>
            <dl className="mt-5 grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
              <div><dt className="text-ink-muted">Remaining</dt><dd className="font-semibold" data-testid="storage-remaining">{formatBytes(d.remainingBytes)}</dd></div>
              <div><dt className="text-ink-muted">Percent used</dt><dd className="font-semibold" data-testid="storage-percent">{d.percentUsed.toFixed(2)}%</dd></div>
              <div><dt className="text-ink-muted">Uploaded images</dt><dd className="font-semibold" data-testid="storage-image-count">{d.imageCount}</dd></div>
              <div><dt className="text-ink-muted">Files on disk</dt><dd className="font-semibold" data-testid="storage-file-count">{d.fileCount}</dd></div>
            </dl>
            <p className="mt-4 text-xs text-ink-muted" data-testid="storage-quota-note">
              Folder: <code>{d.root}</code> · Limit: {d.limitBytes.toLocaleString()} bytes · {d.quotaMechanism}. {d.quotaNote}
            </p>
          </Section>

          <div className="grid gap-5 lg:grid-cols-2">
            <Section title="Usage by category">
              <ul className="divide-y divide-cream-deep text-sm" data-testid="storage-by-category">
                {d.byCategory.map((c) => (
                  <li key={c.name} className="flex justify-between py-2"><span>{CAT_LABEL[c.name] ?? c.name} <span className="text-ink-muted">({c.files})</span></span><span className="font-semibold">{formatBytes(c.bytes)}</span></li>
                ))}
                {d.byCategory.length === 0 && <li className="py-2 text-ink-muted">No files yet</li>}
              </ul>
            </Section>
            <Section title="Largest files">
              <ul className="divide-y divide-cream-deep text-sm" data-testid="storage-largest-files">
                {d.largestFiles.map((f) => (
                  <li key={f.relPath} className="flex justify-between gap-3 py-2"><span className="truncate font-mono text-xs">{f.relPath}</span><span className="shrink-0 font-semibold">{formatBytes(f.bytes)}</span></li>
                ))}
              </ul>
            </Section>
          </div>

          {d.missingCount > 0 && (
            <div className="rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-900" role="alert" data-testid="storage-missing-files-alert">
              <p className="font-semibold">{d.missingCount} image file(s) referenced by the website are missing from disk.</p>
              <p className="mt-1">These images will appear broken. Re-upload them from the affected property, or check that the storage folder is on persistent disk.</p>
              <ul className="mt-2 max-h-32 overflow-y-auto font-mono text-xs" data-testid="storage-missing-files-list">
                {d.missingFiles.map((r) => <li key={r} className="truncate">{r}</li>)}
              </ul>
            </div>
          )}

          <Section title="Unused uploaded files" description="Images on disk that no property, category or website setting uses (e.g. replaced logos).">
            <p className="text-sm" data-testid="storage-orphan-summary">{d.orphanCount} unused file(s) · {formatBytes(d.orphanBytes)}</p>
            {d.orphans.length > 0 && (
              <ul className="mt-3 max-h-48 overflow-y-auto rounded border border-line text-xs" data-testid="storage-orphan-list">
                {d.orphans.map((f) => <li key={f.relPath} className="flex justify-between border-b border-cream-deep px-3 py-1.5 font-mono"><span className="truncate">{f.relPath}</span><span>{formatBytes(f.bytes)}</span></li>)}
              </ul>
            )}
            <div className="mt-4 flex flex-wrap gap-2">
              <Button variant="destructive" disabled={d.orphanCount === 0} onClick={() => setConfirm(true)} data-testid="storage-cleanup-orphans-button"><Trash2 className="size-4" /> Delete unused files</Button>
              <Button variant="outline" onClick={() => temp.mutate()} disabled={temp.isPending} data-testid="storage-cleanup-temp-button">Clear stale temporary files</Button>
            </div>
          </Section>
        </div>
      )}
      <ConfirmDialog open={confirm} onOpenChange={setConfirm} title="Delete unused files?" description={`${d?.orphanCount ?? 0} file(s) not used anywhere on the website will be permanently deleted (${formatBytes(d?.orphanBytes ?? 0)}).`} onConfirm={() => cleanup.mutate()} pending={cleanup.isPending} />
    </>
  );
}
