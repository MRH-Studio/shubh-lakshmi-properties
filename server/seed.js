import bcrypt from "bcryptjs";
import { Admin, Category, Settings } from "./models.js";
import { config } from "./config.js";

export const defaultSettings = {
  businessName: "Shubh Lakshmi Properties",
  websiteTitle: "Shubh Lakshmi Properties",
  logoPath: "",
  faviconPath: "",
  mainPhone: "",
  emergencyPhone: "",
  alternatePhones: "",
  mainEmail: "",
  contactEmail: "",
  whatsappNumber: "",
  whatsappGroupUrl: "https://chat.whatsapp.com/GQWe0iAAVHN74BXEpDPC48?mode=gi_c",
  address: "",
  mapLink: "",
  operatingHours: "",
  socialLinks: "",
  heroTitle: "Find Your Dream Property",
  heroDescription:
    "Bringing prosperity and success to your real estate journey with trusted properties across the globe",
  heroImagePath: "",
  promotionalMessage: "Get instant updates & deals",
  ctaText: "Browse Properties",
  ctaLink: "/properties",
  navHomeLabel: "Home",
  navPropertiesLabel: "Properties",
  navContactLabel: "Contact",
  contactPageTitle: "Contact Us",
  contactPageDescription:
    "Get in touch with us for any inquiries. We're here to help you find your perfect property.",
  footerContent:
    "Your trusted partner in finding the perfect property. We bring prosperity and success to your real estate journey.",
  copyrightText: "© 2026 Shubh Lakshmi Properties. All rights reserved.",
  seoTitle: "Shubh Lakshmi Properties",
  seoDescription:
    "Trusted houses, plots, rentals and commercial properties.",
  ogImagePath: "",
  primaryColor: "#8B0000",
  secondaryColor: "#D4AF37",
  accentColor: "#22C55E",
  backgroundColor: "#FDFBF7",
  textColor: "#1A1A1A"
};

export async function seedDatabase() {
  const existingSettings = await Settings.findOne({ key: "website" });
  if (!existingSettings) {
    await Settings.create({ key: "website", value: defaultSettings });
  }

  const categories = [
    ["plot", "Plots", "Residential and commercial plots"],
    ["house", "Houses", "Independent houses and villas"],
    ["rental", "Rentals", "Rental rooms and homes"],
    ["commercial", "Commercial", "Offices, shops and commercial spaces"]
  ];
  for (let index = 0; index < categories.length; index += 1) {
    const [slug, name, description] = categories[index];
    await Category.updateOne(
      { slug },
      { $setOnInsert: { slug, name, description, enabled: true, order: index } },
      { upsert: true }
    );
  }

  if (config.adminEmail && config.adminPassword) {
    const email = config.adminEmail.trim().toLowerCase();
    const admin = await Admin.findOne({ email });
    if (!admin) {
      await Admin.create({
        email,
        passwordHash: await bcrypt.hash(config.adminPassword, 12),
        mustChangePassword: true
      });
    }
  }
}
