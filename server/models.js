import mongoose from "mongoose";

const { Schema } = mongoose;

const imageSchema = new Schema(
  {
    assetId: { type: Schema.Types.ObjectId, ref: "ImageAsset" },
    path: { type: String, required: true },
    alt: { type: String, default: "" },
    cover: { type: Boolean, default: false },
    order: { type: Number, default: 0 }
  },
  { _id: false }
);

const propertySchema = new Schema(
  {
    propertyId: { type: String, required: true, unique: true, trim: true },
    title: { type: String, required: true, trim: true },
    category: { type: String, required: true, index: true },
    purpose: {
      type: String,
      enum: ["sale", "rent"],
      required: true,
      index: true
    },
    description: { type: String, default: "" },
    status: {
      type: String,
      enum: ["available", "sold", "rented", "under_offer"],
      default: "available",
      index: true
    },
    featured: { type: Boolean, default: false, index: true },
    published: { type: Boolean, default: true, index: true },
    price: { type: Number, min: 0 },
    rentalPrice: { type: Number, min: 0 },
    priceUnit: { type: String, default: "INR" },
    negotiable: { type: Boolean, default: false },
    additionalCharges: { type: String, default: "" },
    address: { type: String, default: "" },
    locality: { type: String, default: "" },
    city: { type: String, default: "", index: true },
    state: { type: String, default: "" },
    postalCode: { type: String, default: "" },
    country: { type: String, default: "India" },
    landmarks: { type: String, default: "" },
    mapLink: { type: String, default: "" },
    coordinates: {
      lat: { type: Number },
      lng: { type: Number }
    },
    totalArea: { type: Number, min: 0 },
    builtUpArea: { type: Number, min: 0 },
    carpetArea: { type: Number, min: 0 },
    areaUnit: { type: String, default: "sq ft" },
    bedrooms: { type: Number, min: 0 },
    bathrooms: { type: Number, min: 0 },
    balconies: { type: Number, min: 0 },
    floors: { type: Number, min: 0 },
    floorNumber: { type: Number },
    furnishing: {
      type: String,
      enum: ["unfurnished", "semi_furnished", "fully_furnished", ""],
      default: ""
    },
    parking: { type: String, default: "" },
    facing: { type: String, default: "" },
    constructionStatus: { type: String, default: "" },
    propertyAge: { type: String, default: "" },
    amenities: [{ type: String }],
    contactPerson: { type: String, default: "" },
    contactPhone: { type: String, default: "" },
    alternatePhone: { type: String, default: "" },
    contactEmail: { type: String, default: "" },
    whatsappNumber: { type: String, default: "" },
    images: [imageSchema]
  },
  { timestamps: true }
);

propertySchema.index({ title: "text", description: "text", locality: "text", city: "text" });

const categorySchema = new Schema(
  {
    slug: { type: String, required: true, unique: true, lowercase: true },
    name: { type: String, required: true },
    description: { type: String, default: "" },
    imagePath: { type: String, default: "" },
    enabled: { type: Boolean, default: true },
    order: { type: Number, default: 0 }
  },
  { timestamps: true }
);

const adminSchema = new Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true },
    passwordHash: { type: String, required: true },
    mustChangePassword: { type: Boolean, default: false }
  },
  { timestamps: true }
);

const sessionSchema = new Schema({
  adminId: { type: Schema.Types.ObjectId, ref: "Admin", required: true, index: true },
  tokenHash: { type: String, required: true, unique: true },
  expiresAt: { type: Date, required: true, index: { expires: 0 } },
  createdAt: { type: Date, default: Date.now }
});

const settingsSchema = new Schema(
  {
    key: { type: String, required: true, unique: true },
    value: { type: Schema.Types.Mixed, required: true }
  },
  { timestamps: true }
);

const imageAssetSchema = new Schema(
  {
    path: { type: String, required: true, unique: true },
    category: {
      type: String,
      enum: ["properties", "branding", "content"],
      required: true
    },
    originalName: { type: String, default: "" },
    mimeType: { type: String, default: "" },
    size: { type: Number, required: true, min: 0 },
    width: { type: Number },
    height: { type: Number },
    alt: { type: String, default: "" },
    usedBy: [{ type: String }]
  },
  { timestamps: true }
);

const enquirySchema = new Schema(
  {
    name: { type: String, required: true },
    email: { type: String, required: true },
    phone: { type: String, default: "" },
    message: { type: String, required: true },
    propertyId: { type: String, default: "" },
    status: {
      type: String,
      enum: ["new", "contacted", "closed"],
      default: "new"
    }
  },
  { timestamps: true }
);

export const Admin = mongoose.model("Admin", adminSchema);
export const Session = mongoose.model("Session", sessionSchema);
export const Property = mongoose.model("Property", propertySchema);
export const Category = mongoose.model("Category", categorySchema);
export const Settings = mongoose.model("Settings", settingsSchema);
export const ImageAsset = mongoose.model("ImageAsset", imageAssetSchema);
export const Enquiry = mongoose.model("Enquiry", enquirySchema);
