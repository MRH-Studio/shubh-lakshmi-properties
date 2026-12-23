import { Link } from "react-router-dom";
import { motion } from "motion/react";
import { Bath, BedDouble, ImageOff, MapPin, Maximize } from "lucide-react";
import { areaLabel, coverImage, locationLabel, mediaUrl, priceLabel, STATUS_LABEL } from "@/lib/format";
import type { Property } from "@/lib/types";

export default function PropertyCard({ p, index = 0 }: { p: Property; index?: number }) {
  const cover = coverImage(p);
  const area = areaLabel(p);
  const isPlot = p.categorySlug === "plot";
  return (
    <motion.article
      initial={{ opacity: 0, y: 14 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-40px" }}
      transition={{ duration: 0.45, delay: Math.min(index, 8) * 0.06, ease: [0.22, 1, 0.36, 1] }}
      className="h-full"
    >
      <Link
        to={`/properties/${p.propertyId}`}
        className="group flex h-full flex-col overflow-hidden rounded-xl border border-line bg-white shadow-sm transition-[transform,box-shadow] duration-300 hover:-translate-y-1 hover:shadow-xl"
        data-testid={`property-card-${p.propertyId}`}
      >
        <div className="relative aspect-[4/3] w-full overflow-hidden bg-cream-deep">
          {cover ? (
            <img
              src={mediaUrl(cover.relPath)}
              alt={cover.alt || p.title}
              loading="lazy"
              className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
            />
          ) : (
            <div className="flex h-full items-center justify-center text-ink-muted">
              <ImageOff className="size-8" aria-hidden />
            </div>
          )}
          <span className="absolute left-3 top-3 rounded-md bg-maroon px-2.5 py-1 text-xs font-semibold text-white shadow-sm">
            {p.categoryName || p.categorySlug}
          </span>
          <span
            className={`absolute right-3 top-3 rounded-md px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider ${
              p.status === "available" ? "bg-gold text-[#1E0505]" : "bg-ink/80 text-white"
            }`}
            data-testid={`property-card-status-${p.propertyId}`}
          >
            {STATUS_LABEL[p.status]}
          </span>
          {p.purpose === "rent" && (
            <span className="absolute bottom-3 left-3 rounded-md bg-white/95 px-2 py-0.5 text-[11px] font-semibold text-maroon">For Rent</span>
          )}
        </div>
        <div className="flex flex-1 flex-col p-5">
          <p className="text-xl font-bold text-maroon" data-testid={`property-card-price-${p.propertyId}`}>{priceLabel(p)}</p>
          <h3 className="mt-1.5 line-clamp-2 font-heading text-lg font-semibold leading-snug text-ink group-hover:text-maroon transition-colors">
            {p.title}
          </h3>
          {locationLabel(p) && (
            <p className="mt-2 flex items-center gap-1.5 text-sm text-ink-muted">
              <MapPin className="size-3.5 shrink-0 text-gold-dark" aria-hidden /> {locationLabel(p)}
            </p>
          )}
          <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-cream-deep pt-3 mt-4 text-xs text-ink-muted">
            {!isPlot && p.specs.bedrooms > 0 && (
              <span className="inline-flex items-center gap-1"><BedDouble className="size-3.5" aria-hidden /> {p.specs.bedrooms} Bed</span>
            )}
            {!isPlot && p.specs.bathrooms > 0 && (
              <span className="inline-flex items-center gap-1"><Bath className="size-3.5" aria-hidden /> {p.specs.bathrooms} Bath</span>
            )}
            {area && <span className="inline-flex items-center gap-1"><Maximize className="size-3.5" aria-hidden /> {area}</span>}
            <span className="ml-auto font-mono text-[11px] text-ink-muted/80">{p.propertyId}</span>
          </div>
        </div>
      </Link>
    </motion.article>
  );
}

export function PropertyCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-xl border border-line bg-white" aria-hidden>
      <div className="aspect-[4/3] animate-pulse bg-cream-deep" />
      <div className="space-y-3 p-5">
        <div className="h-5 w-1/3 animate-pulse rounded bg-cream-deep" />
        <div className="h-4 w-3/4 animate-pulse rounded bg-cream-deep" />
        <div className="h-3 w-1/2 animate-pulse rounded bg-cream-deep" />
      </div>
    </div>
  );
}
