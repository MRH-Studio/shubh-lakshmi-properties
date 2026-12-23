import { useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { Clock, Mail, MapPin, Menu, MessageCircle, Phone } from "lucide-react";
import { SiFacebook, SiInstagram, SiX, SiYoutube } from "@icons-pack/react-simple-icons";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Toaster } from "@/components/ui/sonner";
import { mailHref, mediaUrl, safeExternal, telHref, waHref } from "@/lib/format";
import { useApplyBranding, useSettings } from "@/lib/site";
import type { SiteSettings } from "@/lib/types";
import { DEFAULT_LOGO } from "./ui-helpers";

function PhoneItem({ label, phone, testId }: { label: string; phone: string; testId: string }) {
  const href = telHref(phone);
  if (!phone) return null;
  const inner = (
    <>
      <Phone className="size-3.5 shrink-0" aria-hidden />
      <span>
        {label}: {phone}
      </span>
    </>
  );
  return href ? (
    <a href={href} data-testid={testId} className="inline-flex items-center gap-1.5 hover:text-gold-light transition-colors">
      {inner}
    </a>
  ) : (
    <span data-testid={testId} className="inline-flex items-center gap-1.5">
      {inner}
    </span>
  );
}

function TopBar({ s }: { s: SiteSettings }) {
  const { phoneMain, phoneEmergency, emailPrimary, whatsappGroupUrl } = s.contact;
  const group = safeExternal(whatsappGroupUrl);
  const mail = mailHref(emailPrimary);
  const hasAny = phoneMain || phoneEmergency || mail || group;
  return (
    <div className="bg-maroon text-white text-xs sm:text-sm" data-testid="top-utility-bar">
      {s.branding.promoEnabled && s.branding.promoText && (
        <div className="bg-gold text-[#1E0505] text-center text-xs font-semibold py-1.5 px-4" data-testid="promo-banner">
          {safeExternal(s.branding.promoLink) || s.branding.promoLink.startsWith("/") ? (
            <a href={s.branding.promoLink} className="underline-offset-2 hover:underline">
              {s.branding.promoText}
            </a>
          ) : (
            s.branding.promoText
          )}
        </div>
      )}
      {hasAny && (
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-2 flex items-center justify-between gap-4">
          <div className="flex items-center gap-x-4 gap-y-1 flex-wrap">
            <PhoneItem label="Main" phone={phoneMain} testId="topbar-phone-main" />
            {phoneMain && phoneEmergency && <span className="hidden sm:inline text-white/40">|</span>}
            <PhoneItem label="Emergency" phone={phoneEmergency} testId="topbar-phone-emergency" />
          </div>
          <div className="hidden md:flex items-center gap-4">
            {mail && (
              <a href={mail} className="inline-flex items-center gap-1.5 hover:text-gold-light transition-colors" data-testid="topbar-email">
                <Mail className="size-3.5" aria-hidden /> {emailPrimary}
              </a>
            )}
            {group && (
              <a
                href={group}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full bg-wa/90 px-3 py-0.5 font-semibold hover:bg-wa transition-colors"
                data-testid="topbar-whatsapp-group"
              >
                <MessageCircle className="size-3.5" aria-hidden /> WhatsApp Group
              </a>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function Logo({ s }: { s: SiteSettings }) {
  const name = s.branding.businessName || "Shubh Lakshmi Properties";
  const [first, ...rest] = name.split(" ");
  const main = rest.length > 1 ? `${first} ${rest[0]}` : first;
  const sub = rest.length > 1 ? rest.slice(1).join(" ") : rest.join(" ");
  return (
    <Link to="/" className="flex items-center gap-3 group" data-testid="header-logo-link">
      <img
        src={s.branding.logoImage ? mediaUrl(s.branding.logoImage) : DEFAULT_LOGO}
        alt={`${name} logo`}
        className="size-11 rounded-full object-cover ring-2 ring-gold/60 transition-transform duration-300 group-hover:scale-105"
        data-testid="header-logo-image"
      />
      <span className="leading-tight">
        <span className="block font-heading text-lg sm:text-xl font-bold text-maroon">{main}</span>
        {sub && <span className="block text-[11px] uppercase tracking-[0.2em] text-ink-muted">{sub}</span>}
      </span>
    </Link>
  );
}

function isActive(path: string, loc: { pathname: string; search: string }): boolean {
  const [p, q] = path.split("?");
  if (q) return loc.pathname === p && loc.search.includes(q);
  if (p === "/properties") return loc.pathname === p && !loc.search.includes("type=");
  return loc.pathname === p;
}

function Header({ s }: { s: SiteSettings }) {
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  const group = safeExternal(s.contact.whatsappGroupUrl);
  const call = telHref(s.contact.phoneMain);
  const nav = s.navigation.length ? s.navigation : [];
  const linkCls = (active: boolean) =>
    `relative px-1 py-2 text-[15px] font-medium transition-colors ${
      active ? "text-maroon after:absolute after:inset-x-1 after:-bottom-0.5 after:h-0.5 after:bg-gold" : "text-ink/80 hover:text-maroon"
    }`;
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-white/95 backdrop-blur-md" data-testid="site-header">
      <div className="mx-auto flex h-[72px] max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Logo s={s} />
        <nav className="hidden lg:flex items-center gap-6" aria-label="Main">
          {nav.map((item) => (
            <NavLink
              key={item.path + item.label}
              to={item.path}
              className={() => linkCls(isActive(item.path, loc))}
              data-testid={`nav-link-${item.label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          <Link
            to="/contact"
            className="hidden sm:inline-flex h-10 items-center rounded-md bg-maroon px-5 text-sm font-semibold text-white transition-[background-color,transform] hover:bg-maroon-dark active:scale-[0.98]"
            data-testid="header-enquire-button"
          >
            Enquire Now
          </Link>
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger
              className="lg:hidden inline-flex size-10 items-center justify-center rounded-md border border-line text-maroon hover:bg-cream-deep transition-colors"
              aria-label="Open menu"
              data-testid="mobile-menu-button"
            >
              <Menu className="size-5" />
            </SheetTrigger>
            <SheetContent side="right" className="w-[300px] bg-white p-0" data-testid="mobile-menu-sheet">
              <SheetHeader className="border-b border-line p-5">
                <SheetTitle className="font-heading text-maroon text-xl">{s.branding.businessName}</SheetTitle>
              </SheetHeader>
              <nav className="flex flex-col p-3" aria-label="Mobile">
                {nav.map((item) => (
                  <Link
                    key={item.path + item.label}
                    to={item.path}
                    onClick={() => setOpen(false)}
                    className={`rounded-md px-4 py-3 text-base font-medium transition-colors ${
                      isActive(item.path, loc) ? "bg-cream-deep text-maroon" : "text-ink hover:bg-cream-deep"
                    }`}
                    data-testid={`mobile-nav-link-${item.label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}
                  >
                    {item.label}
                  </Link>
                ))}
              </nav>
              <div className="mt-auto flex flex-col gap-2 border-t border-line p-5">
                {call && (
                  <a href={call} className="inline-flex h-11 items-center justify-center gap-2 rounded-md bg-maroon text-white font-semibold" data-testid="mobile-call-button">
                    <Phone className="size-4" /> Call {s.contact.phoneMain}
                  </a>
                )}
                {group && (
                  <a href={group} target="_blank" rel="noopener noreferrer" className="inline-flex h-11 items-center justify-center gap-2 rounded-md bg-wa text-white font-semibold" data-testid="mobile-whatsapp-group-button">
                    <MessageCircle className="size-4" /> Join WhatsApp Group
                  </a>
                )}
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}

function Footer({ s }: { s: SiteSettings }) {
  const { contact, footer, address, social } = s;
  const mail = mailHref(contact.emailPrimary);
  const socials = [
    { key: "facebook", url: safeExternal(social.facebook), Icon: SiFacebook },
    { key: "instagram", url: safeExternal(social.instagram), Icon: SiInstagram },
    { key: "twitter", url: safeExternal(social.twitter), Icon: SiX },
    { key: "youtube", url: safeExternal(social.youtube), Icon: SiYoutube },
  ].filter((x) => x.url);
  const addressText = [address.line1, address.line2, address.city, address.state, address.postalCode].filter(Boolean).join(", ");
  const quick = s.navigation.length ? s.navigation : [];
  return (
    <footer className="bg-maroon-dark text-white border-t-4 border-gold" data-testid="site-footer">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-16 pb-8">
        <div className="grid gap-12 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1.2fr]">
          <div>
            <h3 className="font-heading text-2xl font-bold text-gold" data-testid="footer-business-name">{s.branding.businessName}</h3>
            <p className="mt-4 max-w-sm leading-relaxed text-white/80" data-testid="footer-about-text">{footer.aboutText}</p>
            {socials.length > 0 && (
              <div className="mt-6 flex gap-3">
                {socials.map(({ key, url, Icon }) => (
                  <a key={key} href={url!} target="_blank" rel="noopener noreferrer" aria-label={key} className="inline-flex size-10 items-center justify-center rounded-full bg-white/10 hover:bg-gold hover:text-maroon-dark transition-colors" data-testid={`footer-social-${key}`}>
                    <Icon size={16} />
                  </a>
                ))}
              </div>
            )}
          </div>
          <div>
            <h4 className="font-heading text-lg font-semibold text-gold">{footer.quickLinksTitle}</h4>
            <ul className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2.5 sm:grid-cols-1">
              {quick.map((l) => (
                <li key={l.path + l.label}>
                  <Link to={l.path} className="text-white/80 hover:text-gold-light transition-colors" data-testid={`footer-link-${l.label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}>
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h4 className="font-heading text-lg font-semibold text-gold">{footer.contactTitle}</h4>
            <ul className="mt-4 space-y-3 text-white/85">
              {(contact.phoneMain || contact.phoneEmergency) && (
                <li className="flex gap-3">
                  <Phone className="mt-0.5 size-4 shrink-0 text-gold" aria-hidden />
                  <span className="flex flex-col">
                    {contact.phoneMain && (telHref(contact.phoneMain) ? <a href={telHref(contact.phoneMain)!} className="hover:text-gold-light" data-testid="footer-phone-main">Main: {contact.phoneMain}</a> : <span>Main: {contact.phoneMain}</span>)}
                    {contact.phoneEmergency && (telHref(contact.phoneEmergency) ? <a href={telHref(contact.phoneEmergency)!} className="hover:text-gold-light" data-testid="footer-phone-emergency">Emergency: {contact.phoneEmergency}</a> : <span>Emergency: {contact.phoneEmergency}</span>)}
                  </span>
                </li>
              )}
              {mail && (
                <li className="flex gap-3">
                  <Mail className="mt-0.5 size-4 shrink-0 text-gold" aria-hidden />
                  <a href={mail} className="break-all hover:text-gold-light" data-testid="footer-email">{contact.emailPrimary}</a>
                </li>
              )}
              <li className="flex gap-3">
                <MapPin className="mt-0.5 size-4 shrink-0 text-gold" aria-hidden />
                <span data-testid="footer-address">{addressText || address.serviceArea}</span>
              </li>
              {footer.hours.length > 0 && (
                <li className="flex gap-3">
                  <Clock className="mt-0.5 size-4 shrink-0 text-gold" aria-hidden />
                  <span className="flex flex-col" data-testid="footer-hours">
                    {footer.hours.map((h) => <span key={h}>{h}</span>)}
                  </span>
                </li>
              )}
            </ul>
          </div>
        </div>
        <div className="mt-12 border-t border-white/15 pt-6 text-center text-sm text-white/70" data-testid="footer-copyright">
          {footer.copyright}
        </div>
      </div>
    </footer>
  );
}

function FloatingWhatsApp({ s }: { s: SiteSettings }) {
  const href = waHref(s.contact.whatsappNumber, `Hello ${s.branding.businessName}, I'm interested in a property.`) ?? safeExternal(s.contact.whatsappGroupUrl);
  if (!href) return null;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Chat on WhatsApp"
      className="fixed bottom-5 right-5 z-30 inline-flex size-14 items-center justify-center rounded-full bg-wa text-white shadow-xl animate-wa-pulse transition-transform hover:scale-105"
      data-testid="floating-whatsapp-button"
    >
      <MessageCircle className="size-7" />
    </a>
  );
}

export default function SiteLayout() {
  const s = useSettings();
  useApplyBranding(s);
  return (
    <div className="flex min-h-screen flex-col bg-cream">
      <TopBar s={s} />
      <Header s={s} />
      <main className="flex-1">
        <Outlet />
      </main>
      <Footer s={s} />
      <FloatingWhatsApp s={s} />
      <Toaster richColors />
    </div>
  );
}
