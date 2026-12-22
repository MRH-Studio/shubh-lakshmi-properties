import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import bcrypt from "bcryptjs";
import compression from "compression";
import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import "express-async-errors";
import { rateLimit } from "express-rate-limit";
import helmet from "helmet";
import multer from "multer";
import sharp from "sharp";
import { z } from "zod";
import { config } from "./config.js";
import {
  Admin,
  Category,
  Enquiry,
  ImageAsset,
  Property,
  Session,
  Settings
} from "./models.js";

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Too many login attempts. Try again later." }
});

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  standardHeaders: "draft-8",
  legacyHeaders: false
});

const settingsSchema = z
  .object({
    businessName: z.string().max(120).optional(),
    websiteTitle: z.string().max(160).optional(),
    logoPath: z.string().max(500).optional(),
    faviconPath: z.string().max(500).optional(),
    mainPhone: z.string().max(40).optional(),
    emergencyPhone: z.string().max(40).optional(),
    alternatePhones: z.string().max(200).optional(),
    mainEmail: z.string().email().or(z.literal("")).optional(),
    contactEmail: z.string().email().or(z.literal("")).optional(),
    whatsappNumber: z.string().max(40).optional(),
    whatsappGroupUrl: z.string().url().or(z.literal("")).optional(),
    address: z.string().max(500).optional(),
    mapLink: z.string().url().or(z.literal("")).optional(),
    operatingHours: z.string().max(300).optional(),
    socialLinks: z.string().max(1000).optional(),
    heroTitle: z.string().max(160).optional(),
    heroDescription: z.string().max(600).optional(),
    heroImagePath: z.string().max(500).optional(),
    promotionalMessage: z.string().max(300).optional(),
    ctaText: z.string().max(100).optional(),
    ctaLink: z.string().max(500).optional(),
    navHomeLabel: z.string().max(80).optional(),
    navPropertiesLabel: z.string().max(80).optional(),
    navContactLabel: z.string().max(80).optional(),
    contactPageTitle: z.string().max(160).optional(),
    contactPageDescription: z.string().max(600).optional(),
    footerContent: z.string().max(1000).optional(),
    copyrightText: z.string().max(300).optional(),
    seoTitle: z.string().max(160).optional(),
    seoDescription: z.string().max(300).optional(),
    ogImagePath: z.string().max(500).optional(),
    primaryColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
    secondaryColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
    accentColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
    backgroundColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
    textColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional()
  })
  .strict();

const propertySchema = z
  .object({
    propertyId: z.string().min(1).max(80).optional(),
    title: z.string().min(1).max(180).optional(),
    category: z.string().min(1).max(80).optional(),
    purpose: z.enum(["sale", "rent"]).optional(),
    description: z.string().max(10000).optional(),
    status: z.enum(["available", "sold", "rented", "under_offer"]).optional(),
    featured: z.boolean().optional(),
    published: z.boolean().optional(),
    price: z.number().min(0).optional(),
    rentalPrice: z.number().min(0).optional(),
    priceUnit: z.string().max(20).optional(),
    negotiable: z.boolean().optional(),
    additionalCharges: z.string().max(500).optional(),
    address: z.string().max(500).optional(),
    locality: z.string().max(180).optional(),
    city: z.string().max(120).optional(),
    state: z.string().max(120).optional(),
    postalCode: z.string().max(20).optional(),
    country: z.string().max(120).optional(),
    landmarks: z.string().max(500).optional(),
    mapLink: z.string().url().or(z.literal("")).optional(),
    coordinates: z
      .object({
        lat: z.number().min(-90).max(90).optional(),
        lng: z.number().min(-180).max(180).optional()
      })
      .strict()
      .optional(),
    totalArea: z.number().min(0).optional(),
    builtUpArea: z.number().min(0).optional(),
    carpetArea: z.number().min(0).optional(),
    areaUnit: z.string().max(30).optional(),
    bedrooms: z.number().int().min(0).optional(),
    bathrooms: z.number().int().min(0).optional(),
    balconies: z.number().int().min(0).optional(),
    floors: z.number().int().min(0).optional(),
    floorNumber: z.number().int().optional(),
    furnishing: z
      .enum(["unfurnished", "semi_furnished", "fully_furnished", ""])
      .optional(),
    parking: z.string().max(120).optional(),
    facing: z.string().max(80).optional(),
    constructionStatus: z.string().max(120).optional(),
    propertyAge: z.string().max(80).optional(),
    amenities: z.array(z.string().max(120)).max(50).optional(),
    contactPerson: z.string().max(120).optional(),
    contactPhone: z.string().max(40).optional(),
    alternatePhone: z.string().max(40).optional(),
    contactEmail: z.string().email().or(z.literal("")).optional(),
    whatsappNumber: z.string().max(40).optional(),
    images: z
      .array(
        z
          .object({
            assetId: z.string().optional(),
            path: z.string().max(500),
            alt: z.string().max(180).optional(),
            cover: z.boolean().optional(),
            order: z.number().int().min(0).optional()
          })
          .strict()
      )
      .max(20)
      .optional()
  })
  .strict();

