"""Website settings, categories and enquiries — Pydantic v2 models.

These are the backend half of the typed-fetch boundary: each model here has a
hand-written TS mirror in frontend/src/lib/types.ts. Keep them in sync.
"""

from __future__ import annotations

import re
from datetime import datetime, timezone
from typing import List, Literal

from pydantic import BaseModel, Field, field_validator, model_validator

PHONE_RE = re.compile(r"^[0-9+()\-\s]{0,24}$")
HEX_COLOR_RE = re.compile(r"^#[0-9a-fA-F]{6}$")
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
SLUG_RE = re.compile(r"^[a-z0-9][a-z0-9-]{1,39}$")


def _clean_phone(v: str) -> str:
    v = v.strip()
    if v and not PHONE_RE.match(v):
        raise ValueError("invalid phone number — use digits, spaces, +, - or () only")
    return v


def _clean_url(v: str) -> str:
    v = v.strip()
    if v and not re.match(r"^https?://", v):
        raise ValueError("must be an http(s) URL")
    return v


def _clean_optional_email(v: str) -> str:
    v = v.strip().lower()
    if v and not EMAIL_RE.match(v):
        raise ValueError("invalid email address")
    return v


class SocialLinks(BaseModel):
    facebook: str = ""
    instagram: str = ""
    twitter: str = ""
    youtube: str = ""
    linkedin: str = ""

    @field_validator("*", mode="before")
    @classmethod
    def urls(cls, v: str) -> str:
        return _clean_url(str(v or ""))


class ContactInfo(BaseModel):
    phoneMain: str = ""
    phoneEmergency: str = ""
    phoneAlternates: List[str] = Field(default_factory=list, max_length=6)
    emailPrimary: str = ""
    emailContact: str = ""
    whatsappNumber: str = ""
    whatsappGroupUrl: str = ""

    @field_validator("phoneMain", "phoneEmergency", "whatsappNumber", mode="before")
    @classmethod
    def phones(cls, v: str) -> str:
        return _clean_phone(str(v or ""))

    @field_validator("phoneAlternates", mode="before")
    @classmethod
    def alt_phones(cls, v: List[str]) -> List[str]:
        return [_clean_phone(str(p or "")) for p in (v or [])]

    @field_validator("emailPrimary", "emailContact", mode="before")
    @classmethod
    def emails(cls, v: str) -> str:
        return _clean_optional_email(str(v or ""))

    @field_validator("whatsappGroupUrl", mode="before")
    @classmethod
    def group_url(cls, v: str) -> str:
        return _clean_url(str(v or ""))


class AddressInfo(BaseModel):
    line1: str = Field("", max_length=200)
    line2: str = Field("", max_length=200)
    city: str = Field("", max_length=80)
    state: str = Field("", max_length=80)
    postalCode: str = Field("", max_length=12)
    country: str = Field("India", max_length=80)
    mapLink: str = ""
    mapEmbed: str = ""
    serviceArea: str = Field("", max_length=300)

    @field_validator("mapLink", "mapEmbed", mode="before")
    @classmethod
    def urls(cls, v: str) -> str:
        return _clean_url(str(v or ""))


class HeroSettings(BaseModel):
    title: str = Field("Find Your Dream Property", max_length=120)
    subtitle: str = Field("", max_length=300)
    images: List[str] = Field(default_factory=list, max_length=5)
    ctaText: str = Field("Browse Properties", max_length=60)
    ctaLink: str = "/properties"
    secondaryCtaText: str = Field("Contact Us", max_length=60)
    secondaryCtaLink: str = "/contact"


class HomeContent(BaseModel):
    categoriesTitle: str = Field("Browse by Property Type", max_length=120)
    categoriesSubtitle: str = Field("", max_length=300)
    featuredTitle: str = Field("Featured Properties", max_length=120)
    featuredSubtitle: str = Field("", max_length=300)
    ctaTitle: str = Field("Ready to Find Your Perfect Property?", max_length=160)
    ctaDescription: str = Field("", max_length=400)
    ctaPrimaryText: str = Field("Browse Properties", max_length=60)
    ctaPrimaryLink: str = "/properties"
    ctaSecondaryText: str = Field("Contact Us", max_length=60)
    ctaSecondaryLink: str = "/contact"
    whatsappTitle: str = Field("Join our Official WhatsApp Property Group", max_length=120)
    whatsappSubtitle: str = Field("Get instant updates & deals", max_length=200)
    whatsappButtonText: str = Field("Join Now", max_length=40)


class ContactPageContent(BaseModel):
    title: str = Field("Contact Us", max_length=120)
    subtitle: str = Field("", max_length=400)
    getInTouchTitle: str = Field("Get In Touch", max_length=120)
    formTitle: str = Field("Send Us a Message", max_length=120)
    successMessage: str = Field(
        "Thank you! Your message has been sent. We will get back to you shortly.", max_length=300
    )
    showMap: bool = True
    mapEmbed: str = ""

    @field_validator("mapEmbed", mode="before")
    @classmethod
    def url(cls, v: str) -> str:
        return _clean_url(str(v or ""))


