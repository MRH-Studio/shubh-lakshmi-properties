import { useEffect, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Loader2, Plus, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { apiGet, apiPut } from "@/lib/api";
import { errorMessage } from "@/lib/format";
import { queryClient } from "@/lib/queryClient";
import type { SiteSettings } from "@/lib/types";
import { Field, ImageSlot, inputCls, PageHeader, Section } from "@/components/admin/shared";

type Sec = Exclude<keyof SiteSettings, "key" | "updatedAt" | "navigation">;

const PHONE_RE = /^[0-9+()\-\s]{0,24}$/;
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const URL_RE = /^https?:\/\//;
const HEX_RE = /^#[0-9a-fA-F]{6}$/;

function validate(s: SiteSettings): string[] {
  const e: string[] = [];
  const c = s.contact;
  for (const [k, v] of [["Main phone", c.phoneMain], ["Emergency phone", c.phoneEmergency], ["WhatsApp number", c.whatsappNumber], ...c.phoneAlternates.map((p) => ["Alternate phone", p])] as [string, string][]) {
    if (v && !PHONE_RE.test(v)) e.push(`${k}: invalid phone number`);
  }
  for (const [k, v] of [["Main business email", c.emailPrimary], ["Contact email", c.emailContact]] as const) if (v && !EMAIL_RE.test(v)) e.push(`${k}: invalid email`);
  const urls: [string, string][] = [["WhatsApp group URL", c.whatsappGroupUrl], ["Google Maps link", s.address.mapLink], ["Map embed URL", s.address.mapEmbed], ["Contact map embed", s.contactPage.mapEmbed], ...Object.entries(s.social).map(([k, v]) => [`${k} link`, v] as [string, string])];
  for (const [k, v] of urls) if (v && !URL_RE.test(v)) e.push(`${k}: must start with https://`);
  for (const [k, v] of Object.entries(s.theme)) if (!HEX_RE.test(v)) e.push(`Color ${k}: use a hex value like #8B0000`);
  if (!s.branding.businessName.trim()) e.push("Business name is required");
  s.navigation.forEach((n, i) => { if (!n.label.trim() || !n.path.trim()) e.push(`Navigation item ${i + 1}: label and link are required`); });
  return e;
}

export default function AdminSettings() {
  const q = useQuery({ queryKey: ["admin-settings"], queryFn: () => apiGet<SiteSettings>("/admin/settings") });
  const [s, setS] = useState<SiteSettings | null>(null);
  const [dirty, setDirty] = useState(false);
  useEffect(() => {
    if (q.data && !dirty) setS(q.data);
  }, [q.data, dirty]);

  const save = useMutation({
    mutationFn: (body: SiteSettings) => {
      const { key: _k, updatedAt: _u, ...rest } = body;
      return apiPut<SiteSettings>("/admin/settings", rest);
    },
    onSuccess: (data) => {
      queryClient.setQueryData(["admin-settings"], data);
      queryClient.setQueryData(["settings"], data);
      setS(data);
      setDirty(false);
      toast.success("Website settings saved — changes are live");
    },
    onError: (e) => toast.error(errorMessage(e, "Could not save settings")),
  });

  if (q.isPending || !s) return <div className="flex justify-center py-20"><Loader2 className="size-6 animate-spin text-maroon" /></div>;

  function up<S extends Sec>(sec: S, key: keyof SiteSettings[S], value: unknown) {
    setS((cur) => (cur ? { ...cur, [sec]: { ...cur[sec], [key]: value } } : cur));
    setDirty(true);
  }
  const text = <S extends Sec>(sec: S, key: keyof SiteSettings[S] & string, label: string, opts: { hint?: string; type?: string; multiline?: boolean; placeholder?: string; className?: string } = {}) => {
    const id = `set-${sec}-${key}`;
    const value = String((s[sec] as unknown as Record<string, unknown>)[key] ?? "");
    return (
      <Field label={label} htmlFor={id} hint={opts.hint} className={opts.className}>
        {opts.multiline ? (
          <textarea id={id} rows={3} value={value} onChange={(e) => up(sec, key, e.target.value)} className={`${inputCls} h-auto py-2`} placeholder={opts.placeholder} data-testid={`${id}-input`} />
        ) : (
          <input id={id} type={opts.type ?? "text"} value={value} onChange={(e) => up(sec, key, e.target.value)} className={inputCls} placeholder={opts.placeholder} data-testid={`${id}-input`} />
        )}
      </Field>
    );
  };
  const list = <S extends Sec>(sec: S, key: keyof SiteSettings[S] & string, label: string, hint: string) => {
    const id = `set-${sec}-${key}`;
    const arr = (s[sec] as unknown as Record<string, string[]>)[key] ?? [];
    return (
      <Field label={label} htmlFor={id} hint={hint}>
        <textarea id={id} rows={3} value={arr.join("\n")} onChange={(e) => up(sec, key, e.target.value.split("\n").map((x) => x.trimStart()).slice(0, 10))} onBlur={() => up(sec, key, arr.map((x) => x.trim()).filter(Boolean))} className={`${inputCls} h-auto py-2`} data-testid={`${id}-input`} />
      </Field>
    );
  };

  function submit() {
    if (!s) return;
    const errs = validate(s);
    if (errs.length) {
      toast.error(errs[0]);
      return;
    }
    save.mutate(s);
  }
  const nav = s.navigation;
  const setNav = (n: SiteSettings["navigation"]) => {
    setS({ ...s, navigation: n });
    setDirty(true);
  };

  return (
    <>
      <PageHeader
        title="Website Settings"
        description="Everything here updates the public website immediately after saving."
        actions={
          <>
            <Button variant="outline" disabled={!dirty} onClick={() => { setDirty(false); setS(q.data ?? s); }} data-testid="admin-cancel-settings-button">Cancel changes</Button>
            <Button className="bg-maroon hover:bg-maroon-dark" disabled={save.isPending || !dirty} onClick={submit} data-testid="admin-save-settings-button">
              {save.isPending ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />} Save settings
            </Button>
          </>
        }
      />
      {dirty && <p className="mb-4 rounded-md border border-gold bg-gold/10 px-3 py-2 text-sm" data-testid="settings-unsaved-notice">You have unsaved changes.</p>}
      <Tabs defaultValue="business">
        <TabsList className="mb-5 flex h-auto w-full flex-wrap justify-start gap-1">
          {[["business", "Business & Contact"], ["home", "Homepage"], ["contact", "Contact Page"], ["footer", "Footer & Social"], ["brand", "Branding & SEO"], ["nav", "Navigation"]].map(([v, l]) => (
            <TabsTrigger key={v} value={v} data-testid={`settings-tab-${v}`}>{l}</TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="business" className="space-y-5">
          <Section title="Business">
            <div className="grid gap-4 sm:grid-cols-2">
              {text("branding", "businessName", "Business name")}
              {text("branding", "tagline", "Tagline")}
            </div>
          </Section>
          <Section title="Phone & email" description="Empty fields are hidden on the website (no broken call links).">
            <div className="grid gap-4 sm:grid-cols-2">
              {text("contact", "phoneMain", "Main phone number", { type: "tel", placeholder: "+91 98765 43210" })}
              {text("contact", "phoneEmergency", "Emergency phone number", { type: "tel" })}
              {list("contact", "phoneAlternates", "Alternate phone numbers", "One number per line")}
              {text("contact", "whatsappNumber", "WhatsApp number", { type: "tel", hint: "Include country code — used for 'Chat on WhatsApp'" })}
              {text("contact", "emailPrimary", "Main business email", { type: "email", hint: "Shown on the website; new enquiries are emailed here" })}
              {text("contact", "emailContact", "Contact page email", { type: "email", hint: "Optional — defaults to the main email" })}
              {text("contact", "whatsappGroupUrl", "WhatsApp group invite link", { placeholder: "https://chat.whatsapp.com/…", className: "sm:col-span-2" })}
            </div>
          </Section>
          <Section title="Address & location">
            <div className="grid gap-4 sm:grid-cols-2">
              {text("address", "line1", "Address line 1")}
              {text("address", "line2", "Address line 2")}
              {text("address", "city", "City")}
              {text("address", "state", "State")}
              {text("address", "postalCode", "Postal code")}
              {text("address", "country", "Country")}
              {text("address", "serviceArea", "Service area text", { className: "sm:col-span-2" })}
              {text("address", "mapLink", "Google Maps link", { placeholder: "https://maps.app.goo.gl/…" })}
              {text("address", "mapEmbed", "Google Maps embed URL", { hint: "From Google Maps → Share → Embed a map → the src URL" })}
            </div>
          </Section>
        </TabsContent>

        <TabsContent value="home" className="space-y-5">
          <Section title="Hero section">
            <div className="grid gap-4 sm:grid-cols-2">
              {text("hero", "title", "Hero title", { className: "sm:col-span-2" })}
              {text("hero", "subtitle", "Hero description", { multiline: true, className: "sm:col-span-2" })}
            </div>
            <div className="mt-4 max-w-md">
              <p className="mb-1.5 text-sm font-medium">Hero background image</p>
              <ImageSlot value={s.hero.images[0] ?? ""} onChange={(v) => up("hero", "images", v ? [v] : [])} category="content" label="Hero image" testId="settings-hero-image" />
            </div>
          </Section>
          <Section title="WhatsApp group card">
            <div className="grid gap-4 sm:grid-cols-3">
              {text("home", "whatsappSubtitle", "Small text")}
              {text("home", "whatsappTitle", "Title")}
              {text("home", "whatsappButtonText", "Button text")}
            </div>
          </Section>
          <Section title="Sections">
            <div className="grid gap-4 sm:grid-cols-2">
              {text("home", "categoriesTitle", "Categories heading")}
              {text("home", "categoriesSubtitle", "Categories subheading")}
              {text("home", "featuredTitle", "Featured heading")}
              {text("home", "featuredSubtitle", "Featured subheading")}
            </div>
          </Section>
          <Section title="Call-to-action banner">
            <div className="grid gap-4 sm:grid-cols-2">
              {text("home", "ctaTitle", "Title", { className: "sm:col-span-2" })}
              {text("home", "ctaDescription", "Description", { multiline: true, className: "sm:col-span-2" })}
              {text("home", "ctaPrimaryText", "Primary button text")}
              {text("home", "ctaPrimaryLink", "Primary button link", { hint: "/properties or https://…" })}
              {text("home", "ctaSecondaryText", "Secondary button text")}
              {text("home", "ctaSecondaryLink", "Secondary button link")}
            </div>
          </Section>
          <Section title="Promotional banner" description="A thin gold strip shown above the header on every page.">
            <label className="mb-4 flex items-center gap-2 text-sm"><Checkbox checked={s.branding.promoEnabled} onCheckedChange={(v) => up("branding", "promoEnabled", !!v)} data-testid="settings-promo-enabled-checkbox" /> Show promotional banner</label>
            <div className="grid gap-4 sm:grid-cols-2">
              {text("branding", "promoText", "Banner message")}
              {text("branding", "promoLink", "Banner link (optional)")}
            </div>
          </Section>
        </TabsContent>

        <TabsContent value="contact" className="space-y-5">
          <Section title="Contact page">
            <div className="grid gap-4 sm:grid-cols-2">
              {text("contactPage", "title", "Page title")}
              {text("contactPage", "getInTouchTitle", "Contact details heading")}
              {text("contactPage", "subtitle", "Intro text", { multiline: true, className: "sm:col-span-2" })}
              {text("contactPage", "formTitle", "Form heading")}
              {text("contactPage", "successMessage", "Message after sending")}
              {text("contactPage", "mapEmbed", "Map embed URL (overrides address map)", { className: "sm:col-span-2" })}
            </div>
            <label className="mt-4 flex items-center gap-2 text-sm"><Checkbox checked={s.contactPage.showMap} onCheckedChange={(v) => up("contactPage", "showMap", !!v)} data-testid="settings-show-map-checkbox" /> Show map on contact page</label>
          </Section>
        </TabsContent>

        <TabsContent value="footer" className="space-y-5">
          <Section title="Footer">
            <div className="grid gap-4 sm:grid-cols-2">
              {text("footer", "aboutText", "About text", { multiline: true, className: "sm:col-span-2" })}
              {text("footer", "quickLinksTitle", "Quick links heading")}
              {text("footer", "contactTitle", "Contact heading")}
              {list("footer", "hours", "Business hours", "One line each, e.g. Mon – Sat: 9:30 AM – 7:00 PM")}
              {text("footer", "copyright", "Copyright text")}
            </div>
          </Section>
          <Section title="Social media links" description="Leave blank to hide an icon.">
            <div className="grid gap-4 sm:grid-cols-2">
              {text("social", "facebook", "Facebook")}
              {text("social", "instagram", "Instagram")}
              {text("social", "twitter", "X / Twitter")}
              {text("social", "youtube", "YouTube")}
              {text("social", "linkedin", "LinkedIn")}
            </div>
          </Section>
        </TabsContent>

        <TabsContent value="brand" className="space-y-5">
          <Section title="Logo & favicon">
            <div className="grid gap-6 sm:grid-cols-3">
              <div><p className="mb-1.5 text-sm font-medium">Website logo</p><ImageSlot value={s.branding.logoImage} onChange={(v) => up("branding", "logoImage", v)} category="branding" label="Logo" testId="settings-logo" aspect="aspect-square" /></div>
              <div><p className="mb-1.5 text-sm font-medium">Favicon</p><ImageSlot value={s.branding.faviconImage} onChange={(v) => up("branding", "faviconImage", v)} category="branding" label="Favicon" testId="settings-favicon" aspect="aspect-square" /></div>
              <div><p className="mb-1.5 text-sm font-medium">Social share (Open Graph) image</p><ImageSlot value={s.seo.ogImage} onChange={(v) => up("seo", "ogImage", v)} category="branding" label="Share image" testId="settings-og-image" /></div>
            </div>
          </Section>
          <Section title="Brand colors">
            <div className="grid gap-4 sm:grid-cols-4">
              {(["primary", "secondary", "accent", "background"] as const).map((k) => (
                <Field key={k} label={{ primary: "Primary (maroon)", secondary: "Secondary (gold)", accent: "WhatsApp / accent", background: "Page background" }[k]} htmlFor={`color-${k}`}>
                  <div className="flex gap-2">
                    <input type="color" value={HEX_RE.test(s.theme[k]) ? s.theme[k] : "#000000"} onChange={(e) => up("theme", k, e.target.value)} className="h-10 w-12 cursor-pointer rounded border border-input" aria-label={`${k} color picker`} data-testid={`settings-color-${k}-picker`} />
                    <input id={`color-${k}`} value={s.theme[k]} onChange={(e) => up("theme", k, e.target.value)} className={inputCls} data-testid={`settings-color-${k}-input`} />
                  </div>
                </Field>
              ))}
            </div>
          </Section>
          <Section title="SEO">
            <div className="grid gap-4">
              {text("branding", "websiteTitle", "Website title (used in page titles)")}
              {text("seo", "defaultTitle", "Homepage SEO title")}
              {text("seo", "defaultDescription", "Meta description", { multiline: true, hint: "About 150 characters shown in Google results" })}
            </div>
          </Section>
        </TabsContent>

        <TabsContent value="nav">
          <Section title="Header navigation" description="Labels and links in the header and footer quick links.">
            <ul className="space-y-2" data-testid="settings-nav-list">
              {nav.map((n, i) => (
                <li key={i} className="grid gap-2 sm:grid-cols-[1fr_1.5fr_auto]">
                  <input value={n.label} onChange={(e) => setNav(nav.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} placeholder="Label" className={inputCls} aria-label="Label" data-testid={`settings-nav-label-${i}`} />
                  <input value={n.path} onChange={(e) => setNav(nav.map((x, j) => (j === i ? { ...x, path: e.target.value } : x)))} placeholder="/properties?type=house" className={inputCls} aria-label="Link" data-testid={`settings-nav-path-${i}`} />
                  <div className="flex gap-1">
                    <Button type="button" size="icon-sm" variant="outline" disabled={i === 0} onClick={() => { const c = [...nav]; [c[i - 1], c[i]] = [c[i], c[i - 1]]; setNav(c); }} aria-label="Move up"><ArrowUp className="size-3.5" /></Button>
                    <Button type="button" size="icon-sm" variant="outline" disabled={i === nav.length - 1} onClick={() => { const c = [...nav]; [c[i + 1], c[i]] = [c[i], c[i + 1]]; setNav(c); }} aria-label="Move down"><ArrowDown className="size-3.5" /></Button>
                    <Button type="button" size="icon-sm" variant="ghost" className="text-destructive" onClick={() => setNav(nav.filter((_, j) => j !== i))} aria-label="Remove" data-testid={`settings-nav-remove-${i}`}><Trash2 className="size-3.5" /></Button>
                  </div>
                </li>
              ))}
            </ul>
            <Button type="button" variant="outline" className="mt-3" disabled={nav.length >= 12} onClick={() => setNav([...nav, { label: "", path: "/" }])} data-testid="settings-nav-add"><Plus className="size-4" /> Add link</Button>
          </Section>
        </TabsContent>
      </Tabs>
    </>
  );
}
