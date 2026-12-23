import type { LucideIcon } from "lucide-react";
import { Building, Building2, Home, Landmark, MapPin, Store, Trees, Warehouse } from "lucide-react";

export const CATEGORY_ICONS: Record<string, LucideIcon> = {
  Home,
  MapPin,
  Building,
  Building2,
  Landmark,
  Store,
  Trees,
  Warehouse,
};

export function categoryIcon(name: string): LucideIcon {
  return CATEGORY_ICONS[name] ?? Home;
}

export const DEFAULT_LOGO = "https://images.unsplash.com/photo-1616263149842-0277b1c927a8?w=120&h=120&fit=crop";

export const fieldClass =
  "h-11 w-full rounded-md border border-input bg-white px-3 text-sm text-ink placeholder:text-ink-muted/70 transition-[border-color,box-shadow] focus:border-maroon focus:outline-none focus:ring-2 focus:ring-maroon/20";