const enquirySchema = z.object({
  name: z.string().min(2).max(120),
  email: z.string().email(),
  phone: z.string().max(40).optional(),
  message: z.string().min(5).max(3000),
  propertyId: z.string().max(80).optional()
});

function parseBody(schema, req, res) {
  const result = schema.safeParse(req.body);
  if (!result.success) {
    res.status(400).json({
      error: "Invalid request",
      issues: result.error.issues.map((issue) => ({
        path: issue.path.join("."),
        message: issue.message
      }))
    });
    return null;
  }
  return result.data;
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function sha256(value) {
  return crypto.createHash("sha256").update(value).digest("hex");
}

function safeCookieOptions() {
  return {
    httpOnly: true,
    secure: config.nodeEnv === "production",
    sameSite: "strict",
    signed: true,
    path: "/",
    maxAge: 8 * 60 * 60 * 1000
  };
}

function csrfMiddleware(req, res, next) {
  if (req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS") {
    return next();
  }
  const origin = req.headers.origin;
  const allowedOrigin = new URL(config.publicUrl).origin;
  if (origin && origin !== allowedOrigin) {
    return res.status(403).json({ error: "Forbidden origin" });
  }
  const csrfCookie = req.cookies.csrf_token;
  const csrfHeader = req.headers["x-csrf-token"];
  if (!csrfCookie || !csrfHeader || csrfCookie !== csrfHeader) {
    return res.status(403).json({ error: "Invalid CSRF token" });
  }
  next();
}

async function requireAdmin(req, res, next) {
  const cookie = req.signedCookies.admin_session;
  if (!cookie) return res.status(401).json({ error: "Authentication required" });
  const session = await Session.findOne({
    tokenHash: sha256(cookie),
    expiresAt: { $gt: new Date() }
  }).lean();
  if (!session) return res.status(401).json({ error: "Session expired" });
  const admin = await Admin.findById(session.adminId).lean();
  if (!admin) return res.status(401).json({ error: "Authentication required" });
  req.admin = admin;
  req.session = session;
  next();
}

function publicSettingsFrom(document) {
  return document?.value || {};
}

async function markAssetUsage(paths, usedBy) {
  const cleanPaths = [...new Set(paths.filter(Boolean))];
  await ImageAsset.updateMany(
    { path: { $in: cleanPaths } },
    { $addToSet: { usedBy } }
  );
  await ImageAsset.updateMany(
    { path: { $nin: cleanPaths }, usedBy },
    { $pull: { usedBy } }
  );
}

export function createApp({ storageManager }) {
  storageManager.ensureDirectories();
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", 1);
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          imgSrc: ["'self'", "data:"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          fontSrc: ["'self'"],
          connectSrc: ["'self'"],
          frameAncestors: ["'none'"]
        }
      },
      crossOriginResourcePolicy: { policy: "same-origin" }
    })
  );
  app.use(compression());
  app.use(cookieParser(config.cookieSecret));
  app.use(
    cors({
      origin: new URL(config.publicUrl).origin,
      credentials: true
    })
  );
  app.use(express.json({ limit: "1mb" }));
  app.use(express.urlencoded({ extended: false, limit: "1mb" }));

  app.use("/api", apiLimiter);
  app.use("/api", csrfMiddleware);

  app.get("/api/health", (_req, res) => {
    const usage = storageManager.calculateUsage();
    res.json({
      status: "ok",
      database: "pending",
      storage: {
        limit: usage.limit,
        used: usage.total,
        remaining: usage.remaining
      }
    });
  });

  app.get("/api/health/db", async (_req, res) => {
    try {
      const mongoose = (await import("mongoose")).default;
      await mongoose.connection.db.admin().ping();
      res.json({ status: "ok", database: "connected" });
    } catch {
      res.status(503).json({ status: "error", database: "unavailable" });
    }
  });

  app.get("/api/auth/csrf", (_req, res) => {
    const token = crypto.randomBytes(24).toString("hex");
    res.cookie("csrf_token", token, {
      httpOnly: false,
      secure: config.nodeEnv === "production",
      sameSite: "strict",
      path: "/",
      maxAge: 2 * 60 * 60 * 1000
    });
    res.json({ csrfToken: token });
  });

  app.post("/api/auth/login", loginLimiter, async (req, res) => {
    const data = parseBody(
      z.object({
        email: z.string().email(),
        password: z.string().min(8).max(200)
      }),
      req,
      res
    );
    if (!data) return;
    const admin = await Admin.findOne({ email: data.email.trim().toLowerCase() });
    if (!admin || !(await bcrypt.compare(data.password, admin.passwordHash))) {
      return res.status(401).json({ error: "Invalid email or password" });
    }
    const token = crypto.randomBytes(32).toString("hex");
    await Session.create({
      adminId: admin._id,
      tokenHash: sha256(token),
      expiresAt: new Date(Date.now() + 8 * 60 * 60 * 1000)
    });
    res.cookie("admin_session", token, safeCookieOptions());
    res.json({ ok: true, email: admin.email });
  });

  app.get("/api/auth/me", requireAdmin, (req, res) => {
    res.json({ email: req.admin.email, mustChangePassword: req.admin.mustChangePassword });
  });

  app.post("/api/auth/logout", requireAdmin, async (req, res) => {
    await Session.deleteOne({ _id: req.session._id });
    res.clearCookie("admin_session", { path: "/" });
    res.json({ ok: true });
  });

  app.put("/api/admin/account", requireAdmin, async (req, res) => {
    const data = parseBody(
      z.object({
        currentPassword: z.string().min(8).max(200),
        email: z.string().email().optional(),
        password: z.string().min(12).max(200).optional()
      }),
      req,
      res
    );
    if (!data) return;
    if (!data.email && !data.password) {
      return res.status(400).json({ error: "No account change supplied" });
    }
    const admin = await Admin.findById(req.admin._id);
    if (!(await bcrypt.compare(data.currentPassword, admin.passwordHash))) {
      return res.status(401).json({ error: "Current password is incorrect" });
    }
    if (data.email) {
      const email = data.email.trim().toLowerCase();
      const conflict = await Admin.findOne({ email, _id: { $ne: admin._id } });
      if (conflict) return res.status(409).json({ error: "Email already in use" });
      admin.email = email;
    }
    if (data.password) {
      admin.passwordHash = await bcrypt.hash(data.password, 12);
    }
    admin.mustChangePassword = false;
    await admin.save();
    await Session.deleteMany({ adminId: admin._id });
    res.clearCookie("admin_session", { path: "/" });
    res.json({ ok: true, requiresLogin: true });
  });

  app.get("/api/settings", async (_req, res) => {
    const document = await Settings.findOne({ key: "website" }).lean();
    res.json(publicSettingsFrom(document));
  });

  app.get("/api/categories", async (_req, res) => {
    const categories = await Category.find({ enabled: true })
      .sort({ order: 1, name: 1 })
      .lean();
    res.json(categories);
  });

  app.get("/api/properties", async (req, res) => {
    const query = { published: true };
    if (req.query.type) query.category = String(req.query.type);
    if (req.query.purpose) query.purpose = String(req.query.purpose);
    if (req.query.status) query.status = String(req.query.status);
    if (req.query.city) query.city = String(req.query.city);
    if (req.query.search) {
      const search = escapeRegex(String(req.query.search).slice(0, 100));
      query.$or = [
        { title: { $regex: search, $options: "i" } },
        { description: { $regex: search, $options: "i" } },
        { locality: { $regex: search, $options: "i" } },
        { city: { $regex: search, $options: "i" } }
      ];
    }
    if (req.query.min || req.query.max) {
      query.price = {};
      if (req.query.min) query.price.$gte = Number(req.query.min);
      if (req.query.max) query.price.$lte = Number(req.query.max);
    }
    const properties = await Property.find(query)
      .sort({ featured: -1, createdAt: -1 })
      .lean();
    res.json(properties);
  });

  app.get("/api/properties/:propertyId", async (req, res) => {
    const property = await Property.findOne({
      propertyId: req.params.propertyId,
      published: true
    }).lean();
    if (!property) return res.status(404).json({ error: "Property not found" });
    res.json(property);
  });

  app.post("/api/enquiries", async (req, res) => {
    const data = parseBody(enquirySchema, req, res);
    if (!data) return;
    await Enquiry.create(data);
    res.status(201).json({ ok: true });
  });

  app.get("/api/admin/settings", requireAdmin, async (_req, res) => {
    const document = await Settings.findOne({ key: "website" }).lean();
    res.json(document?.value || {});
  });

  app.put("/api/admin/settings", requireAdmin, async (req, res) => {
    const data = parseBody(settingsSchema, req, res);
    if (!data) return;
    const existing = await Settings.findOne({ key: "website" }).lean();
    const merged = { ...(existing?.value || {}), ...data };
    await Settings.findOneAndUpdate(
      { key: "website" },
      { $set: { value: merged } },
      { upsert: true, new: true }
    );
    const imagePaths = [
      merged.logoPath,
      merged.faviconPath,
      merged.heroImagePath,
      merged.ogImagePath
    ];
    await markAssetUsage(imagePaths, "settings");
    res.json(merged);
  });

  app.get("/api/admin/categories", requireAdmin, async (_req, res) => {
    res.json(await Category.find().sort({ order: 1, name: 1 }).lean());
  });

  app.post("/api/admin/categories", requireAdmin, async (req, res) => {
    const data = parseBody(
      z.object({
        slug: z.string().min(1).max(80),
        name: z.string().min(1).max(120),
        description: z.string().max(500).optional(),
        imagePath: z.string().max(500).optional(),
        enabled: z.boolean().optional(),
        order: z.number().int().optional()
      }),
      req,
      res
    );
    if (!data) return;
    const category = await Category.create(data);
    if (data.imagePath) await markAssetUsage([data.imagePath], `category:${category.slug}`);
    res.status(201).json(category);
  });

  app.put("/api/admin/categories/:id", requireAdmin, async (req, res) => {
    const data = parseBody(
      z.object({
        slug: z.string().min(1).max(80).optional(),
        name: z.string().min(1).max(120).optional(),
        description: z.string().max(500).optional(),
        imagePath: z.string().max(500).optional(),
        enabled: z.boolean().optional(),
        order: z.number().int().optional()
      }),
      req,
      res
    );
    if (!data) return;
    const existing = await Category.findById(req.params.id);
    if (!existing) return res.status(404).json({ error: "Category not found" });
    const oldSlug = existing.slug;
    const oldImagePath = existing.imagePath;
    const category = await Category.findByIdAndUpdate(req.params.id, data, {
      new: true,
      runValidators: true
    });
    if (oldImagePath) {
      await ImageAsset.updateMany(
        { path: oldImagePath, usedBy: `category:${oldSlug}` },
        { $pull: { usedBy: `category:${oldSlug}` } }
      );
    }
    if (data.imagePath) {
      await markAssetUsage([data.imagePath], `category:${category.slug}`);
    }
    res.json(category);
  });

  app.delete("/api/admin/categories/:id", requireAdmin, async (req, res) => {
    const category = await Category.findById(req.params.id).lean();
    if (!category) return res.status(404).json({ error: "Category not found" });
    if (await Property.exists({ category: category.slug })) {
      return res.status(409).json({ error: "Category is used by properties" });
    }
    await Category.deleteOne({ _id: category._id });
    res.json({ ok: true });
  });

  app.get("/api/admin/properties", requireAdmin, async (_req, res) => {
    res.json(await Property.find().sort({ createdAt: -1 }).lean());
  });

  app.post("/api/admin/properties", requireAdmin, async (req, res) => {
    const data = parseBody(propertySchema, req, res);
    if (!data) return;
    for (const field of ["propertyId", "title", "category", "purpose"]) {
      if (!data[field]) return res.status(400).json({ error: `${field} is required` });
    }
    const property = await Property.create(data);
    await markAssetUsage(
      (property.images || []).map((image) => image.path),
      `property:${property.propertyId}`
    );
    res.status(201).json(property);
  });

  app.put("/api/admin/properties/:id", requireAdmin, async (req, res) => {
    const data = parseBody(propertySchema, req, res);
    if (!data) return;
    const existing = await Property.findById(req.params.id);
    if (!existing) return res.status(404).json({ error: "Property not found" });
    const oldPaths = (existing.images || []).map((image) => image.path);
    const oldPropertyId = existing.propertyId;
    Object.assign(existing, data);
    await existing.save();
    await ImageAsset.updateMany(
      { path: { $in: oldPaths }, usedBy: `property:${oldPropertyId}` },
      { $pull: { usedBy: `property:${oldPropertyId}` } }
    );
    await markAssetUsage(
      (existing.images || []).map((image) => image.path),
      `property:${existing.propertyId}`
    );
    res.json(existing);
  });

  app.delete("/api/admin/properties/:id", requireAdmin, async (req, res) => {
    const property = await Property.findById(req.params.id);
    if (!property) return res.status(404).json({ error: "Property not found" });
    await ImageAsset.updateMany(
      { path: { $in: (property.images || []).map((image) => image.path) } },
      { $pull: { usedBy: `property:${property.propertyId}` } }
    );
    await property.deleteOne();
    res.json({ ok: true });
  });

  app.get("/api/admin/enquiries", requireAdmin, async (_req, res) => {
    res.json(await Enquiry.find().sort({ createdAt: -1 }).lean());
  });

  app.get("/api/admin/storage", requireAdmin, async (_req, res) => {
    const usage = storageManager.calculateUsage();
    const assets = await ImageAsset.find().lean();
    const knownPaths = new Set(assets.map((asset) => asset.path));
    const largeFiles = usage.files
      .filter((file) => file.size >= 10 * 1024 * 1024)
      .sort((a, b) => b.size - a.size)
      .slice(0, 50);
    const unused = assets.filter((asset) => asset.usedBy.length === 0);
    const orphanPaths = usage.files
      .filter((file) => file.path.startsWith("uploads/") && !knownPaths.has(file.path))
      .map((file) => file.path);
    res.json({
      limit: usage.limit,
      used: usage.total,
      remaining: usage.remaining,
      percentage: usage.percentage,
      fileCount: usage.files.length,
      imageCount: assets.length,
      categories: usage.categories,
      largeFiles,
      unused,
      orphanPaths
    });
  });

  const tempDir = path.join(storageManager.root, "temp");
  const upload = multer({
    storage: multer.diskStorage({
      destination: (_req, _file, callback) => callback(null, tempDir),
      filename: (_req, _file, callback) =>
        callback(null, `${crypto.randomUUID()}.upload`)
    }),
    limits: { fileSize: 20 * 1024 * 1024, files: 10 },
    fileFilter: (_req, file, callback) => {
      if (!["image/jpeg", "image/png", "image/webp"].includes(file.mimetype)) {
        return callback(new Error("Unsupported image type"));
      }
      callback(null, true);
    }
  });

  app.post(
    "/api/admin/uploads",
    requireAdmin,
    async (req, res, next) => {
      const contentLength = Number(req.headers["content-length"] || 0);
      if (!contentLength || contentLength > 210 * 1024 * 1024) {
        return res.status(413).json({ error: "Invalid upload size" });
      }
      try {
        req.storageReservation = await storageManager.reserve(
          contentLength + 1024 * 1024,
          "multipart-upload"
        );
        next();
      } catch (error) {
        res.status(413).json({ error: error.message });
      }
    },
    (req, res, next) => {
      upload.array("images", 10)(req, res, (error) => {
        if (!error) return next();
        storageManager.release(req.storageReservation);
        if (error instanceof multer.MulterError) {
          return res.status(413).json({ error: "Upload exceeds limits" });
        }
        return res.status(400).json({ error: error.message });
      });
    },
    async (req, res) => {
      const created = [];
      const temporaryPaths = [];
      let finalReservation;
      try {
        const category = String(req.body.category || "");
        if (!["properties", "branding", "content"].includes(category)) {
          throw new Error("Invalid upload category");
        }
        if (!req.files?.length) throw new Error("No images uploaded");
        for (const file of req.files) {
          temporaryPaths.push(file.path);
          const metadata = await sharp(file.path).metadata();
          if (!metadata.width || !metadata.height) {
            throw new Error("Invalid image content");
          }
          const processedPath = path.join(
            tempDir,
            `${crypto.randomUUID()}.processed.webp`
          );
          temporaryPaths.push(processedPath);
          await sharp(file.path)
            .rotate()
            .resize({
              width: 2400,
              height: 2400,
              fit: "inside",
              withoutEnlargement: true
            })
            .webp({ quality: 82 })
            .toFile(processedPath);
          const finalSize = fs.statSync(processedPath).size;
          finalReservation = await storageManager.reserve(
            finalSize,
            "processed-image"
          );
          const filename = `${Date.now()}-${crypto.randomUUID()}.webp`;
          const finalPath = storageManager.safePath(category, filename);
          fs.renameSync(processedPath, finalPath);
          storageManager.release(finalReservation);
          const relativePath = `uploads/${category}/${filename}`;
          const asset = await ImageAsset.create({
            path: relativePath,
            category,
            originalName: file.originalname,
            mimeType: "image/webp",
            size: finalSize,
            width: metadata.width,
            height: metadata.height,
            usedBy: req.body.usedBy ? [String(req.body.usedBy)] : []
          });
          created.push({ asset, finalPath });
        }
        storageManager.release(req.storageReservation);
        res.status(201).json(created.map(({ asset }) => asset));
      } catch (error) {
        if (finalReservation) storageManager.release(finalReservation);
        for (const item of created) {
          try {
            storageManager.safeDelete(item.finalPath);
          } catch (deleteError) {
            console.error("Failed to remove uploaded file", deleteError.message);
          }
          await ImageAsset.deleteOne({ _id: item.asset._id });
        }
        storageManager.release(req.storageReservation);
        res.status(400).json({ error: error.message });
      } finally {
        for (const filePath of temporaryPaths) {
          try {
            fs.unlinkSync(filePath);
          } catch (error) {
            if (error.code !== "ENOENT") {
              console.error("Failed to remove temporary upload", error.message);
            }
          }
        }
      }
    }
  );

  app.delete("/api/admin/uploads/:id", requireAdmin, async (req, res) => {
    const asset = await ImageAsset.findById(req.params.id);
    if (!asset) return res.status(404).json({ error: "Image not found" });
    if (asset.usedBy.length) {
      return res.status(409).json({ error: "Image is still referenced" });
    }
    const parts = asset.path.split("/");
    if (parts.length !== 3 || parts[0] !== "uploads") {
      return res.status(400).json({ error: "Invalid image path" });
    }
    const target = storageManager.safePath(parts[1], parts[2]);
    try {
      storageManager.safeDelete(target);
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
    await asset.deleteOne();
    res.json({ ok: true });
  });

  app.get("/uploads/:category/:filename", (req, res) => {
    try {
      const target = storageManager.safePath(
        req.params.category,
        req.params.filename
      );
      const stat = fs.lstatSync(target);
      if (stat.isSymbolicLink() || !stat.isFile()) {
        return res.status(404).end();
      }
      const realRoot = fs.realpathSync(storageManager.root);
      const realTarget = fs.realpathSync(target);
      if (!realTarget.startsWith(`${realRoot}${path.sep}`)) {
        return res.status(404).end();
      }
      res.sendFile(target);
    } catch (error) {
      if (error.code === "ENOENT") return res.status(404).end();
      res.status(400).end();
    }
  });

  app.use("/api", (_req, res) => res.status(404).json({ error: "API route not found" }));

  app.use(express.static(config.appDir, { index: false }));
  app.get("*", (_req, res) => {
    res.sendFile(path.join(config.appDir, "index.html"));
  });

  app.use((error, _req, res, _next) => {
    console.error(error);
    if (error instanceof multer.MulterError) {
      return res.status(413).json({ error: "Upload exceeds limits" });
    }
    res.status(500).json({ error: "Internal server error" });
  });

  return app;
}