class FooterContent(BaseModel):
    aboutText: str = Field("", max_length=500)
    quickLinksTitle: str = Field("Quick Links", max_length=60)
    contactTitle: str = Field("Contact Us", max_length=60)
    locationsTitle: str = Field("Prime Locations", max_length=60)
    locations: List[str] = Field(default_factory=list, max_length=10)
    copyright: str = Field("", max_length=200)
    hours: List[str] = Field(default_factory=list, max_length=7)


class SeoSettings(BaseModel):
    defaultTitle: str = Field("Shubh Lakshmi Properties", max_length=120)
    defaultDescription: str = Field("", max_length=300)
    ogImage: str = ""


class ThemeSettings(BaseModel):
    primary: str = "#8B0000"
    secondary: str = "#D4AF37"
    accent: str = "#22C55E"
    background: str = "#FDFBF7"

    @field_validator("primary", "secondary", "accent", "background", mode="before")
    @classmethod
    def hex_colors(cls, v: str) -> str:
        v = str(v or "").strip()
        if not HEX_COLOR_RE.match(v):
            raise ValueError("must be a hex color like #8B0000")
        return v.upper() if v.lower() != v else v


class NavItem(BaseModel):
    label: str = Field(min_length=1, max_length=40)
    path: str = Field(min_length=1, max_length=200)


class Branding(BaseModel):
    businessName: str = Field("Shubh Lakshmi Properties", min_length=1, max_length=120)
    websiteTitle: str = Field("Shubh Lakshmi Properties", max_length=120)
    tagline: str = Field("", max_length=200)
    logoImage: str = ""
    faviconImage: str = ""
    promoEnabled: bool = False
    promoText: str = Field("", max_length=200)
    promoLink: str = Field("", max_length=300)


class SiteSettings(BaseModel):
    key: Literal["site"] = "site"
    branding: Branding = Branding()
    contact: ContactInfo = ContactInfo()
    address: AddressInfo = AddressInfo()
    hero: HeroSettings = HeroSettings()
    home: HomeContent = HomeContent()
    contactPage: ContactPageContent = ContactPageContent()
    footer: FooterContent = FooterContent()
    seo: SeoSettings = SeoSettings()
    theme: ThemeSettings = ThemeSettings()
    navigation: List[NavItem] = Field(default_factory=list, max_length=12)
    social: SocialLinks = SocialLinks()
    updatedAt: datetime | None = None


SETTINGS_SECTIONS: dict[str, type[BaseModel]] = {
    "branding": Branding,
    "contact": ContactInfo,
    "address": AddressInfo,
    "hero": HeroSettings,
    "home": HomeContent,
    "contactPage": ContactPageContent,
    "footer": FooterContent,
    "seo": SeoSettings,
    "theme": ThemeSettings,
    "social": SocialLinks,
}


class Category(BaseModel):
    id: str
    name: str = Field(min_length=2, max_length=60)
    slug: str
    kind: Literal["building", "plot", "commercial"] = "building"
    icon: str = Field("Home", max_length=40)
    description: str = Field("", max_length=300)
    imageUrl: str = ""
    displayOrder: int = 0
    active: bool = True

    @field_validator("slug", mode="before")
    @classmethod
    def slug_ok(cls, v: str) -> str:
        v = str(v or "").strip().lower()
        if not SLUG_RE.match(v):
            raise ValueError("slug must be 2-40 chars: lowercase letters, digits, hyphens")
        return v


class CategoryIn(BaseModel):
    name: str = Field(min_length=2, max_length=60)
    slug: str
    kind: Literal["building", "plot", "commercial"] = "building"
    icon: str = Field("Home", max_length=40)
    description: str = Field("", max_length=300)
    imageUrl: str = ""
    displayOrder: int = 0
    active: bool = True

    @field_validator("slug", mode="before")
    @classmethod
    def slug_ok(cls, v: str) -> str:
        v = str(v or "").strip().lower()
        if not SLUG_RE.match(v):
            raise ValueError("slug must be 2-40 chars: lowercase letters, digits, hyphens")
        return v


class EnquiryIn(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    phone: str
    email: str = ""
    message: str = Field(min_length=5, max_length=2000)
    propertyId: str = Field("", max_length=40, pattern=r"^[A-Za-z0-9\-]{0,40}$")
    source: Literal["contact", "property"] = "contact"
    website: str = Field("", max_length=200)  # honeypot — must stay empty

    @field_validator("phone", mode="before")
    @classmethod
    def phone_ok(cls, v: str) -> str:
        v = str(v or "").strip()
        if not re.match(r"^[0-9+()\-\s]{7,20}$", v):
            raise ValueError("enter a valid phone number")
        return v

    @field_validator("email", mode="before")
    @classmethod
    def email_ok(cls, v: str) -> str:
        return _clean_optional_email(str(v or ""))


class Enquiry(BaseModel):
    id: str
    name: str
    email: str = ""
    phone: str
    message: str
    propertyId: str = ""
    propertyName: str = ""
    source: str = "contact"
    read: bool = False
    createdAt: datetime


def utcnow() -> datetime:
    return datetime.now(timezone.utc)
