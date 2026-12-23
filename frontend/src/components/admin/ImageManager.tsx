import { useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, ImagePlus, Loader2, RefreshCw, Star, Trash2, UploadCloud } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { apiDelete, apiPatch } from "@/lib/api";
import { errorMessage, formatBytes, mediaUrl } from "@/lib/format";
import { queryClient } from "@/lib/queryClient";
import { uploadWithProgress } from "@/lib/upload";
import type { ImageMeta, PropertyImage } from "@/lib/types";
import { ConfirmDialog, inputCls } from "./shared";

const ACCEPT = ["image/jpeg", "image/png", "image/webp"];
const MAX = 10 * 1024 * 1024;

interface Props {
  propertyId: string;
  images: PropertyImage[];
}

export default function ImageManager({ propertyId, images }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const replaceRef = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);
  const [uploads, setUploads] = useState<{ name: string; progress: number }[]>([]);
  const [toRemove, setToRemove] = useState<PropertyImage | null>(null);
  const [replacing, setReplacing] = useState<PropertyImage | null>(null);
  const [altDrafts, setAltDrafts] = useState<Record<string, string>>({});
  const sorted = [...images].sort((a, b) => a.sortOrder - b.sortOrder);

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["admin-property", propertyId] });
    queryClient.invalidateQueries({ queryKey: ["admin-properties"] });
    queryClient.invalidateQueries({ queryKey: ["properties"] });
    queryClient.invalidateQueries({ queryKey: ["property"] });
  };

  const patch = useMutation({
    mutationFn: ({ id, body }: { id: string; body: Partial<Pick<PropertyImage, "alt" | "isCover" | "sortOrder">> }) => apiPatch<ImageMeta>(`/admin/images/${id}`, body),
    onSuccess: refresh,
    onError: (e) => toast.error(errorMessage(e)),
  });
  const remove = useMutation({
    mutationFn: (id: string) => apiDelete<void>(`/admin/images/${id}`),
    onSuccess: () => {
      refresh();
      toast.success("Image removed");
      setToRemove(null);
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  function validate(files: File[]): File[] {
    const ok: File[] = [];
    for (const f of files) {
      if (!ACCEPT.includes(f.type)) toast.error(`${f.name}: only JPEG, PNG or WebP images`);
      else if (f.size > MAX) toast.error(`${f.name}: larger than 10 MB`);
      else ok.push(f);
    }
    return ok;
  }

  async function uploadFiles(list: FileList | File[] | null) {
    const files = validate(Array.from(list ?? []));
    if (!files.length) return;
    // One request per file: individual progress + one bad file never blocks the rest.
    setUploads(files.map((f) => ({ name: f.name, progress: 0 })));
    let okCount = 0;
    for (let i = 0; i < files.length; i++) {
      const form = new FormData();
      form.append("files", files[i]);
      try {
        await uploadWithProgress<PropertyImage[]>(`/admin/properties/${propertyId}/images`, form, (p) =>
          setUploads((u) => u.map((x, j) => (j === i ? { ...x, progress: p } : x))),
        );
        okCount++;
      } catch (err) {
        toast.error(errorMessage(err, `${files[i].name}: upload failed`));
      }
    }
    setUploads([]);
    if (inputRef.current) inputRef.current.value = "";
    if (okCount) toast.success(`${okCount} image(s) uploaded`);
    refresh();
    queryClient.invalidateQueries({ queryKey: ["admin-storage"] });
  }

  async function replace(file: File | undefined) {
    const old = replacing;
    setReplacing(null);
    if (replaceRef.current) replaceRef.current.value = "";
    if (!file || !old || !validate([file]).length) return;
    const form = new FormData();
    form.append("files", file);
    setUploads([{ name: file.name, progress: 0 }]);
    try {
      const [created] = await uploadWithProgress<PropertyImage[]>(`/admin/properties/${propertyId}/images`, form, (p) => setUploads([{ name: file.name, progress: p }]));
      await apiPatch<ImageMeta>(`/admin/images/${created.id}`, { alt: old.alt, sortOrder: old.sortOrder, isCover: old.isCover });
      await apiDelete<void>(`/admin/images/${old.id}`);
      toast.success("Image replaced");
    } catch (err) {
      toast.error(errorMessage(err, "Replace failed"));
    } finally {
      setUploads([]);
      refresh();
    }
  }

  function move(idx: number, dir: -1 | 1) {
    const a = sorted[idx];
    const b = sorted[idx + dir];
    if (!a || !b) return;
    patch.mutate({ id: a.id, body: { sortOrder: b.sortOrder } });
    patch.mutate({ id: b.id, body: { sortOrder: a.sortOrder === b.sortOrder ? a.sortOrder + dir : a.sortOrder } });
  }

  return (
    <div data-testid="image-manager">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          uploadFiles(e.dataTransfer.files);
        }}
        className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed p-8 text-center transition-colors ${drag ? "border-maroon bg-maroon/5" : "border-line bg-cream"}`}
        data-testid="image-dropzone"
      >
        <UploadCloud className="size-8 text-maroon" aria-hidden />
        <p className="mt-2 font-medium">Drag & drop photos here</p>
        <p className="text-xs text-ink-muted">JPEG, PNG or WebP · up to 10 MB each · large photos are optimized automatically</p>
        <Button type="button" variant="outline" className="mt-4" onClick={() => inputRef.current?.click()} disabled={uploads.length > 0} data-testid="image-select-button">
          <ImagePlus className="size-4" /> Choose files
        </Button>
        <input ref={inputRef} type="file" multiple accept={ACCEPT.join(",")} className="hidden" onChange={(e) => uploadFiles(e.target.files)} data-testid="image-file-input" />
      </div>

      {uploads.length > 0 && (
        <ul className="mt-4 space-y-2" data-testid="image-upload-progress">
          {uploads.map((u, i) => (
            <li key={i} className="text-sm">
              <div className="flex justify-between"><span className="truncate">{u.name}</span><span>{u.progress}%</span></div>
              <div className="mt-1 h-1.5 overflow-hidden rounded bg-cream-deep"><div className="h-full bg-maroon transition-[width]" style={{ width: `${u.progress}%` }} /></div>
            </li>
          ))}
        </ul>
      )}

      {sorted.length > 0 ? (
        <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {sorted.map((img, i) => (
            <li key={img.id} className={`overflow-hidden rounded-lg border bg-white ${img.isCover ? "border-gold ring-2 ring-gold/40" : "border-line"}`} data-testid={`image-item-${i}`}>
              <div className="relative aspect-[4/3] bg-cream-deep">
                <img src={mediaUrl(img.relPath)} alt={img.alt || "Property photo"} className="h-full w-full object-cover" />
                {img.isCover && <span className="absolute left-2 top-2 rounded bg-gold px-2 py-0.5 text-[11px] font-bold text-[#1E0505]" data-testid={`image-cover-badge-${i}`}>COVER</span>}
                <span className="absolute bottom-2 right-2 rounded bg-ink/70 px-1.5 text-[10px] text-white">{img.width}×{img.height} · {formatBytes(img.sizeBytes)}</span>
              </div>
              <div className="space-y-2 p-3">
                <input
                  value={altDrafts[img.id] ?? img.alt}
                  onChange={(e) => setAltDrafts((d) => ({ ...d, [img.id]: e.target.value }))}
                  onBlur={() => {
                    const v = altDrafts[img.id];
                    if (v !== undefined && v !== img.alt) patch.mutate({ id: img.id, body: { alt: v } }, { onSuccess: () => toast.success("Alt text saved") });
                  }}
                  placeholder="Alt text (describe the photo)"
                  maxLength={200}
                  className={`${inputCls} h-9`}
                  aria-label="Alt text"
                  data-testid={`image-alt-input-${i}`}
                />
                <div className="flex flex-wrap gap-1">
                  <Button type="button" size="xs" variant="outline" disabled={img.isCover} onClick={() => patch.mutate({ id: img.id, body: { isCover: true } })} data-testid={`image-set-cover-${i}`}>
                    <Star className="size-3" /> Cover
                  </Button>
                  <Button type="button" size="icon-xs" variant="outline" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Move earlier" data-testid={`image-move-up-${i}`}><ArrowUp className="size-3" /></Button>
                  <Button type="button" size="icon-xs" variant="outline" disabled={i === sorted.length - 1} onClick={() => move(i, 1)} aria-label="Move later" data-testid={`image-move-down-${i}`}><ArrowDown className="size-3" /></Button>
                  <Button type="button" size="xs" variant="outline" onClick={() => { setReplacing(img); replaceRef.current?.click(); }} data-testid={`image-replace-${i}`}>
                    <RefreshCw className="size-3" /> Replace
                  </Button>
                  <Button type="button" size="xs" variant="ghost" className="text-destructive" onClick={() => setToRemove(img)} data-testid={`image-remove-${i}`}>
                    <Trash2 className="size-3" /> Remove
                  </Button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 text-sm text-ink-muted" data-testid="image-empty">No photos yet. The first photo you upload becomes the cover.</p>
      )}
      {patch.isPending && <p className="mt-2 flex items-center gap-1 text-xs text-ink-muted"><Loader2 className="size-3 animate-spin" /> Saving…</p>}
      <input ref={replaceRef} type="file" accept={ACCEPT.join(",")} className="hidden" onChange={(e) => replace(e.target.files?.[0])} data-testid="image-replace-input" />

      <ConfirmDialog
        open={!!toRemove}
        onOpenChange={(o) => !o && setToRemove(null)}
        title="Remove this image?"
        description="The image file is permanently deleted from the server."
        confirmLabel="Remove"
        onConfirm={() => toRemove && remove.mutate(toRemove.id)}
        pending={remove.isPending}
      />
    </div>
  );
}
