// Hand-written TS mirrors of the backend Pydantic models
// (backend/models/site.py, property.py, admin.py). Keep in sync.

export interface Branding {
  businessName: string;
  websiteTitle: string;
  tagline: string;
  logoImage: string;
  faviconImage: string;
  promoEnabled: boolean;
  promoText: string;
  promoLink: string;
}
export interface ContactInfo {
  phoneMain: string;
  phoneEmergency: string;
  phoneAlternates: string[];
  emailPrimary: string;
  emailContact: string;
  whatsappNumber: string;
  whatsappGroupUrl: string;
}
export interface AddressInfo {
  line1: string;
  line2: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  mapLink: string;
  mapEmbed: string;
  serviceArea: string;
}
export interface HeroSettings {
  title: string;
  subtitle: string;
  images: string[];
  ctaText: string;
  ctaLink: string;
  secondaryCtaText: string;
  secondaryCtaLink: string;
}
export interface HomeContent {
  categoriesTitle: string;
  categoriesSubtitle: string;
  featuredTitle: string;
  featuredSubtitle: string;
  ctaTitle: string;
  ctaDescription: string;
  ctaPrimaryText: string;
  ctaPrimaryLink: string;
  ctaSecondaryText: string;
  ctaSecondaryLink: string;
  whatsappTitle: string;
  whatsappSubtitle: string;
  whatsappButtonText: string;
}
export interface ContactPageContent {
  title: string;
  subtitle: string;
  getInTouchTitle: string;
  formTitle: string;
  successMessage: string;
  showMap: boolean;
  mapEmbed: string;
}
export interface FooterContent {
  aboutText: string;
  quickLinksTitle: string;
  contactTitle: string;
  locationsTitle: string;
  locations: string[];
  copyright: string;
  hours: string[];
}
export interface SeoSettings {
  defaultTitle: string;
  defaultDescription: string;
  ogImage: string;
}
export interface ThemeSettings {
  primary: string;
  secondary: string;
  accent: string;
  background: string;
}
export interface NavItem {
  label: string;
  path: string;
}
export interface SocialLinks {
  facebook: string;
  instagram: string;
  twitter: string;
  youtube: string;
  linkedin: string;
}
export interface SiteSettings {
  key: "site";
  branding: Branding;
  contact: ContactInfo;
  address: AddressInfo;
  hero: HeroSettings;
  home: HomeContent;
  contactPage: ContactPageContent;
  footer: FooterContent;
  seo: SeoSettings;
  theme: ThemeSettings;
  navigation: NavItem[];
  social: SocialLinks;
  updatedAt: string | null;
}

export type CategoryKind = "building" | "plot" | "commercial";
export interface Category {
  id: string;
  name: string;
  slug: string;
  kind: CategoryKind;
  icon: string;
  description: string;
  imageUrl: string;
  displayOrder: number;
  active: boolean;
}
export type CategoryIn = Omit<Category, "id">;

export type Purpose = "sale" | "rent";
export type PropertyStatus = "available" | "sold" | "rented" | "reserved";
export interface Pricing {
  price: number;
  priceUnit: "total" | "per_sqft" | "per_sqyd" | "per_acre";
  rentPrice: number;
  rentUnit: "monthly" | "quarterly" | "yearly";
  negotiable: boolean;
  additionalCharges: string;
}
export interface LocationInfo {
  address: string;
  locality: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  landmarks: string;
  mapLink: string;
  latitude: string;
  longitude: string;
}
export interface Specs {
  totalArea: number;
  builtUpArea: number;
  carpetArea: number;
  areaUnit: "sqft" | "sqyd" | "sqm" | "bigha" | "acre";
  bedrooms: number;
  bathrooms: number;
  balconies: number;
  totalFloors: number;
  floorNumber: number;
  furnishing: "" | "unfurnished" | "semi" | "full";
  parking: "" | "none" | "1" | "2" | "3+";
  facing: "" | "north" | "south" | "east" | "west" | "north-east" | "north-west" | "south-east" | "south-west";
  constructionStatus: "" | "new" | "under_construction" | "resale";
  propertyAge: string;
  ownership: "" | "freehold" | "leasehold" | "power_of_attorney";
}
export interface PropertyContact {
  person: string;
  phone: string;
  altPhone: string;
  email: string;
  whatsapp: string;
}
export interface PropertyImage {
  id: string;
  relPath: string;
  alt: string;
  width: number;
  height: number;
  sizeBytes: number;
  isCover: boolean;
  sortOrder: number;
}
export interface Property {
  id: string;
  propertyId: string;
  title: string;
  categorySlug: string;
  categoryName: string;
  purpose: Purpose;
  description: string;
  status: PropertyStatus;
  featured: boolean;
  published: boolean;
  amenities: string[];
  pricing: Pricing;
  location: LocationInfo;
  specs: Specs;
  contact: PropertyContact;
  images: PropertyImage[];
  city: string;
  locality: string;
  price: number;
  rentPrice: number;
  createdAt: string;
  updatedAt: string;
}
export interface PropertyIn {
  propertyId: string | null;
  title: string;
  categorySlug: string;
  purpose: Purpose;
  description: string;
  status: PropertyStatus;
  featured: boolean;
  published: boolean;
  amenities: string[];
  pricing: Pricing;
  location: LocationInfo;
  specs: Specs;
  contact: PropertyContact;
}
export interface PropertyFlags {
  published?: boolean;
  featured?: boolean;
  status?: PropertyStatus;
}
export interface PropertyList {
  items: Property[];
  total: number;
  page: number;
  pages: number;
}

export interface EnquiryIn {
  name: string;
  phone: string;
  email: string;
  message: string;
  propertyId: string;
  source: "contact" | "property";
  website: string;
}
export interface Enquiry {
  id: string;
  name: string;
  email: string;
  phone: string;
  message: string;
  propertyId: string;
  propertyName: string;
  source: string;
  read: boolean;
  createdAt: string;
}
export interface EnquiryList {
  items: Enquiry[];
  total: number;
  unread: number;
}

export interface AdminUser {
  email: string;
  role: string;
}
export interface ImageMeta {
  id: string;
  relPath: string;
  category: "properties" | "branding" | "content";
  propertyId: string;
  originalName: string;
  sizeBytes: number;
  width: number;
  height: number;
  mimeType: string;
  alt: string;
  isCover: boolean;
  sortOrder: number;
  createdAt: string;
}
export interface StorageCategoryUsage {
  name: string;
  bytes: number;
  files: number;
}
export interface StorageFile {
  relPath: string;
  bytes: number;
}
export interface StorageStats {
  root: string;
  limitBytes: number;
  usedBytes: number;
  remainingBytes: number;
  percentUsed: number;
  fileCount: number;
  reservedBytes: number;
  diskFreeBytes: number;
  imageCount: number;
  byCategory: StorageCategoryUsage[];
  largestFiles: StorageFile[];
  orphanCount: number;
  orphanBytes: number;
  missingFiles: string[];
  missingCount: number;
  orphans: StorageFile[];
  warnings: string[];
  quotaMechanism: string;
  hardQuotaActive: boolean;
  quotaNote: string;
  checkedAt: string;
}
export interface CleanupResult {
  deleted: number;
  freedBytes: number;
}
