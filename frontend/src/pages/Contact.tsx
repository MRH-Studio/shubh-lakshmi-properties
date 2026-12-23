import { Clock, Mail, MapPin, MessageCircle, Phone } from "lucide-react";
import { SiFacebook, SiInstagram, SiX, SiYoutube } from "@icons-pack/react-simple-icons";
import { mailHref, safeExternal, telHref, waHref } from "@/lib/format";
import { usePageMeta, useSettings } from "@/lib/site";
import EnquiryForm from "@/components/site/EnquiryForm";

export default function Contact() {
  const s = useSettings();
  const { contact, contactPage, address, social, footer } = s;
  usePageMeta(s, contactPage.title, contactPage.subtitle);
  const call = telHref(contact.phoneMain) ?? telHref(contact.phoneEmergency);
  const wa = waHref(contact.whatsappNumber, `Hello ${s.branding.businessName}, I have a property enquiry.`);
  const group = safeExternal(contact.whatsappGroupUrl);
  const email = contact.emailContact || contact.emailPrimary;
  const mail = mailHref(email);
  const addressText = [address.line1, address.line2, address.city, address.state, address.postalCode, address.country].filter(Boolean).join(", ");
  const mapEmbed = safeExternal(contactPage.mapEmbed || address.mapEmbed);
  const mapLink = safeExternal(address.mapLink);
  const socials = [
    { key: "facebook", url: safeExternal(social.facebook), Icon: SiFacebook },
    { key: "instagram", url: safeExternal(social.instagram), Icon: SiInstagram },
    { key: "twitter", url: safeExternal(social.twitter), Icon: SiX },
    { key: "youtube", url: safeExternal(social.youtube), Icon: SiYoutube },
  ].filter((x) => x.url);
  const phones = [
    contact.phoneMain && { label: "Main", v: contact.phoneMain },
    contact.phoneEmergency && { label: "Emergency", v: contact.phoneEmergency },
    ...contact.phoneAlternates.filter(Boolean).map((v) => ({ label: "Alternate", v })),
  ].filter(Boolean) as { label: string; v: string }[];

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
      <div className="max-w-2xl">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-gold-dark">We're here to help</p>
        <h1 className="mt-2 font-heading text-4xl font-bold text-maroon sm:text-5xl" data-testid="contact-title">{contactPage.title}</h1>
        <p className="mt-4 text-ink-muted" data-testid="contact-subtitle">{contactPage.subtitle}</p>
      </div>

      <div className="mt-10 grid gap-6 lg:grid-cols-[1fr_1.15fr] lg:gap-8">
        <section className="rounded-xl border border-line bg-white p-6 shadow-sm sm:p-8" data-testid="contact-info-card">
          <h2 className="font-heading text-2xl font-bold text-ink">{contactPage.getInTouchTitle}</h2>
          <ul className="mt-6 space-y-6">
            {phones.length > 0 && (
              <li className="flex gap-4">
                <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg bg-maroon/10 text-maroon"><Phone className="size-5" aria-hidden /></span>
                <div>
                  <h3 className="font-heading font-semibold">Phone Numbers</h3>
                  {phones.map((ph, i) => {
                    const href = telHref(ph.v);
                    return href ? (
                      <a key={i} href={href} className="block text-ink-muted hover:text-maroon" data-testid={`contact-phone-${i}`}>{ph.label}: {ph.v}</a>
                    ) : (
                      <p key={i} className="text-ink-muted">{ph.label}: {ph.v}</p>
                    );
                  })}
                  {call && (
                    <a href={call} className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-md bg-maroon px-4 text-sm font-semibold text-white hover:bg-maroon-dark transition-colors" data-testid="contact-call-now-button">
                      <Phone className="size-3.5" aria-hidden /> Call Now
                    </a>
                  )}
                </div>
              </li>
            )}
            {(wa || group) && (
              <li className="flex gap-4">
                <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg bg-wa/15 text-wa-dark"><MessageCircle className="size-5" aria-hidden /></span>
                <div>
                  <h3 className="font-heading font-semibold">WhatsApp</h3>
                  {contact.whatsappNumber && <p className="text-ink-muted">{contact.whatsappNumber}</p>}
                  <div className="mt-3 flex flex-wrap gap-2">
                    {wa && (
                      <a href={wa} target="_blank" rel="noopener noreferrer" className="inline-flex h-9 items-center gap-1.5 rounded-md bg-wa px-4 text-sm font-semibold text-white hover:bg-wa-dark transition-colors" data-testid="contact-whatsapp-chat-button">
                        <MessageCircle className="size-3.5" aria-hidden /> Chat on WhatsApp
                      </a>
                    )}
                    {group && (
                      <a href={group} target="_blank" rel="noopener noreferrer" className="inline-flex h-9 items-center gap-1.5 rounded-md border border-wa px-4 text-sm font-semibold text-wa-dark hover:bg-wa/10 transition-colors" data-testid="contact-whatsapp-group-button">
                        Join Property Group
                      </a>
                    )}
                  </div>
                </div>
              </li>
            )}
            {mail && (
              <li className="flex gap-4">
                <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg bg-gold/15 text-gold-dark"><Mail className="size-5" aria-hidden /></span>
                <div>
                  <h3 className="font-heading font-semibold">Email</h3>
                  <a href={mail} className="break-all text-ink-muted hover:text-maroon" data-testid="contact-email-link">{email}</a>
                </div>
              </li>
            )}
            <li className="flex gap-4">
              <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg bg-gold/15 text-gold-dark"><MapPin className="size-5" aria-hidden /></span>
              <div>
                <h3 className="font-heading font-semibold">{addressText ? "Office Address" : "Service Area"}</h3>
                <p className="text-ink-muted" data-testid="contact-address">{addressText || address.serviceArea}</p>
                {addressText && address.serviceArea && <p className="mt-1 text-sm text-ink-muted">{address.serviceArea}</p>}
                {mapLink && <a href={mapLink} target="_blank" rel="noopener noreferrer" className="mt-1 inline-block text-sm font-semibold text-maroon hover:underline" data-testid="contact-map-link">Open in Google Maps</a>}
              </div>
            </li>
            {footer.hours.length > 0 && (
              <li className="flex gap-4">
                <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg bg-gold/15 text-gold-dark"><Clock className="size-5" aria-hidden /></span>
                <div>
                  <h3 className="font-heading font-semibold">Office Hours</h3>
                  {footer.hours.map((h) => <p key={h} className="text-ink-muted">{h}</p>)}
                </div>
              </li>
            )}
          </ul>
          {socials.length > 0 && (
            <div className="mt-8 border-t border-line pt-6">
              <h3 className="font-heading font-semibold">Follow Us</h3>
              <div className="mt-3 flex gap-3">
                {socials.map(({ key, url, Icon }) => (
                  <a key={key} href={url!} target="_blank" rel="noopener noreferrer" aria-label={key} className="inline-flex size-10 items-center justify-center rounded-full bg-cream-deep text-maroon hover:bg-maroon hover:text-white transition-colors" data-testid={`contact-social-${key}`}>
                    <Icon size={16} />
                  </a>
                ))}
              </div>
            </div>
          )}
        </section>

        <section className="rounded-xl border border-line bg-white p-6 shadow-sm sm:p-8" data-testid="contact-form-card">
          <h2 className="mb-6 font-heading text-2xl font-bold text-ink">{contactPage.formTitle}</h2>
          <EnquiryForm source="contact" successMessage={contactPage.successMessage} testIdPrefix="contact" />
        </section>
      </div>

      {contactPage.showMap && mapEmbed && (
        <div className="mt-8 overflow-hidden rounded-xl border border-line bg-white">
          <iframe title="Office location map" src={mapEmbed} className="h-80 w-full" loading="lazy" referrerPolicy="no-referrer-when-downgrade" data-testid="contact-map-embed" />
        </div>
      )}
    </div>
  );
}
