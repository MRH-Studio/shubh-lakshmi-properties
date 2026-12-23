import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Loader2, Save, X } from "lucide-react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { apiGet, apiPost, apiPut } from "@/lib/api";
import { errorMessage } from "@/lib/format";
import { queryClient } from "@/lib/queryClient";
import type { Category, Property, PropertyIn } from "@/lib/types";
import ImageManager from "@/components/admin/ImageManager";
import { Field, inputCls, PageHeader, Section } from "@/components/admin/shared";

const AMENITIES = [
  "Gated Society", "24x7 Security", "Power Backup", "Lift", "Covered Parking", "Visitor Parking", "Park Facing",
  "Swimming Pool", "Gym", "Clubhouse", "Vastu Compliant", "Corner Plot", "Wide Roads", "Water Supply", "Cafeteria", "CCTV",
];

const EMPTY: PropertyIn = {
  propertyId: null,
  title: "",
  categorySlug: "",
  purpose: "sale",
  description: "",
  status: "available",
  featured: false,
  published: true,
  amenities: [],
  pricing: { price: 0, priceUnit: "total", rentPrice: 0, rentUnit: "monthly", negotiable: false, additionalCharges: "" },
  location: { address: "", locality: "", city: "", state: "", postalCode: "", country: "India", landmarks: "", mapLink: "", latitude: "", longitude: "" },
  specs: { totalArea: 0, builtUpArea: 0, carpetArea: 0, areaUnit: "sqft", bedrooms: 0, bathrooms: 0, balconies: 0, totalFloors: 0, floorNumber: 0, furnishing: "", parking: "", facing: "", constructionStatus: "", propertyAge: "", ownership: "" },
  contact: { person: "", phone: "", altPhone: "", email: "", whatsapp: "" },
};

function toInput(p: Property): PropertyIn {
  return {
    propertyId: p.propertyId,
    title: p.title,
    categorySlug: p.categorySlug,
    purpose: p.purpose,
    description: p.description,
    status: p.status,
    featured: p.featured,
    published: p.published,
    amenities: p.amenities,
    pricing: p.pricing,
    location: p.location,
    specs: p.specs,
    contact: p.contact,
  };
}

