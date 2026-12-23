import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Filter, RotateCcw, Search } from "lucide-react";
import { apiGet } from "@/lib/api";
import { useCategories, usePageMeta, useSettings } from "@/lib/site";
import type { PropertyList } from "@/lib/types";
import PropertyCard, { PropertyCardSkeleton } from "@/components/site/PropertyCard";
import { fieldClass } from "@/components/site/ui-helpers";

const FILTER_KEYS = ["q", "type", "status", "purpose", "city", "minPrice", "maxPrice", "bedrooms", "sort"] as const;
type FilterKey = (typeof FILTER_KEYS)[number];
type Filters = Record<FilterKey, string>;

function readFilters(sp: URLSearchParams): Filters {
  const f = {} as Filters;
  for (const k of FILTER_KEYS) f[k] = sp.get(k) ?? "";
  return f;
}

export default function Properties() {
  const s = useSettings();
  const categories = useCategories();
  const [sp, setSp] = useSearchParams();
  const applied = readFilters(sp);
  const page = Math.max(1, Number(sp.get("page") || 1));
  const [draft, setDraft] = useState<Filters>(applied);
  const spKey = sp.toString();

  useEffect(() => setDraft(readFilters(new URLSearchParams(spKey))), [spKey]);

  const activeCat = categories.find((c) => c.slug === applied.type);
  const heading = activeCat ? activeCat.name : "All Properties";
  usePageMeta(s, heading, activeCat?.description || undefined);

  const { data: cities } = useQuery({ queryKey: ["cities"], queryFn: () => apiGet<string[]>("/meta/cities") });

  const params = new URLSearchParams();
  for (const k of FILTER_KEYS) if (applied[k]) params.set(k, applied[k]);
  params.set("page", String(page));
  params.set("limit", "12");
  const { data, isPending, isError, isFetching } = useQuery({
    queryKey: ["properties", "list", params.toString()],
    queryFn: () => apiGet<PropertyList>(`/properties?${params}`),
    placeholderData: keepPreviousData,
  });

  function apply(e?: React.FormEvent) {
    e?.preventDefault();
    const next = new URLSearchParams();
    for (const k of FILTER_KEYS) if (draft[k].trim()) next.set(k, draft[k].trim());
    setSp(next);
  }
  function reset() {
    setSp(new URLSearchParams());
  }
  function goPage(n: number) {
    const next = new URLSearchParams(sp);
    next.set("page", String(n));
    setSp(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  const set = (k: FilterKey) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setDraft((d) => ({ ...d, [k]: e.target.value }));
  const isPlot = activeCat?.kind === "plot" || draft.type === "plot";

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-gold-dark">Listings</p>
      <h1 className="mt-2 font-heading text-4xl font-bold text-maroon sm:text-5xl" data-testid="properties-heading">{heading}</h1>
      {activeCat?.description && <p className="mt-3 max-w-2xl text-ink-muted">{activeCat.description}</p>}

      {/* Category quick tabs */}
      <div className="mt-6 -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0" role="tablist">
        {[{ slug: "", name: "All" }, ...categories].map((c) => {
          const active = applied.type === c.slug;
          return (
            <button
              key={c.slug || "all"}
              type="button"
              onClick={() => {
                const next = new URLSearchParams(sp);
                if (c.slug) next.set("type", c.slug);
                else next.delete("type");
                next.delete("page");
                setSp(next);
              }}
              className={`shrink-0 rounded-full border px-4 py-2 text-sm font-semibold transition-colors ${
                active ? "border-maroon bg-maroon text-white" : "border-line bg-white text-ink hover:border-maroon hover:text-maroon"
              }`}
              data-testid={`category-tab-${c.slug || "all"}`}
            >
              {c.name}
            </button>
          );
        })}
      </div>

      <form onSubmit={apply} className="mt-6 rounded-xl border border-line bg-white p-5 shadow-sm sm:p-6" data-testid="properties-filter-form">
        <div className="flex items-center gap-2">
          <Filter className="size-4 text-maroon" aria-hidden />
          <h2 className="font-heading text-lg font-semibold">Filters</h2>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="relative sm:col-span-2">
            <span className="sr-only">Keyword</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-muted" aria-hidden />
            <input value={draft.q} onChange={set("q")} placeholder="Keyword, locality or property ID" className={`${fieldClass} pl-9`} data-testid="filter-keyword-input" />
          </label>
          <select value={draft.type} onChange={set("type")} className={fieldClass} aria-label="Type" data-testid="filter-category-select">
            <option value="">All Types</option>
            {categories.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
          </select>
          <select value={draft.status} onChange={set("status")} className={fieldClass} aria-label="Status" data-testid="filter-status-select">
            <option value="">All Status</option>
            <option value="available">Available</option>
            <option value="sold">Sold</option>
            <option value="rented">Rented</option>
            <option value="reserved">Reserved</option>
          </select>
          <select value={draft.purpose} onChange={set("purpose")} className={fieldClass} aria-label="Purpose" data-testid="filter-purpose-select">
            <option value="">Buy or Rent</option>
            <option value="sale">For Sale</option>
            <option value="rent">For Rent</option>
          </select>
          <select value={draft.city} onChange={set("city")} className={fieldClass} aria-label="City" data-testid="filter-city-select">
            <option value="">All Cities</option>
            {(cities ?? []).map((c) => <option key={c} value={c.toLowerCase()}>{c}</option>)}
          </select>
          <input type="number" min={0} inputMode="numeric" value={draft.minPrice} onChange={set("minPrice")} placeholder="Min Price (₹)" className={fieldClass} data-testid="filter-price-min-input" />
          <input type="number" min={0} inputMode="numeric" value={draft.maxPrice} onChange={set("maxPrice")} placeholder="Max Price (₹)" className={fieldClass} data-testid="filter-price-max-input" />
          {!isPlot && (
            <select value={draft.bedrooms} onChange={set("bedrooms")} className={fieldClass} aria-label="Bedrooms" data-testid="filter-bedrooms-select">
              <option value="">Any Bedrooms</option>
              {[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n}+ BHK</option>)}
            </select>
          )}
          <select value={draft.sort} onChange={set("sort")} className={fieldClass} aria-label="Sort" data-testid="filter-sort-select">
            <option value="">Newest first</option>
            <option value="price_asc">Price: low to high</option>
            <option value="price_desc">Price: high to low</option>
            <option value="oldest">Oldest first</option>
          </select>
        </div>
        <div className="mt-4 flex flex-wrap gap-3">
          <button type="submit" className="inline-flex h-11 items-center gap-2 rounded-md bg-maroon px-6 font-semibold text-white transition-[background-color,transform] hover:bg-maroon-dark active:scale-[0.98]" data-testid="filter-apply-button">
            Apply Filters
          </button>
          <button type="button" onClick={reset} className="inline-flex h-11 items-center gap-2 rounded-md border border-line px-5 font-semibold text-ink hover:border-maroon hover:text-maroon transition-colors" data-testid="filter-reset-button">
            <RotateCcw className="size-4" aria-hidden /> Reset
          </button>
        </div>
      </form>

      <div className="mt-8 flex items-center justify-between text-sm text-ink-muted">
        <span data-testid="properties-result-count">
          {isError ? "Listings are temporarily unavailable" : data ? `${data.total} propert${data.total === 1 ? "y" : "ies"} found` : "Loading properties…"}
        </span>
        {isFetching && !isPending && <span className="text-xs">Updating…</span>}
      </div>

      <div className={`mt-4 grid gap-6 sm:grid-cols-2 lg:grid-cols-3 transition-opacity ${isFetching && !isPending ? "opacity-60" : ""}`} data-testid="properties-grid">
        {isPending && Array.from({ length: 6 }).map((_, i) => <PropertyCardSkeleton key={i} />)}
        {!isError && data?.items.map((p, i) => <PropertyCard key={p.id} p={p} index={i} />)}
      </div>

      {!isPending && !isError && data && data.items.length === 0 && (
        <div className="mt-4 rounded-xl border border-dashed border-line bg-white p-10 text-center" data-testid="properties-empty">
          <p className="font-heading text-xl text-ink">No properties match these filters</p>
          <p className="mt-2 text-ink-muted">Try widening your search, or contact us — we often have listings that are not yet online.</p>
        </div>
      )}

      {!isError && data && data.pages > 1 && (
        <nav className="mt-10 flex items-center justify-center gap-3" aria-label="Pagination">
          <button type="button" disabled={page <= 1} onClick={() => goPage(page - 1)} className="inline-flex size-10 items-center justify-center rounded-md border border-line bg-white disabled:opacity-40" data-testid="pagination-prev" aria-label="Previous page">
            <ChevronLeft className="size-4" />
          </button>
          <span className="text-sm" data-testid="pagination-status">Page {page} of {data.pages}</span>
          <button type="button" disabled={page >= data.pages} onClick={() => goPage(page + 1)} className="inline-flex size-10 items-center justify-center rounded-md border border-line bg-white disabled:opacity-40" data-testid="pagination-next" aria-label="Next page">
            <ChevronRight className="size-4" />
          </button>
        </nav>
      )}
    </div>
  );
}
