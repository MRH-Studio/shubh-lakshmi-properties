import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Check, ChevronLeft, ChevronRight, ExternalLink, ImageOff, MapPin, MessageCircle, Phone } from "lucide-react";
import { apiGet, ApiError } from "@/lib/api";
import { AREA_UNIT, formatINR, locationLabel, mediaUrl, priceLabel, safeExternal, STATUS_LABEL, telHref, waHref } from "@/lib/format";
import { useCategories, usePageMeta, useSettings } from "@/lib/site";
import type { Property } from "@/lib/types";
import EnquiryForm from "@/components/site/EnquiryForm";

const FURNISHING: Record<string, string> = { unfurnished: "Unfurnished", semi: "Semi-furnished", full: "Fully furnished" };
const CONSTRUCTION: Record<string, string> = { new: "New / Ready to move", under_construction: "Under construction", resale: "Resale" };
const OWNERSHIP: Record<string, string> = { freehold: "Freehold", leasehold: "Leasehold", power_of_attorney: "Power of attorney" };

function titleCase(s: string) {
  return s.replace(/(^|-)([a-z])/g, (_m, a: string, b: string) => `${a ? "-" : ""}${b.toUpperCase()}`);
}

function specRows(p: Property, isPlot: boolean): [string, string][] {
  const s = p.specs;
  const unit = AREA_UNIT[s.areaUnit] ?? "";
  const rows: [string, string | number | false][] = [
    ["Property ID", p.propertyId],
    ["Type", p.categoryName],
    ["Purpose", p.purpose === "rent" ? "For Rent" : "For Sale"],
    ["Total area", s.totalArea ? `${s.totalArea.toLocaleString("en-IN")} ${unit}` : false],
    ["Built-up area", !isPlot && s.builtUpArea ? `${s.builtUpArea.toLocaleString("en-IN")} ${unit}` : false],
    ["Carpet area", !isPlot && s.carpetArea ? `${s.carpetArea.toLocaleString("en-IN")} ${unit}` : false],
    ["Bedrooms", !isPlot && s.bedrooms],
    ["Bathrooms", !isPlot && s.bathrooms],
    ["Balconies", !isPlot && s.balconies],
    ["Floor", !isPlot && s.totalFloors ? `${s.floorNumber === 0 ? "Ground" : s.floorNumber} of ${s.totalFloors}` : false],
    ["Furnishing", !isPlot && FURNISHING[s.furnishing]],
    ["Parking", !isPlot && s.parking ? (s.parking === "none" ? "No parking" : `${s.parking} vehicle(s)`) : false],
    ["Facing", s.facing ? titleCase(s.facing) : false],
    ["Construction", !isPlot && CONSTRUCTION[s.constructionStatus]],
    ["Property age", !isPlot && s.propertyAge],
    ["Ownership", OWNERSHIP[s.ownership]],
  ];
  return rows.filter((r): r is [string, string | number] => r[1] !== false && r[1] !== "" && r[1] !== 0 && r[1] !== undefined).map(([k, v]) => [k, String(v)]);
}

