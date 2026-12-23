import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { apiDelete, apiGet, apiPost, apiPut } from "@/lib/api";
import { errorMessage, mediaUrl } from "@/lib/format";
import { queryClient } from "@/lib/queryClient";
import type { Category, CategoryIn } from "@/lib/types";
import { CATEGORY_ICONS, categoryIcon } from "@/components/site/ui-helpers";
import { ConfirmDialog, Field, ImageSlot, inputCls, PageHeader } from "@/components/admin/shared";

const EMPTY: CategoryIn = { name: "", slug: "", kind: "building", icon: "Home", description: "", imageUrl: "", displayOrder: 10, active: true };

export default function AdminCategories() {
  const list = useQuery({ queryKey: ["admin-categories"], queryFn: () => apiGet<Category[]>("/admin/categories") });
  const [editing, setEditing] = useState<{ id: string | null; data: CategoryIn } | null>(null);
  const [toDelete, setToDelete] = useState<Category | null>(null);
  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["admin-categories"] });
    queryClient.invalidateQueries({ queryKey: ["categories"] });
  };
  const save = useMutation({
    mutationFn: ({ id, data }: { id: string | null; data: CategoryIn }) => (id ? apiPut<Category>(`/admin/categories/${id}`, data) : apiPost<Category>("/admin/categories", data)),
    onSuccess: () => {
      invalidate();
      setEditing(null);
      toast.success("Category saved");
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const del = useMutation({
    mutationFn: (id: string) => apiDelete<void>(`/admin/categories/${id}`),
    onSuccess: () => {
      invalidate();
      setToDelete(null);
      toast.success("Category deleted");
    },
    onError: (e) => {
      toast.error(errorMessage(e));
      setToDelete(null);
    },
  });
  const set = <K extends keyof CategoryIn>(k: K, v: CategoryIn[K]) => setEditing((e) => (e ? { ...e, data: { ...e.data, [k]: v } } : e));

  return (
    <>
      <PageHeader
        title="Property Categories"
        description="Categories appear on the homepage, in navigation filters and on the property form."
        actions={<Button className="bg-maroon hover:bg-maroon-dark" onClick={() => setEditing({ id: null, data: EMPTY })} data-testid="admin-add-category-button"><Plus className="size-4" /> Add Category</Button>}
      />
      <ul className="grid gap-3 sm:grid-cols-2">
        {(list.data ?? []).map((c) => {
          const Icon = categoryIcon(c.icon);
          return (
            <li key={c.id} className="flex gap-4 rounded-xl border border-line bg-white p-4" data-testid={`admin-category-${c.slug}`}>
              {c.imageUrl ? <img src={mediaUrl(c.imageUrl)} alt="" className="size-16 rounded object-cover" /> : <span className="flex size-16 items-center justify-center rounded bg-cream-deep text-maroon"><Icon className="size-6" /></span>}
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{c.name} {!c.active && <span className="text-xs font-normal text-ink-muted">(hidden)</span>}</p>
                <p className="text-xs text-ink-muted">/{c.slug} · {c.kind} · order {c.displayOrder}</p>
                {c.description && <p className="mt-1 line-clamp-2 text-sm text-ink-muted">{c.description}</p>}
                <div className="mt-2 flex gap-2">
                  <Button size="sm" variant="outline" onClick={() => setEditing({ id: c.id, data: { ...c } })} data-testid={`admin-category-edit-${c.slug}`}><Pencil className="size-3.5" /> Edit</Button>
                  <Button size="sm" variant="ghost" className="text-destructive" onClick={() => setToDelete(c)} data-testid={`admin-category-delete-${c.slug}`}><Trash2 className="size-3.5" /> Delete</Button>
                </div>
              </div>
            </li>
          );
        })}
      </ul>

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg" data-testid="category-dialog">
          <DialogHeader><DialogTitle>{editing?.id ? "Edit category" : "Add category"}</DialogTitle></DialogHeader>
          {editing && (
            <form id="category-form" className="grid gap-4" onSubmit={(e) => { e.preventDefault(); save.mutate(editing); }}>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Name" htmlFor="cat-name" required><input id="cat-name" value={editing.data.name} onChange={(e) => set("name", e.target.value)} className={inputCls} data-testid="category-name-input" /></Field>
                <Field label="URL slug" htmlFor="cat-slug" required hint="Lowercase, e.g. farmhouse"><input id="cat-slug" value={editing.data.slug} onChange={(e) => set("slug", e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))} className={inputCls} data-testid="category-slug-input" /></Field>
                <Field label="Form type" htmlFor="cat-kind" hint="Controls which fields the property form shows">
                  <select id="cat-kind" value={editing.data.kind} onChange={(e) => set("kind", e.target.value as CategoryIn["kind"])} className={inputCls} data-testid="category-kind-select">
                    <option value="building">Building (bedrooms etc.)</option><option value="plot">Plot / land</option><option value="commercial">Commercial</option>
                  </select>
                </Field>
                <Field label="Icon" htmlFor="cat-icon">
                  <select id="cat-icon" value={editing.data.icon} onChange={(e) => set("icon", e.target.value)} className={inputCls} data-testid="category-icon-select">
                    {Object.keys(CATEGORY_ICONS).map((k) => <option key={k} value={k}>{k}</option>)}
                  </select>
                </Field>
                <Field label="Display order" htmlFor="cat-order"><input id="cat-order" type="number" value={editing.data.displayOrder} onChange={(e) => set("displayOrder", Number(e.target.value) || 0)} className={inputCls} data-testid="category-order-input" /></Field>
                <label className="flex items-center gap-2 self-end pb-2.5 text-sm"><Checkbox checked={editing.data.active} onCheckedChange={(v) => set("active", !!v)} data-testid="category-active-checkbox" /> Visible on website</label>
              </div>
              <Field label="Description" htmlFor="cat-desc"><textarea id="cat-desc" rows={2} value={editing.data.description} onChange={(e) => set("description", e.target.value)} className={`${inputCls} h-auto py-2`} maxLength={300} data-testid="category-description-input" /></Field>
              <div>
                <p className="mb-1.5 text-sm font-medium">Category image</p>
                <ImageSlot value={editing.data.imageUrl} onChange={(v) => set("imageUrl", v)} category="content" label="Category image" testId="category-image" />
              </div>
            </form>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)} data-testid="category-cancel-button">Cancel</Button>
            <Button type="submit" form="category-form" disabled={save.isPending} className="bg-maroon hover:bg-maroon-dark" data-testid="category-save-button">Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog open={!!toDelete} onOpenChange={(o) => !o && setToDelete(null)} title="Delete this category?" description={`“${toDelete?.name ?? ""}” will be removed. Categories still used by properties cannot be deleted.`} onConfirm={() => toDelete && del.mutate(toDelete.id)} pending={del.isPending} />
    </>
  );
}
