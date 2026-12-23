import { Link } from "react-router-dom";
import { useState } from "react";
import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import { Eye, EyeOff, ImageOff, Pencil, Plus, Search, Star, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { apiDelete, apiGet, apiPatch } from "@/lib/api";
import { coverImage, errorMessage, locationLabel, mediaUrl, priceLabel, STATUS_LABEL } from "@/lib/format";
import { queryClient } from "@/lib/queryClient";
import type { Category, Property, PropertyFlags, PropertyList, PropertyStatus } from "@/lib/types";
import { ConfirmDialog, inputCls, PageHeader } from "@/components/admin/shared";

export default function AdminProperties() {
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  const [status, setStatus] = useState("");
  const [pub, setPub] = useState("");
  const [page, setPage] = useState(1);
  const [toDelete, setToDelete] = useState<Property | null>(null);

  const params = new URLSearchParams({ page: String(page), limit: "20" });
  if (q.trim()) params.set("q", q.trim());
  if (cat) params.set("categorySlug", cat);
  if (status) params.set("status", status);
  if (pub) params.set("published", pub);

  const list = useQuery({
    queryKey: ["admin-properties", params.toString()],
    queryFn: () => apiGet<PropertyList>(`/admin/properties?${params}`),
    placeholderData: keepPreviousData,
  });
  const cats = useQuery({ queryKey: ["admin-categories"], queryFn: () => apiGet<Category[]>("/admin/categories") });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["admin-properties"] });
    queryClient.invalidateQueries({ queryKey: ["properties"] });
  };
  const flags = useMutation({
    mutationFn: ({ pid, body }: { pid: string; body: PropertyFlags }) => apiPatch<Property>(`/admin/properties/${pid}/flags`, body),
    onSuccess: (p) => {
      invalidate();
      toast.success(`${p.propertyId} updated`);
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const del = useMutation({
    mutationFn: (pid: string) => apiDelete<void>(`/admin/properties/${pid}`),
    onSuccess: () => {
      invalidate();
      queryClient.invalidateQueries({ queryKey: ["admin-storage"] });
      toast.success("Property deleted");
      setToDelete(null);
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const items = list.data?.items ?? [];
  const filterChange = <T,>(fn: (v: T) => void) => (v: T) => {
    fn(v);
    setPage(1);
  };

  return (
    <>
      <PageHeader
        title="Properties"
        description={list.data ? `${list.data.total} listing(s)` : undefined}
        actions={
          <Link to="/admin/properties/new" className={buttonVariants({ className: "bg-maroon hover:bg-maroon-dark" })} data-testid="admin-add-property-button">
            <Plus className="size-4" /> Add Property
          </Link>
        }
      />
      <div className="mb-4 grid gap-3 rounded-xl border border-line bg-white p-4 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr]">
        <label className="relative">
          <span className="sr-only">Search</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-muted" />
          <input value={q} onChange={(e) => filterChange(setQ)(e.target.value)} placeholder="Search title, ID, city…" className={`${inputCls} pl-9`} data-testid="admin-properties-search-input" />
        </label>
        <select value={cat} onChange={(e) => filterChange(setCat)(e.target.value)} className={inputCls} aria-label="Category" data-testid="admin-properties-category-filter">
          <option value="">All categories</option>
          {(cats.data ?? []).map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
        </select>
        <select value={status} onChange={(e) => filterChange(setStatus)(e.target.value)} className={inputCls} aria-label="Status" data-testid="admin-properties-status-filter">
          <option value="">All statuses</option>
          {Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <select value={pub} onChange={(e) => filterChange(setPub)(e.target.value)} className={inputCls} aria-label="Visibility" data-testid="admin-properties-published-filter">
          <option value="">Published & drafts</option>
          <option value="true">Published only</option>
          <option value="false">Unpublished only</option>
        </select>
      </div>

      {list.isError && <p className="rounded-lg border border-destructive/30 bg-white p-4 text-sm text-destructive">{errorMessage(list.error)}</p>}

      {/* Desktop table */}
      <div className="hidden overflow-hidden rounded-xl border border-line bg-white md:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-16">Photo</TableHead>
              <TableHead>Property</TableHead>
              <TableHead>Price</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-center">Featured</TableHead>
              <TableHead className="text-center">Published</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((p) => {
              const cover = coverImage(p);
              return (
                <TableRow key={p.id} data-testid={`admin-property-row-${p.propertyId}`}>
                  <TableCell>
                    {cover ? <img src={mediaUrl(cover.relPath)} alt="" className="size-12 rounded object-cover" /> : <div className="flex size-12 items-center justify-center rounded bg-cream-deep"><ImageOff className="size-4 text-ink-muted" /></div>}
                  </TableCell>
                  <TableCell className="max-w-xs whitespace-normal">
                    <p className="font-semibold text-ink">{p.title}</p>
                    <p className="text-xs text-ink-muted">{p.propertyId} · {p.categoryName} · {locationLabel(p) || "No location"}</p>
                  </TableCell>
                  <TableCell className="whitespace-nowrap">{priceLabel(p)}</TableCell>
                  <TableCell>
                    <select
                      value={p.status}
                      onChange={(e) => flags.mutate({ pid: p.propertyId, body: { status: e.target.value as PropertyStatus } })}
                      className="h-8 rounded border border-input bg-white px-2 text-xs"
                      aria-label="Availability"
                      data-testid={`admin-property-status-select-${p.propertyId}`}
                    >
                      {Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                    </select>
                  </TableCell>
                  <TableCell className="text-center">
                    <button type="button" onClick={() => flags.mutate({ pid: p.propertyId, body: { featured: !p.featured } })} aria-label={p.featured ? "Unmark featured" : "Mark featured"} className="inline-flex size-8 items-center justify-center rounded hover:bg-cream-deep" data-testid={`admin-property-featured-toggle-${p.propertyId}`}>
                      <Star className={`size-4 ${p.featured ? "fill-gold text-gold" : "text-ink-muted"}`} />
                    </button>
                  </TableCell>
                  <TableCell className="text-center">
                    <button type="button" onClick={() => flags.mutate({ pid: p.propertyId, body: { published: !p.published } })} aria-label={p.published ? "Unpublish" : "Publish"} className="inline-flex size-8 items-center justify-center rounded hover:bg-cream-deep" data-testid={`admin-property-published-toggle-${p.propertyId}`}>
                      {p.published ? <Eye className="size-4 text-wa-dark" /> : <EyeOff className="size-4 text-ink-muted" />}
                    </button>
                  </TableCell>
                  <TableCell className="text-right whitespace-nowrap">
                    <Link to={`/admin/properties/${p.propertyId}`} className={buttonVariants({ variant: "outline", size: "sm" })} data-testid={`admin-property-edit-button-${p.propertyId}`}>
                      <Pencil className="size-3.5" /> Edit
                    </Link>
                    <Button variant="ghost" size="sm" className="ml-1 text-destructive" onClick={() => setToDelete(p)} data-testid={`admin-property-delete-button-${p.propertyId}`}>
                      <Trash2 className="size-3.5" /> Delete
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      {/* Mobile list */}
      <ul className="space-y-3 md:hidden">
        {items.map((p) => {
          const cover = coverImage(p);
          return (
            <li key={p.id} className="rounded-xl border border-line bg-white p-4" data-testid={`admin-property-card-${p.propertyId}`}>
              <div className="flex gap-3">
                {cover ? <img src={mediaUrl(cover.relPath)} alt="" className="size-16 shrink-0 rounded object-cover" /> : <div className="size-16 shrink-0 rounded bg-cream-deep" />}
                <div className="min-w-0">
                  <p className="font-semibold leading-snug">{p.title}</p>
                  <p className="text-xs text-ink-muted">{p.propertyId} · {priceLabel(p)}</p>
                  <p className="mt-1 text-xs">
                    {STATUS_LABEL[p.status]} · {p.published ? "Published" : "Unpublished"}{p.featured ? " · Featured" : ""}
                  </p>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <Link to={`/admin/properties/${p.propertyId}`} className={buttonVariants({ variant: "outline", size: "sm" })} data-testid={`admin-property-mobile-edit-${p.propertyId}`}>Edit</Link>
                <Button variant="outline" size="sm" onClick={() => flags.mutate({ pid: p.propertyId, body: { published: !p.published } })} data-testid={`admin-property-mobile-publish-${p.propertyId}`}>{p.published ? "Unpublish" : "Publish"}</Button>
                <Button variant="outline" size="sm" onClick={() => flags.mutate({ pid: p.propertyId, body: { featured: !p.featured } })} data-testid={`admin-property-mobile-feature-${p.propertyId}`}>{p.featured ? "Unfeature" : "Feature"}</Button>
                <Button variant="ghost" size="sm" className="text-destructive" onClick={() => setToDelete(p)} data-testid={`admin-property-mobile-delete-${p.propertyId}`}>Delete</Button>
              </div>
            </li>
          );
        })}
      </ul>

      {!list.isPending && items.length === 0 && (
        <p className="rounded-xl border border-dashed border-line bg-white p-8 text-center text-ink-muted" data-testid="admin-properties-empty">No properties match. Add one to get started.</p>
      )}

      {list.data && list.data.pages > 1 && (
        <div className="mt-4 flex items-center justify-end gap-2 text-sm">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)} data-testid="admin-properties-prev">Previous</Button>
          <span>Page {page} of {list.data.pages}</span>
          <Button variant="outline" size="sm" disabled={page >= list.data.pages} onClick={() => setPage(page + 1)} data-testid="admin-properties-next">Next</Button>
        </div>
      )}

      <ConfirmDialog
        open={!!toDelete}
        onOpenChange={(o) => !o && setToDelete(null)}
        title="Delete this property?"
        description={<>This permanently deletes <strong>{toDelete?.title}</strong> ({toDelete?.propertyId}) and its {toDelete?.images.length ?? 0} image file(s). This cannot be undone.</>}
        onConfirm={() => toDelete && del.mutate(toDelete.propertyId)}
        pending={del.isPending}
      />
    </>
  );
}