export default function PropertyDetail() {
  const { id = "" } = useParams();
  const s = useSettings();
  const categories = useCategories();
  const [active, setActive] = useState(0);
  const { data: p, isPending, error } = useQuery({
    queryKey: ["property", id],
    queryFn: () => apiGet<Property>(`/properties/${encodeURIComponent(id)}`),
    retry: (count, err) => !(err instanceof ApiError && err.status === 404) && count < 2,
  });
  usePageMeta(s, p?.title, p ? `${priceLabel(p)} · ${locationLabel(p)} — ${p.description.slice(0, 140)}` : undefined);

  if (isPending) {
    return (
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10" data-testid="property-detail-loading">
        <div className="aspect-[16/9] animate-pulse rounded-2xl bg-cream-deep" />
        <div className="mt-6 h-8 w-1/2 animate-pulse rounded bg-cream-deep" />
      </div>
    );
  }
  if (error || !p) {
    const notFound = error instanceof ApiError && error.status === 404;
    return (
      <div className="mx-auto max-w-3xl px-4 py-24 text-center" data-testid="property-detail-error">
        <h1 className="font-heading text-3xl font-bold text-maroon">{notFound ? "Property not found" : "Property details are unavailable right now"}</h1>
        <p className="mt-3 text-ink-muted">{notFound ? "This listing may have been sold or removed." : "Please try again in a moment."}</p>
        <Link to="/properties" className="mt-8 inline-flex h-11 items-center rounded-md bg-maroon px-6 font-semibold text-white" data-testid="property-detail-back-link">Browse all properties</Link>
      </div>
    );
  }

  const images = [...p.images].sort((a, b) => Number(b.isCover) - Number(a.isCover) || a.sortOrder - b.sortOrder);
  const current = images[Math.min(active, images.length - 1)];
  const cat = categories.find((c) => c.slug === p.categorySlug);
  const isPlot = cat?.kind === "plot" || p.categorySlug === "plot";
  const phone = p.contact.phone || s.contact.phoneMain;
  const call = telHref(phone);
  const wa = waHref(p.contact.whatsapp || s.contact.whatsappNumber, `Hello, I'm interested in ${p.title} (${p.propertyId}).`);
  const mapLink = safeExternal(p.location.mapLink);
  const fullAddress = [p.location.address, p.location.locality, p.location.city, p.location.state, p.location.postalCode].filter(Boolean).join(", ");
  const rows = specRows(p, isPlot);

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 sm:py-12" data-testid="property-detail">
      <Link to="/properties" className="inline-flex items-center gap-1.5 text-sm font-semibold text-maroon hover:gap-2.5 transition-[gap]" data-testid="property-detail-back-link">
        <ArrowLeft className="size-4" aria-hidden /> Back to properties
      </Link>

      <div className="mt-6 grid gap-8 lg:grid-cols-[1fr_380px] lg:gap-10">
        <div className="min-w-0">
          {/* Gallery */}
          <div className="relative overflow-hidden rounded-2xl bg-cream-deep aspect-[16/10]" data-testid="property-gallery">
            {current ? (
              <img src={mediaUrl(current.relPath)} alt={current.alt || p.title} className="h-full w-full object-cover" data-testid="property-gallery-main-image" />
            ) : (
              <div className="flex h-full items-center justify-center text-ink-muted"><ImageOff className="size-10" aria-hidden /></div>
            )}
            {images.length > 1 && (
              <>
                <button type="button" onClick={() => setActive((a) => (a - 1 + images.length) % images.length)} className="absolute left-3 top-1/2 -translate-y-1/2 inline-flex size-10 items-center justify-center rounded-full bg-white/90 text-maroon shadow hover:bg-white transition-colors" aria-label="Previous image" data-testid="gallery-prev-button">
                  <ChevronLeft className="size-5" />
                </button>
                <button type="button" onClick={() => setActive((a) => (a + 1) % images.length)} className="absolute right-3 top-1/2 -translate-y-1/2 inline-flex size-10 items-center justify-center rounded-full bg-white/90 text-maroon shadow hover:bg-white transition-colors" aria-label="Next image" data-testid="gallery-next-button">
                  <ChevronRight className="size-5" />
                </button>
                <span className="absolute bottom-3 right-3 rounded-full bg-ink/70 px-3 py-1 text-xs text-white">{active + 1} / {images.length}</span>
              </>
            )}
          </div>
          {images.length > 1 && (
            <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
              {images.map((img, i) => (
                <button key={img.id} type="button" onClick={() => setActive(i)} className={`h-16 w-24 shrink-0 overflow-hidden rounded-md border-2 transition-colors ${i === active ? "border-maroon" : "border-transparent opacity-70 hover:opacity-100"}`} data-testid={`gallery-thumb-${i}`}>
                  <img src={mediaUrl(img.relPath)} alt={img.alt || `${p.title} photo ${i + 1}`} className="h-full w-full object-cover" loading="lazy" />
                </button>
              ))}
            </div>
          )}

          <div className="mt-8">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-maroon px-2.5 py-1 text-xs font-semibold text-white">{p.categoryName}</span>
              <span className={`rounded-md px-2.5 py-1 text-xs font-bold uppercase tracking-wider ${p.status === "available" ? "bg-gold text-[#1E0505]" : "bg-ink/80 text-white"}`} data-testid="property-detail-status">{STATUS_LABEL[p.status]}</span>
              <span className="font-mono text-xs text-ink-muted">{p.propertyId}</span>
            </div>
            <h1 className="mt-3 font-heading text-3xl font-bold text-ink sm:text-4xl" data-testid="property-detail-title">{p.title}</h1>
            {fullAddress && (
              <p className="mt-3 flex items-start gap-1.5 text-ink-muted"><MapPin className="mt-1 size-4 shrink-0 text-gold-dark" aria-hidden /> {fullAddress}</p>
            )}
            <p className="mt-4 text-3xl font-bold text-maroon" data-testid="property-detail-price">
              {priceLabel(p)}
              {p.pricing.negotiable && <span className="ml-3 align-middle text-sm font-semibold text-wa-dark">Negotiable</span>}
            </p>
            {p.purpose === "sale" && p.pricing.rentPrice > 0 && <p className="mt-1 text-sm text-ink-muted">Also available on rent: {formatINR(p.pricing.rentPrice)}/month</p>}
            {p.pricing.additionalCharges && <p className="mt-2 text-sm text-ink-muted">Additional charges: {p.pricing.additionalCharges}</p>}
          </div>

          {p.description && (
            <section className="mt-10">
              <h2 className="font-heading text-2xl font-bold text-maroon">About this property</h2>
              <p className="mt-4 whitespace-pre-line leading-relaxed text-ink/90" data-testid="property-detail-description">{p.description}</p>
            </section>
          )}

          <section className="mt-10">
            <h2 className="font-heading text-2xl font-bold text-maroon">Specifications</h2>
            <dl className="mt-4 grid grid-cols-1 overflow-hidden rounded-xl border border-line bg-white sm:grid-cols-2" data-testid="property-detail-specs">
              {rows.map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 border-b border-cream-deep px-5 py-3 text-sm sm:[&:nth-last-child(-n+2)]:border-b-0">
                  <dt className="text-ink-muted">{k}</dt>
                  <dd className="text-right font-semibold text-ink">{v}</dd>
                </div>
              ))}
            </dl>
          </section>

          {p.amenities.length > 0 && (
            <section className="mt-10">
              <h2 className="font-heading text-2xl font-bold text-maroon">Amenities</h2>
              <ul className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3" data-testid="property-detail-amenities">
                {p.amenities.map((a) => (
                  <li key={a} className="flex items-center gap-2 rounded-md bg-white px-3 py-2 text-sm border border-line"><Check className="size-4 text-wa-dark" aria-hidden /> {a}</li>
                ))}
              </ul>
            </section>
          )}

          {(p.location.landmarks || mapLink) && (
            <section className="mt-10">
              <h2 className="font-heading text-2xl font-bold text-maroon">Location</h2>
              {p.location.landmarks && <p className="mt-3 text-ink/90">Nearby: {p.location.landmarks}</p>}
              {mapLink && (
                <a href={mapLink} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex items-center gap-1.5 font-semibold text-maroon hover:underline" data-testid="property-detail-map-link">
                  View on Google Maps <ExternalLink className="size-4" aria-hidden />
                </a>
              )}
            </section>
          )}
        </div>

        <aside className="lg:sticky lg:top-24 lg:self-start space-y-4">
          <div className="rounded-xl border border-line border-t-4 border-t-gold bg-white p-6 shadow-sm">
            <h2 className="font-heading text-xl font-bold text-ink">Interested in this property?</h2>
            {p.contact.person && <p className="mt-1 text-sm text-ink-muted">Contact: {p.contact.person}</p>}
            <div className="mt-4 grid gap-2">
              {call && (
                <a href={call} className="inline-flex h-11 items-center justify-center gap-2 rounded-md bg-maroon font-semibold text-white hover:bg-maroon-dark transition-colors" data-testid="property-call-button">
                  <Phone className="size-4" aria-hidden /> Call {phone}
                </a>
              )}
              {wa && (
                <a href={wa} target="_blank" rel="noopener noreferrer" className="inline-flex h-11 items-center justify-center gap-2 rounded-md bg-wa font-semibold text-white hover:bg-wa-dark transition-colors" data-testid="property-whatsapp-button">
                  <MessageCircle className="size-4" aria-hidden /> Chat on WhatsApp
                </a>
              )}
            </div>
            <div className="mt-6 border-t border-line pt-6">
              <h3 className="mb-4 font-heading text-lg font-semibold">Send an enquiry</h3>
              <EnquiryForm
                source="property"
                propertyId={p.propertyId}
                successMessage={s.contactPage.successMessage}
                defaultMessage={`I'm interested in ${p.title} (${p.propertyId}). Please share more details.`}
                testIdPrefix="property-enquiry"
              />
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
