import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiGet } from "./api";
import { mediaUrl } from "./format";
import type { Category, SiteSettings } from "./types";

/** Offline/first-paint fallback so the shell never renders blank (static CDN preview). */
export const FALLBACK_SETTINGS: SiteSettings = {
  key: "site",
  branding: {
    businessName: "Shubh Lakshmi Properties",
    websiteTitle: "Shubh Lakshmi Properties",
    tagline: "",
    logoImage: "",
    faviconImage: "",
    promoEnabled: false,
    promoText: "",
    promoLink: "",
  },
  contact: {
    phoneMain: "",
    phoneEmergency: "",
    phoneAlternates: [],
    emailPrimary: "",
    emailContact: "",
    whatsappNumber: "",
    whatsappGroupUrl: "https://chat.whatsapp.com/GQWe0iAAVHN74BXEpDPC48",
  },
  address: { line1: "", line2: "", city: "", state: "", postalCode: "", country: "India", mapLink: "", mapEmbed: "", serviceArea: "Serving properties globally with local expertise" },
  hero: {
    title: "Find Your Dream Property",
    subtitle: "Bringing prosperity and success to your real estate journey with trusted properties across the globe",
    images: [],
    ctaText: "Browse Properties",
    ctaLink: "/properties",
    secondaryCtaText: "Contact Us",
    secondaryCtaLink: "/contact",
  },
  home: {
    categoriesTitle: "Browse by Property Type",
    categoriesSubtitle: "",
    featuredTitle: "Featured Properties",
    featuredSubtitle: "",
    ctaTitle: "Ready to Find Your Perfect Property?",
    ctaDescription: "Join thousands of satisfied customers who found their dream homes with us",
    ctaPrimaryText: "Browse Properties",
    ctaPrimaryLink: "/properties",
    ctaSecondaryText: "Contact Us",
    ctaSecondaryLink: "/contact",
    whatsappTitle: "Join our Official WhatsApp Property Group",
    whatsappSubtitle: "Get instant updates & deals",
    whatsappButtonText: "Join Now",
  },
  contactPage: {
    title: "Contact Us",
    subtitle: "Get in touch with us for any inquiries. We're here to help you find your perfect property.",
    getInTouchTitle: "Get In Touch",
    formTitle: "Send Us a Message",
    successMessage: "Thank you! Your message has been sent. We will get back to you shortly.",
    showMap: true,
    mapEmbed: "",
  },
  footer: {
    aboutText: "Your trusted partner in finding the perfect property. We bring prosperity and success to your real estate journey.",
    quickLinksTitle: "Quick Links",
    contactTitle: "Contact Us",
    locationsTitle: "Prime Locations",
    locations: [],
    copyright: `© ${new Date().getFullYear()} Shubh Lakshmi Properties. All rights reserved.`,
    hours: [],
  },
  seo: { defaultTitle: "Shubh Lakshmi Properties", defaultDescription: "", ogImage: "" },
  theme: { primary: "#8B0000", secondary: "#D4AF37", accent: "#22C55E", background: "#FDFBF7" },
  navigation: [
    { label: "Home", path: "/" },
    { label: "Properties", path: "/properties" },
    { label: "Houses", path: "/properties?type=house" },
    { label: "Plots", path: "/properties?type=plot" },
    { label: "Rentals", path: "/properties?type=rental" },
    { label: "Commercial", path: "/properties?type=commercial" },
    { label: "Contact", path: "/contact" },
  ],
  social: { facebook: "", instagram: "", twitter: "", youtube: "", linkedin: "" },
  updatedAt: null,
};

export const FALLBACK_CATEGORIES: Category[] = [
  { id: "plot", name: "Plots", slug: "plot", kind: "plot", icon: "MapPin", description: "", imageUrl: "", displayOrder: 1, active: true },
  { id: "house", name: "Houses", slug: "house", kind: "building", icon: "Home", description: "", imageUrl: "", displayOrder: 2, active: true },
  { id: "rental", name: "Rentals", slug: "rental", kind: "building", icon: "Building2", description: "", imageUrl: "", displayOrder: 3, active: true },
  { id: "commercial", name: "Commercial", slug: "commercial", kind: "commercial", icon: "Landmark", description: "", imageUrl: "", displayOrder: 4, active: true },
];

export function useSettings(): SiteSettings {
  const { data, isError } = useQuery({
    queryKey: ["settings"],
    queryFn: () => apiGet<SiteSettings>("/settings"),
    staleTime: 30_000,
  });
  return !isError && data ? data : FALLBACK_SETTINGS;
}

export function useCategories(): Category[] {
  const { data, isError } = useQuery({
    queryKey: ["categories"],
    queryFn: () => apiGet<Category[]>("/categories"),
    staleTime: 30_000,
  });
  return !isError && data ? data : FALLBACK_CATEGORIES;
}

/** Applies admin-editable branding colors, title and favicon to the document. */
export function useApplyBranding(settings: SiteSettings): void {
  const { theme, seo, branding } = settings;
  useEffect(() => {
    const root = document.documentElement.style;
    const hex = /^#[0-9a-fA-F]{6}$/;
    if (hex.test(theme.primary)) {
      root.setProperty("--brand-primary", theme.primary);
      root.setProperty("--brand-primary-dark", shade(theme.primary, -0.35));
    }
    if (hex.test(theme.secondary)) root.setProperty("--brand-secondary", theme.secondary);
    if (hex.test(theme.accent)) root.setProperty("--brand-accent", theme.accent);
    if (hex.test(theme.background)) {
      root.setProperty("--brand-background", theme.background);
      root.setProperty("--background", theme.background);
    }
  }, [theme.primary, theme.secondary, theme.accent, theme.background]);

  useEffect(() => {
    if (!branding.faviconImage) return;
    let link = document.querySelector<HTMLLinkElement>("link[data-dynamic-favicon]");
    if (!link) {
      link = document.createElement("link");
      link.rel = "icon";
      link.setAttribute("data-dynamic-favicon", "true");
      document.head.appendChild(link);
    }
    link.href = mediaUrl(branding.faviconImage);
  }, [branding.faviconImage]);

  useEffect(() => {
    setMeta("og:image", seo.ogImage ? new URL(mediaUrl(seo.ogImage), window.location.origin).href : "", true);
  }, [seo.ogImage]);
}

/** Per-page SEO title/description; falls back to the admin-edited defaults. */
export function usePageMeta(settings: SiteSettings, title?: string, description?: string): void {
  const fullTitle = title ? `${title} | ${settings.branding.websiteTitle || settings.branding.businessName}` : settings.seo.defaultTitle;
  const desc = description || settings.seo.defaultDescription;
  useEffect(() => {
    if (fullTitle) document.title = fullTitle;
    if (desc) setMeta("description", desc);
    setMeta("og:title", fullTitle, true);
    if (desc) setMeta("og:description", desc, true);
  }, [fullTitle, desc]);
}

function setMeta(name: string, content: string, property = false): void {
  const attr = property ? "property" : "name";
  let el = document.querySelector<HTMLMetaElement>(`meta[${attr}="${name}"]`);
  if (!content) {
    el?.remove();
    return;
  }
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(attr, name);
    document.head.appendChild(el);
  }
  el.content = content;
}

function shade(hex: string, amount: number): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (c: number) => Math.max(0, Math.min(255, Math.round(c * (1 + amount))));
  const r = f((n >> 16) & 255);
  const g = f((n >> 8) & 255);
  const b = f(n & 255);
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, "0")}`;
}
