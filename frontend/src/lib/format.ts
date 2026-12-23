import type { Property } from "./types";
import { ApiError } from "./api";

/** Public URL for a locally-stored upload (relative path from the DB). */
export function mediaUrl(relPath: string | undefined | null): string {
  if (!relPath) return "";
  if (/^https?:\/\//.test(relPath)) return relPath;
  return `/api/media/${relPath.split("/").map(encodeURIComponent).join("/")}`;
}

/** Indian-style compact price: ₹95 Lakh, ₹4.75 Cr, ₹35,000. */
export function formatINR(amount: number): string {
  if (!amount || amount <= 0) return "";
  if (amount >= 1e7) return `₹${trim(amount / 1e7)} Cr`;
  if (amount >= 1e5) return `₹${trim(amount / 1e5)} Lakh`;
  return `₹${amount.toLocaleString("en-IN")}`;
}
function trim(n: number): string {
  return n.toFixed(2).replace(/\.?0+$/, "");
}

const RENT_UNIT: Record<string, string> = { monthly: "/month", quarterly: "/quarter", yearly: "/year" };
const PRICE_UNIT: Record<string, string> = { total: "", per_sqft: "/sq.ft", per_sqyd: "/sq.yd", per_acre: "/acre" };

export function priceLabel(p: Property): string {
  if (p.purpose === "rent") {
    const v = formatINR(p.pricing.rentPrice);
    return v ? `${v}${RENT_UNIT[p.pricing.rentUnit] ?? ""}` : "Price on request";
  }
  const v = formatINR(p.pricing.price);
  return v ? `${v}${PRICE_UNIT[p.pricing.priceUnit] ?? ""}` : "Price on request";
}

export const AREA_UNIT: Record<string, string> = {
  sqft: "sq.ft",
  sqyd: "sq.yd",
  sqm: "sq.m",
  bigha: "bigha",
  acre: "acre",
};

export function areaLabel(p: Property): string {
  const a = p.specs.totalArea || p.specs.builtUpArea || p.specs.carpetArea;
  return a ? `${a.toLocaleString("en-IN")} ${AREA_UNIT[p.specs.areaUnit] ?? ""}` : "";
}

export const STATUS_LABEL: Record<string, string> = {
  available: "Available",
  sold: "Sold",
  rented: "Rented",
  reserved: "Reserved",
};

export function locationLabel(p: Property): string {
  return [p.location.locality, p.location.city].filter(Boolean).join(", ");
}

export function coverImage(p: Property) {
  const sorted = [...p.images].sort((a, b) => a.sortOrder - b.sortOrder);
  return sorted.find((i) => i.isCover) ?? sorted[0];
}

/** tel: href only when a dialable number exists — never "tel:undefined". */
export function telHref(phone: string | undefined | null): string | null {
  const digits = (phone ?? "").replace(/[^\d+]/g, "");
  return digits.replace(/\D/g, "").length >= 6 ? `tel:${digits}` : null;
}

export function mailHref(email: string | undefined | null): string | null {
  const e = (email ?? "").trim();
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e) ? `mailto:${e}` : null;
}

/** wa.me link for a number; null when no usable number is configured. */
export function waHref(phone: string | undefined | null, text?: string): string | null {
  const digits = (phone ?? "").replace(/\D/g, "");
  if (digits.length < 8) return null;
  const q = text ? `?text=${encodeURIComponent(text)}` : "";
  return `https://wa.me/${digits}${q}`;
}

export function safeExternal(url: string | undefined | null): string | null {
  const u = (url ?? "").trim();
  return /^https?:\/\//i.test(u) ? u : null;
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let v = n / 1024;
  let i = 0;
  while (v >= 1000 && i < units.length - 1) {
    v /= 1000;
    i++;
  }
  if (i === 0) return `${v.toFixed(1)} KB`;
  // Decimal units for MB/GB so they match the 5,000,000,000-byte limit exactly.
  const dec = n / [1e3, 1e6, 1e9, 1e12][i];
  return `${dec.toFixed(dec >= 100 ? 0 : 2)} ${units[i]}`;
}

/** Human-readable message out of an ApiError (FastAPI detail string/array). */
export function errorMessage(err: unknown, fallback = "Something went wrong"): string {
  if (err instanceof ApiError) {
    const body = err.body as { detail?: unknown } | null;
    const d = body?.detail;
    if (typeof d === "string") return d;
    if (Array.isArray(d) && d.length) {
      const first = d[0] as { msg?: string; loc?: unknown[] } | string;
      if (typeof first === "string") return d.join("; ");
      const field = Array.isArray(first.loc) ? first.loc.filter((x) => x !== "body").join(".") : "";
      const msg = (first.msg ?? "").replace(/^Value error, /, "");
      return field ? `${field}: ${msg}` : msg || fallback;
    }
    if (err.status === 401) return "Your session has expired — please sign in again";
    if (err.status === 429) return "Too many attempts — please wait and try again";
  }
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}