export default function AdminPropertyForm() {
  const { pid } = useParams();
  const isNew = !pid;
  const navigate = useNavigate();
  const [form, setForm] = useState<PropertyIn>(EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [customAmenity, setCustomAmenity] = useState("");

  const cats = useQuery({ queryKey: ["admin-categories"], queryFn: () => apiGet<Category[]>("/admin/categories") });
  const existing = useQuery({
    queryKey: ["admin-property", pid],
    queryFn: () => apiGet<Property>(`/admin/properties/${pid}`),
    enabled: !isNew,
  });

  useEffect(() => {
    if (existing.data) setForm(toInput(existing.data));
  }, [existing.data?.updatedAt]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (isNew && !form.categorySlug && cats.data?.length) setForm((f) => ({ ...f, categorySlug: cats.data[0].slug }));
  }, [isNew, cats.data, form.categorySlug]);

  const category = cats.data?.find((c) => c.slug === form.categorySlug);
  const kind = category?.kind ?? "building";
  const isPlot = kind === "plot";
  const isRent = form.purpose === "rent";

  const save = useMutation({
    mutationFn: (body: PropertyIn) => (isNew ? apiPost<Property>("/admin/properties", body) : apiPut<Property>(`/admin/properties/${pid}`, body)),
    onSuccess: (p) => {
      queryClient.invalidateQueries({ queryKey: ["admin-properties"] });
      queryClient.invalidateQueries({ queryKey: ["properties"] });
      queryClient.invalidateQueries({ queryKey: ["property"] });
      queryClient.invalidateQueries({ queryKey: ["cities"] });
      queryClient.setQueryData(["admin-property", p.propertyId], p);
      toast.success(isNew ? `Property ${p.propertyId} created — now add photos` : "Property saved");
      if (isNew || p.propertyId !== pid) navigate(`/admin/properties/${p.propertyId}`, { replace: true });
    },
    onError: (e) => toast.error(errorMessage(e, "Could not save the property")),
  });

  function validate(): boolean {
    const e: Record<string, string> = {};
    if (form.title.trim().length < 3) e.title = "Title must be at least 3 characters";
    if (!form.categorySlug) e.categorySlug = "Choose a category";
    if (form.propertyId && !/^[A-Za-z0-9][A-Za-z0-9-]{2,23}$/.test(form.propertyId)) e.propertyId = "3-24 letters, digits or hyphens";
    if (isPlot && form.specs.totalArea <= 0) e.totalArea = "Plots need a total area";
    if (!isPlot && !isRent && form.pricing.price <= 0) e.price = "Enter the sale price";
    if (!isPlot && isRent && form.pricing.rentPrice <= 0) e.rentPrice = "Enter the rent";
    if (form.contact.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.contact.email)) e.contactEmail = "Invalid email";
    for (const k of ["phone", "altPhone", "whatsapp"] as const) {
      if (form.contact[k] && !/^[0-9+()\-\s]{6,24}$/.test(form.contact[k])) e[`contact_${k}`] = "Invalid phone number";
    }
    if (form.location.mapLink && !/^https?:\/\//.test(form.location.mapLink)) e.mapLink = "Must start with https://";
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  function submit(ev: React.FormEvent) {
    ev.preventDefault();
    if (!validate()) {
      toast.error("Please fix the highlighted fields");
      return;
    }
    const body: PropertyIn = isPlot
      ? { ...form, specs: { ...form.specs, bedrooms: 0, bathrooms: 0, balconies: 0, furnishing: "", builtUpArea: 0, carpetArea: 0 } }
      : form;
    save.mutate(body);
  }

  const up = <K extends keyof PropertyIn>(k: K, v: PropertyIn[K]) => setForm((f) => ({ ...f, [k]: v }));
  const upP = (k: keyof PropertyIn["pricing"], v: unknown) => setForm((f) => ({ ...f, pricing: { ...f.pricing, [k]: v } }));
  const upL = (k: keyof PropertyIn["location"], v: string) => setForm((f) => ({ ...f, location: { ...f.location, [k]: v } }));
  const upS = (k: keyof PropertyIn["specs"], v: unknown) => setForm((f) => ({ ...f, specs: { ...f.specs, [k]: v } }));
  const upC = (k: keyof PropertyIn["contact"], v: string) => setForm((f) => ({ ...f, contact: { ...f.contact, [k]: v } }));
  const num = (v: string) => (v === "" ? 0 : Math.max(0, Number(v)));
  const err = (k: string) => errors[k] && <p className="mt-1 text-xs text-destructive" data-testid={`field-error-${k}`}>{errors[k]}</p>;

  if (!isNew && existing.isPending) return <div className="flex justify-center py-20"><Loader2 className="size-6 animate-spin text-maroon" /></div>;
  if (!isNew && existing.isError) return <p className="rounded-lg bg-white p-6 text-destructive">{errorMessage(existing.error, "Property not found")}</p>;

  const allAmenities = Array.from(new Set([...AMENITIES, ...form.amenities]));

  return (
    <form onSubmit={submit} noValidate className="space-y-5" data-testid="admin-property-form">
      <PageHeader
        title={isNew ? "Add Property" : `Edit ${existing.data?.propertyId ?? ""}`}
        description={isNew ? "Fill in the details, save, then upload photos." : existing.data?.title}
        actions={
          <>
            <Link to="/admin/properties" className={buttonVariants({ variant: "outline" })} data-testid="admin-cancel-property-button"><X className="size-4" /> Cancel</Link>
            <Button type="submit" disabled={save.isPending} className="bg-maroon hover:bg-maroon-dark" data-testid="admin-save-property-button">
              {save.isPending ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />} Save Property
            </Button>
          </>
        }
      />

      <Section title="Basic information">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Property title" htmlFor="pf-title" required className="sm:col-span-2">
            <input id="pf-title" value={form.title} onChange={(e) => up("title", e.target.value)} className={inputCls} maxLength={160} data-testid="pf-title-input" />
            {err("title")}
          </Field>
          <Field label="Property ID" htmlFor="pf-pid" hint={isNew ? "Leave blank to generate automatically (e.g. SLP-H-003)" : "Unique reference shown on the listing"}>
            <input id="pf-pid" value={form.propertyId ?? ""} onChange={(e) => up("propertyId", e.target.value.toUpperCase() || null)} className={inputCls} maxLength={24} data-testid="pf-property-id-input" />
            {err("propertyId")}
          </Field>
          <Field label="Category" htmlFor="pf-cat" required>
            <select id="pf-cat" value={form.categorySlug} onChange={(e) => up("categorySlug", e.target.value)} className={inputCls} data-testid="pf-category-select">
              {(cats.data ?? []).map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
            </select>
            {err("categorySlug")}
          </Field>
          <Field label="Listing purpose" htmlFor="pf-purpose" required>
            <select id="pf-purpose" value={form.purpose} onChange={(e) => up("purpose", e.target.value as PropertyIn["purpose"])} className={inputCls} data-testid="pf-purpose-select">
              <option value="sale">For sale</option>
              <option value="rent">For rent</option>
            </select>
          </Field>
          <Field label="Availability status" htmlFor="pf-status">
            <select id="pf-status" value={form.status} onChange={(e) => up("status", e.target.value as PropertyIn["status"])} className={inputCls} data-testid="pf-status-select">
              <option value="available">Available</option>
              <option value="reserved">Reserved</option>
              <option value="sold">Sold</option>
              <option value="rented">Rented</option>
            </select>
          </Field>
          <Field label="Description" htmlFor="pf-desc" className="sm:col-span-2">
            <textarea id="pf-desc" rows={6} value={form.description} onChange={(e) => up("description", e.target.value)} className={`${inputCls} h-auto py-2`} maxLength={8000} data-testid="pf-description-input" />
          </Field>
          <div className="flex flex-wrap gap-6 sm:col-span-2">
            <label className="flex items-center gap-2 text-sm"><Checkbox checked={form.published} onCheckedChange={(v) => up("published", !!v)} data-testid="pf-published-checkbox" /> Published (visible on website)</label>
            <label className="flex items-center gap-2 text-sm"><Checkbox checked={form.featured} onCheckedChange={(v) => up("featured", !!v)} data-testid="pf-featured-checkbox" /> Featured on homepage</label>
          </div>
        </div>
      </Section>

      <Section title="Pricing" description={isPlot ? "For plots, price is optional — leave 0 to show “Price on request”." : undefined}>
        <div className="grid gap-4 sm:grid-cols-3">
          {!isRent ? (
            <>
              <Field label="Price (₹)" htmlFor="pf-price" required={!isPlot}>
                <input id="pf-price" type="number" min={0} value={form.pricing.price || ""} onChange={(e) => upP("price", num(e.target.value))} className={inputCls} data-testid="pf-price-input" />
                {err("price")}
              </Field>
              <Field label="Price unit" htmlFor="pf-price-unit">
                <select id="pf-price-unit" value={form.pricing.priceUnit} onChange={(e) => upP("priceUnit", e.target.value)} className={inputCls} data-testid="pf-price-unit-select">
                  <option value="total">Total price</option>
                  <option value="per_sqft">Per sq.ft</option>
                  <option value="per_sqyd">Per sq.yd</option>
                  <option value="per_acre">Per acre</option>
                </select>
              </Field>
            </>
          ) : (
            <>
              <Field label="Rent (₹)" htmlFor="pf-rent" required={!isPlot}>
                <input id="pf-rent" type="number" min={0} value={form.pricing.rentPrice || ""} onChange={(e) => upP("rentPrice", num(e.target.value))} className={inputCls} data-testid="pf-rent-input" />
                {err("rentPrice")}
              </Field>
              <Field label="Rent period" htmlFor="pf-rent-unit">
                <select id="pf-rent-unit" value={form.pricing.rentUnit} onChange={(e) => upP("rentUnit", e.target.value)} className={inputCls} data-testid="pf-rent-unit-select">
                  <option value="monthly">Per month</option>
                  <option value="quarterly">Per quarter</option>
                  <option value="yearly">Per year</option>
                </select>
              </Field>
            </>
          )}
          <label className="flex items-center gap-2 self-end pb-2.5 text-sm"><Checkbox checked={form.pricing.negotiable} onCheckedChange={(v) => upP("negotiable", !!v)} data-testid="pf-negotiable-checkbox" /> Price negotiable</label>
          <Field label="Additional charges" htmlFor="pf-charges" hint="e.g. maintenance ₹3/sq.ft, security deposit 2 months" className="sm:col-span-3">
            <input id="pf-charges" value={form.pricing.additionalCharges} onChange={(e) => upP("additionalCharges", e.target.value)} className={inputCls} maxLength={500} data-testid="pf-charges-input" />
          </Field>
        </div>
      </Section>

      <Section title="Location">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Complete address" htmlFor="pf-address" className="sm:col-span-2 lg:col-span-3">
            <input id="pf-address" value={form.location.address} onChange={(e) => upL("address", e.target.value)} className={inputCls} data-testid="pf-address-input" />
          </Field>
          <Field label="Locality / Sector" htmlFor="pf-locality"><input id="pf-locality" value={form.location.locality} onChange={(e) => upL("locality", e.target.value)} className={inputCls} data-testid="pf-locality-input" /></Field>
          <Field label="City" htmlFor="pf-city"><input id="pf-city" value={form.location.city} onChange={(e) => upL("city", e.target.value)} className={inputCls} data-testid="pf-city-input" /></Field>
          <Field label="State" htmlFor="pf-state"><input id="pf-state" value={form.location.state} onChange={(e) => upL("state", e.target.value)} className={inputCls} data-testid="pf-state-input" /></Field>
          <Field label="Postal code" htmlFor="pf-postal"><input id="pf-postal" value={form.location.postalCode} onChange={(e) => upL("postalCode", e.target.value)} className={inputCls} maxLength={12} data-testid="pf-postal-input" /></Field>
          <Field label="Country" htmlFor="pf-country"><input id="pf-country" value={form.location.country} onChange={(e) => upL("country", e.target.value)} className={inputCls} data-testid="pf-country-input" /></Field>
          <Field label="Nearby landmarks" htmlFor="pf-landmarks"><input id="pf-landmarks" value={form.location.landmarks} onChange={(e) => upL("landmarks", e.target.value)} className={inputCls} data-testid="pf-landmarks-input" /></Field>
          <Field label="Google Maps link" htmlFor="pf-map" className="sm:col-span-2 lg:col-span-1">
            <input id="pf-map" value={form.location.mapLink} onChange={(e) => upL("mapLink", e.target.value)} placeholder="https://maps.google.com/…" className={inputCls} data-testid="pf-map-link-input" />
            {err("mapLink")}
          </Field>
          <Field label="Latitude" htmlFor="pf-lat"><input id="pf-lat" value={form.location.latitude} onChange={(e) => upL("latitude", e.target.value)} className={inputCls} data-testid="pf-latitude-input" /></Field>
          <Field label="Longitude" htmlFor="pf-lng"><input id="pf-lng" value={form.location.longitude} onChange={(e) => upL("longitude", e.target.value)} className={inputCls} data-testid="pf-longitude-input" /></Field>
        </div>
      </Section>

      <Section title="Specifications" description={isPlot ? "Plot fields — bedroom, bathroom and furnishing details don't apply." : undefined} testId="pf-specs-section">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field label={isPlot ? "Plot area" : "Total area"} htmlFor="pf-area" required={isPlot}>
            <input id="pf-area" type="number" min={0} value={form.specs.totalArea || ""} onChange={(e) => upS("totalArea", num(e.target.value))} className={inputCls} data-testid="pf-total-area-input" />
            {err("totalArea")}
          </Field>
          <Field label="Area unit" htmlFor="pf-area-unit">
            <select id="pf-area-unit" value={form.specs.areaUnit} onChange={(e) => upS("areaUnit", e.target.value)} className={inputCls} data-testid="pf-area-unit-select">
              <option value="sqft">sq.ft</option><option value="sqyd">sq.yd</option><option value="sqm">sq.m</option><option value="bigha">bigha</option><option value="acre">acre</option>
            </select>
          </Field>
          {!isPlot && (
            <>
              <Field label="Built-up area" htmlFor="pf-built"><input id="pf-built" type="number" min={0} value={form.specs.builtUpArea || ""} onChange={(e) => upS("builtUpArea", num(e.target.value))} className={inputCls} data-testid="pf-built-area-input" /></Field>
              <Field label="Carpet area" htmlFor="pf-carpet"><input id="pf-carpet" type="number" min={0} value={form.specs.carpetArea || ""} onChange={(e) => upS("carpetArea", num(e.target.value))} className={inputCls} data-testid="pf-carpet-area-input" /></Field>
              {kind === "building" && (
                <>
                  <Field label="Bedrooms" htmlFor="pf-bed"><input id="pf-bed" type="number" min={0} max={20} value={form.specs.bedrooms || ""} onChange={(e) => upS("bedrooms", num(e.target.value))} className={inputCls} data-testid="pf-bedrooms-input" /></Field>
                  <Field label="Bathrooms" htmlFor="pf-bath"><input id="pf-bath" type="number" min={0} max={20} value={form.specs.bathrooms || ""} onChange={(e) => upS("bathrooms", num(e.target.value))} className={inputCls} data-testid="pf-bathrooms-input" /></Field>
                  <Field label="Balconies" htmlFor="pf-balc"><input id="pf-balc" type="number" min={0} max={10} value={form.specs.balconies || ""} onChange={(e) => upS("balconies", num(e.target.value))} className={inputCls} data-testid="pf-balconies-input" /></Field>
                </>
              )}
              {kind === "commercial" && (
                <Field label="Washrooms" htmlFor="pf-bath"><input id="pf-bath" type="number" min={0} max={20} value={form.specs.bathrooms || ""} onChange={(e) => upS("bathrooms", num(e.target.value))} className={inputCls} data-testid="pf-bathrooms-input" /></Field>
              )}
              <Field label="Total floors" htmlFor="pf-floors"><input id="pf-floors" type="number" min={0} value={form.specs.totalFloors || ""} onChange={(e) => upS("totalFloors", num(e.target.value))} className={inputCls} data-testid="pf-total-floors-input" /></Field>
              <Field label="Floor number" htmlFor="pf-floor" hint="0 = ground floor"><input id="pf-floor" type="number" min={0} value={form.specs.floorNumber || ""} onChange={(e) => upS("floorNumber", num(e.target.value))} className={inputCls} data-testid="pf-floor-number-input" /></Field>
              <Field label="Furnishing" htmlFor="pf-furn">
                <select id="pf-furn" value={form.specs.furnishing} onChange={(e) => upS("furnishing", e.target.value)} className={inputCls} data-testid="pf-furnishing-select">
                  <option value="">Not specified</option><option value="unfurnished">Unfurnished</option><option value="semi">Semi-furnished</option><option value="full">Fully furnished</option>
                </select>
              </Field>
              <Field label="Parking" htmlFor="pf-park">
                <select id="pf-park" value={form.specs.parking} onChange={(e) => upS("parking", e.target.value)} className={inputCls} data-testid="pf-parking-select">
                  <option value="">Not specified</option><option value="none">None</option><option value="1">1</option><option value="2">2</option><option value="3+">3+</option>
                </select>
              </Field>
              <Field label="Construction status" htmlFor="pf-cons">
                <select id="pf-cons" value={form.specs.constructionStatus} onChange={(e) => upS("constructionStatus", e.target.value)} className={inputCls} data-testid="pf-construction-select">
                  <option value="">Not specified</option><option value="new">New / Ready to move</option><option value="under_construction">Under construction</option><option value="resale">Resale</option>
                </select>
              </Field>
              <Field label="Property age" htmlFor="pf-age"><input id="pf-age" value={form.specs.propertyAge} onChange={(e) => upS("propertyAge", e.target.value)} placeholder="e.g. 5 years" className={inputCls} data-testid="pf-age-input" /></Field>
            </>
          )}
          <Field label="Facing" htmlFor="pf-facing">
            <select id="pf-facing" value={form.specs.facing} onChange={(e) => upS("facing", e.target.value)} className={inputCls} data-testid="pf-facing-select">
              <option value="">Not specified</option>
              {["north", "south", "east", "west", "north-east", "north-west", "south-east", "south-west"].map((f) => <option key={f} value={f}>{f.replace(/(^|-)(\w)/g, (_m, a: string, b: string) => a + b.toUpperCase())}</option>)}
            </select>
          </Field>
          <Field label="Ownership" htmlFor="pf-own">
            <select id="pf-own" value={form.specs.ownership} onChange={(e) => upS("ownership", e.target.value)} className={inputCls} data-testid="pf-ownership-select">
              <option value="">Not specified</option><option value="freehold">Freehold</option><option value="leasehold">Leasehold</option><option value="power_of_attorney">Power of attorney</option>
            </select>
          </Field>
        </div>
      </Section>

      <Section title="Amenities & facilities">
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {allAmenities.map((a) => (
            <label key={a} className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={form.amenities.includes(a)}
                onCheckedChange={(v) => up("amenities", v ? [...form.amenities, a] : form.amenities.filter((x) => x !== a))}
                data-testid={`pf-amenity-${a.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}
              />
              {a}
            </label>
          ))}
        </div>
        <div className="mt-4 flex max-w-md gap-2">
          <input value={customAmenity} onChange={(e) => setCustomAmenity(e.target.value)} placeholder="Add another amenity" className={inputCls} maxLength={60} data-testid="pf-custom-amenity-input" />
          <Button type="button" variant="outline" onClick={() => { const v = customAmenity.trim(); if (v && !form.amenities.includes(v)) up("amenities", [...form.amenities, v]); setCustomAmenity(""); }} data-testid="pf-custom-amenity-add">Add</Button>
        </div>
      </Section>

      <Section title="Contact for this property" description="Leave blank to use the main business phone and WhatsApp number.">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Contact person" htmlFor="pf-cperson"><input id="pf-cperson" value={form.contact.person} onChange={(e) => upC("person", e.target.value)} className={inputCls} data-testid="pf-contact-person-input" /></Field>
          <Field label="Phone" htmlFor="pf-cphone"><input id="pf-cphone" type="tel" value={form.contact.phone} onChange={(e) => upC("phone", e.target.value)} className={inputCls} data-testid="pf-contact-phone-input" />{err("contact_phone")}</Field>
          <Field label="Alternate phone" htmlFor="pf-calt"><input id="pf-calt" type="tel" value={form.contact.altPhone} onChange={(e) => upC("altPhone", e.target.value)} className={inputCls} data-testid="pf-contact-alt-phone-input" />{err("contact_altPhone")}</Field>
          <Field label="Email" htmlFor="pf-cemail"><input id="pf-cemail" type="email" value={form.contact.email} onChange={(e) => upC("email", e.target.value)} className={inputCls} data-testid="pf-contact-email-input" />{err("contactEmail")}</Field>
          <Field label="WhatsApp number" htmlFor="pf-cwa" hint="With country code, e.g. +91 98765 43210"><input id="pf-cwa" type="tel" value={form.contact.whatsapp} onChange={(e) => upC("whatsapp", e.target.value)} className={inputCls} data-testid="pf-contact-whatsapp-input" />{err("contact_whatsapp")}</Field>
        </div>
      </Section>

      <Section title="Photos" testId="pf-photos-section">
        {isNew ? (
          <p className="text-sm text-ink-muted" data-testid="pf-photos-save-first">Save the property first — the photo uploader appears right after.</p>
        ) : (
          existing.data && <ImageManager propertyId={existing.data.propertyId} images={existing.data.images} />
        )}
      </Section>

      <div className="flex justify-end gap-2 pb-8">
        <Link to="/admin/properties" className={buttonVariants({ variant: "outline" })}>Cancel</Link>
        <Button type="submit" disabled={save.isPending} className="bg-maroon hover:bg-maroon-dark" data-testid="admin-save-property-button-bottom">
          {save.isPending ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />} Save Property
        </Button>
      </div>
    </form>
  );
}
