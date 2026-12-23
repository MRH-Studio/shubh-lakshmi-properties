import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, MapPin, MessageCircle, Search } from "lucide-react";
import { apiGet } from "@/lib/api";
import { mediaUrl, safeExternal } from "@/lib/format";
import { useCategories, usePageMeta, useSettings } from "@/lib/site";
import type { PropertyList } from "@/lib/types";
import PropertyCard, { PropertyCardSkeleton } from "@/components/site/PropertyCard";
import { categoryIcon, fieldClass } from "@/components/site/ui-helpers";

const DEFAULT_HERO = "https://images.unsplash.com/photo-1643602475901-9f67ab7d8196?w=1800&q=80";

function SmartLink({ to, className, children, testId }: { to: string; className: string; children: React.ReactNode; testId: string }) {
  if (/^https?:\/\//.test(to)) {
    return <a href={to} target="_blank" rel="noopener noreferrer" className={className} data-testid={testId}>{children}</a>;
  }
  return <Link to={to || "/"} className={className} data-testid={testId}>{children}</Link>;
}

export default function Home() {
  const s = useSettings();
  const categories = useCategories();
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [type, setType] = useState("");
  usePageMeta(s);

  const featured = useQuery({
    queryKey: ["properties", "featured"],
    queryFn: () => apiGet<PropertyList>("/properties?featured=true&limit=6"),
  });
  const latest = useQuery({
    queryKey: ["properties", "latest"],
    queryFn: () => apiGet<PropertyList>("/properties?limit=6"),
    enabled: featured.isSuccess && featured.data.items.length === 0,
  });
  const showcase = featured.data?.items.length ? featured.data.items : latest.data?.items ?? [];
  const loading = featured.isPending || (latest.isFetching && !showcase.length);

  const heroImg = s.hero.images[0] ? mediaUrl(s.hero.images[0]) : DEFAULT_HERO;
  const group = safeExternal(s.contact.whatsappGroupUrl);

  function search(e: React.FormEvent) {
    e.preventDefault();
    const params = new URLSearchParams();
    if (q.trim()) params.set("q", q.trim());
    if (type) params.set("type", type);
    navigate(`/properties${params.toString() ? `?${params}` : ""}`);
  }

  return (
    <>
      {/* HERO */}
      <section className="relative isolate overflow-hidden" data-testid="home-hero">
        <img src={heroImg} alt="" className="absolute inset-0 -z-20 h-full w-full object-cover animate-hero-zoom" />
        <div className="absolute inset-0 -z-10 bg-[linear-gradient(135deg,rgba(90,0,0,0.86)_0%,rgba(139,0,0,0.66)_55%,rgba(30,5,5,0.78)_100%)]" />
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-16 pb-14 sm:pt-24 sm:pb-20 lg:pt-28">
          <div className="max-w-3xl animate-rise-in">
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-gold-light">{s.branding.businessName}</p>
            <h1 className="mt-4 font-heading text-4xl font-bold leading-[1.08] text-white sm:text-5xl lg:text-6xl" data-testid="hero-title">
              {s.hero.title}
            </h1>
            <p className="mt-5 max-w-2xl text-base leading-relaxed text-white/90 sm:text-lg" data-testid="hero-subtitle">{s.hero.subtitle}</p>
          </div>

          <form
            onSubmit={search}
            className="mt-10 grid max-w-4xl gap-3 rounded-2xl border border-white/40 bg-white/95 p-4 shadow-2xl backdrop-blur-md sm:grid-cols-[1.4fr_1fr_auto] sm:p-5 animate-rise-in [animation-delay:120ms]"
            data-testid="hero-search-form"
          >
            <label className="relative">
              <span className="sr-only">Search by location or keyword</span>
              <MapPin className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-muted" aria-hidden />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search by location, locality or keyword…"
                className={`${fieldClass} h-12 pl-9`}
                data-testid="hero-search-location-input"
              />
            </label>
            <label>
              <span className="sr-only">Property type</span>
              <select value={type} onChange={(e) => setType(e.target.value)} className={`${fieldClass} h-12`} data-testid="hero-search-type-select">
                <option value="">All Types</option>
                {categories.map((c) => (
                  <option key={c.slug} value={c.slug}>{c.name}</option>
                ))}
              </select>
            </label>
            <button
              type="submit"
              className="inline-flex h-12 items-center justify-center gap-2 rounded-md bg-maroon px-8 font-semibold text-white shadow-md transition-[background-color,transform] hover:bg-maroon-dark active:scale-[0.98]"
              data-testid="hero-search-submit-button"
            >
              <Search className="size-4" aria-hidden /> Search
            </button>
          </form>

          {group && (
            <div className="mt-5 flex max-w-2xl flex-col items-start gap-4 rounded-xl border-2 border-wa/40 bg-white/95 p-4 shadow-lg backdrop-blur-md sm:flex-row sm:items-center animate-rise-in [animation-delay:220ms]" data-testid="whatsapp-group-card">
              <span className="inline-flex size-12 shrink-0 items-center justify-center rounded-full bg-[#DCFCE7] text-wa-dark">
                <MessageCircle className="size-6" aria-hidden />
              </span>
              <div className="flex-1">
                <p className="text-xs text-ink-muted">{s.home.whatsappSubtitle}</p>
                <p className="font-semibold text-ink">{s.home.whatsappTitle}</p>
              </div>
              <a
                href={group}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-11 items-center gap-2 rounded-lg bg-wa px-6 font-bold text-white shadow-sm transition-[background-color,transform] hover:bg-wa-dark active:scale-[0.98] animate-wa-pulse"
                data-testid="whatsapp-group-join-button"
              >
                {s.home.whatsappButtonText}
              </a>
            </div>
          )}
        </div>
      </section>

      {/* CATEGORIES */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16 sm:py-24" data-testid="home-categories">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-gold-dark">Explore</p>
          <h2 className="mt-2 font-heading text-3xl font-bold text-maroon sm:text-4xl">{s.home.categoriesTitle}</h2>
          {s.home.categoriesSubtitle && <p className="mt-3 text-ink-muted">{s.home.categoriesSubtitle}</p>}
        </div>
        <div className="mt-10 grid grid-cols-2 gap-4 sm:gap-6 lg:grid-cols-4">
          {categories.map((c) => {
            const Icon = categoryIcon(c.icon);
            return (
              <Link
                key={c.slug}
                to={`/properties?type=${c.slug}`}
                className="group relative overflow-hidden rounded-xl border border-line bg-cream-deep p-6 transition-[background-color,border-color,box-shadow,transform] duration-300 hover:-translate-y-0.5 hover:border-gold hover:bg-white hover:shadow-lg sm:p-8"
                data-testid={`category-card-${c.slug}`}
              >
                {c.imageUrl && (
                  <img src={mediaUrl(c.imageUrl)} alt="" className="absolute inset-0 h-full w-full object-cover opacity-15 transition-opacity duration-300 group-hover:opacity-25" />
                )}
                <span className="relative inline-flex size-14 items-center justify-center rounded-full bg-white text-maroon shadow-sm transition-colors group-hover:bg-maroon group-hover:text-gold">
                  <Icon className="size-6" aria-hidden />
                </span>
                <h3 className="relative mt-5 font-heading text-xl font-bold text-ink">{c.name}</h3>
                {c.description && <p className="relative mt-1.5 text-sm text-ink-muted line-clamp-2">{c.description}</p>}
                <span className="relative mt-4 inline-flex items-center gap-1 text-sm font-semibold text-maroon">
                  View <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-1" aria-hidden />
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      {/* FEATURED */}
      <section className="bg-white py-16 sm:py-24 border-y border-line" data-testid="home-featured">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-gold-dark">Hand-picked</p>
              <h2 className="mt-2 font-heading text-3xl font-bold text-maroon sm:text-4xl">{s.home.featuredTitle}</h2>
              {s.home.featuredSubtitle && <p className="mt-3 text-ink-muted">{s.home.featuredSubtitle}</p>}
            </div>
            <Link to="/properties" className="inline-flex items-center gap-1.5 font-semibold text-maroon hover:gap-2.5 transition-[gap]" data-testid="featured-view-all-link">
              View All <ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>
          <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {loading && Array.from({ length: 3 }).map((_, i) => <PropertyCardSkeleton key={i} />)}
            {!loading && showcase.map((p, i) => <PropertyCard key={p.id} p={p} index={i} />)}
          </div>
          {!loading && showcase.length === 0 && (
            <p className="mt-6 rounded-lg border border-dashed border-line p-8 text-center text-ink-muted" data-testid="featured-empty">
              New listings are coming soon. Contact us to hear about the latest properties first.
            </p>
          )}
        </div>
      </section>

      {/* CTA */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16 sm:py-24">
        <div className="relative overflow-hidden rounded-2xl bg-maroon px-6 py-12 text-white sm:px-12 sm:py-16">
          <div className="absolute -right-16 -top-16 size-64 rounded-full border-[24px] border-gold/20" aria-hidden />
          <div className="relative max-w-2xl">
            <h2 className="font-heading text-3xl font-bold sm:text-4xl" data-testid="home-cta-title">{s.home.ctaTitle}</h2>
            <p className="mt-4 text-white/85">{s.home.ctaDescription}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <SmartLink to={s.home.ctaPrimaryLink} className="inline-flex h-12 items-center rounded-md bg-white px-6 font-semibold text-maroon transition-[background-color,transform] hover:bg-gold-light active:scale-[0.98]" testId="home-cta-primary">
                {s.home.ctaPrimaryText}
              </SmartLink>
              <SmartLink to={s.home.ctaSecondaryLink} className="inline-flex h-12 items-center rounded-md border border-white/60 px-6 font-semibold text-white transition-colors hover:bg-white/10" testId="home-cta-secondary">
                {s.home.ctaSecondaryText}
              </SmartLink>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
