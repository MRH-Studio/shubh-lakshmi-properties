import React, { useEffect, useMemo, useState } from "react";
import {
  Link,
  Navigate,
  Route,
  Routes,
  useNavigate,
  useParams,
  useSearchParams
} from "react-router-dom";

const API = "";

async function csrfToken() {
  const cached = sessionStorage.getItem("csrf");
  if (cached) return cached;
  const response = await fetch(`${API}/api/auth/csrf`, { credentials: "include" });
  if (!response.ok) throw new Error("Unable to start secure request");
  const data = await response.json();
  sessionStorage.setItem("csrf", data.csrfToken);
  return data.csrfToken;
}

async function api(path, options = {}) {
  const method = options.method || "GET";
  const headers = { ...(options.headers || {}) };
  if (method !== "GET" && method !== "HEAD") {
    headers["X-CSRF-Token"] = await csrfToken();
  }
  if (options.body && !(options.body instanceof FormData)) {
    headers["Content-Type"] = "application/json";
  }
  const response = await fetch(`${API}${path}`, {
    ...options,
    method,
    headers,
    credentials: "include"
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Request failed");
  return data;
}

function uploadImages(files, category, usedBy, onProgress) {
  return new Promise(async (resolve, reject) => {
    try {
      const token = await csrfToken();
      const form = new FormData();
      for (const file of files) form.append("images", file);
      form.append("category", category);
      if (usedBy) form.append("usedBy", usedBy);
      const xhr = new XMLHttpRequest();
      xhr.open("POST", `${API}/api/admin/uploads`);
      xhr.withCredentials = true;
      xhr.setRequestHeader("X-CSRF-Token", token);
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable && onProgress) {
          onProgress(Math.round((event.loaded / event.total) * 100));
        }
      };
      xhr.onload = () => {
        let data = {};
        try {
          data = JSON.parse(xhr.responseText);
        } catch {
          data = {};
        }
        if (xhr.status >= 200 && xhr.status < 300) resolve(data);
        else reject(new Error(data.error || "Upload failed"));
      };
      xhr.onerror = () => reject(new Error("Upload failed"));
      xhr.send(form);
    } catch (error) {
      reject(error);
    }
  });
}

function useSettings() {
  const [settings, setSettings] = useState({});
  useEffect(() => {
    api("/api/settings")
      .then(setSettings)
      .catch(() => setSettings({}));
  }, []);
  useEffect(() => {
    document.documentElement.style.setProperty(
      "--brand",
      settings.primaryColor || "#8B0000"
    );
    document.documentElement.style.setProperty(
      "--gold",
      settings.secondaryColor || "#D4AF37"
    );
    document.documentElement.style.setProperty(
      "--accent",
      settings.accentColor || "#22C55E"
    );
    document.documentElement.style.setProperty(
      "--cream",
      settings.backgroundColor || "#FDFBF7"
    );
    document.documentElement.style.setProperty(
      "--ink",
      settings.textColor || "#1A1A1A"
    );
    document.title = settings.websiteTitle || "Shubh Lakshmi Properties";
    let description = document.querySelector('meta[name="description"]');
    if (!description) {
      description = document.createElement("meta");
      description.name = "description";
      document.head.appendChild(description);
    }
    description.content = settings.seoDescription || settings.heroDescription || "";
    let favicon = document.querySelector('link[rel="icon"]');
    if (!favicon) {
      favicon = document.createElement("link");
      favicon.rel = "icon";
      document.head.appendChild(favicon);
    }
    favicon.href = settings.faviconPath ? `/${settings.faviconPath}` : "";
    let og = document.querySelector('meta[property="og:image"]');
    if (!og) {
      og = document.createElement("meta");
      og.setAttribute("property", "og:image");
      document.head.appendChild(og);
    }
    og.content = settings.ogImagePath ? `/${settings.ogImagePath}` : "";
  }, [settings]);
  return settings;
}

function phoneHref(phone) {
  return phone ? `tel:${phone.replace(/[^\d+]/g, "")}` : "";
}

function whatsappHref(number, message = "") {
  if (!number) return "";
  const digits = number.replace(/\D/g, "");
  return `https://wa.me/${digits}${message ? `?text=${encodeURIComponent(message)}` : ""}`;
}

function PublicLayout({ children, settings }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const nav = [
    [settings.navHomeLabel || "Home", "/"],
    [settings.navPropertiesLabel || "Properties", "/properties"],
    [settings.navContactLabel || "Contact", "/contact"]
  ];
  return (
    <div className="site-shell">
      <div className="topbar">
        <div className="container topbar-inner">
          <div>
            {settings.mainPhone && (
              <a href={phoneHref(settings.mainPhone)}>Main: {settings.mainPhone}</a>
            )}
            {settings.emergencyPhone && (
              <a href={phoneHref(settings.emergencyPhone)}>
                Emergency: {settings.emergencyPhone}
              </a>
            )}
          </div>
          {settings.whatsappGroupUrl && (
            <a href={settings.whatsappGroupUrl} target="_blank" rel="noreferrer">
              WhatsApp Property Group
            </a>
          )}
        </div>
      </div>
      <header className="header">
        <div className="container header-inner">
          <Link className="brand" to="/">
            {settings.logoPath ? (
              <img src={`/${settings.logoPath}`} alt="" />
            ) : (
              <span className="brand-mark">SL</span>
            )}
            <span>
              <strong>{settings.businessName || "Shubh Lakshmi"}</strong>
              <small>Properties</small>
            </span>
          </Link>
          <button
            className="menu-toggle"
            aria-label="Toggle menu"
            onClick={() => setMenuOpen((value) => !value)}
          >
            Menu
          </button>
          <nav className={menuOpen ? "nav open" : "nav"}>
            {nav.map(([label, href]) => (
              <Link key={href} to={href} onClick={() => setMenuOpen(false)}>
                {label}
              </Link>
            ))}
          </nav>
        </div>
      </header>
      <main>{children}</main>
      <footer className="footer">
        <div className="container footer-grid">
          <div>
            <h3>{settings.businessName || "Shubh Lakshmi Properties"}</h3>
            <p>{settings.footerContent}</p>
          </div>
          <div>
            <h4>Quick Links</h4>
            <Link to="/">Home</Link>
            <Link to="/properties">Properties</Link>
            <Link to="/contact">Contact</Link>
          </div>
          <div>
            <h4>Contact Us</h4>
            {settings.mainPhone && (
              <a href={phoneHref(settings.mainPhone)}>{settings.mainPhone}</a>
            )}
            {settings.mainEmail && (
              <a href={`mailto:${settings.mainEmail}`}>{settings.mainEmail}</a>
            )}
            {settings.address && <p>{settings.address}</p>}
            {settings.socialLinks && <p>{settings.socialLinks}</p>}
          </div>
        </div>
        <div className="container copyright">
          {settings.copyrightText || "© Shubh Lakshmi Properties"}
        </div>
      </footer>
    </div>
  );
}

function PropertyCard({ property }) {
  const cover = property.images?.find((image) => image.cover) || property.images?.[0];
  return (
    <article className="property-card">
      <div className="property-card-image">
        {cover ? (
          <img src={`/${cover.path}`} alt={cover.alt || property.title} />
        ) : (
          <div className="image-placeholder">Shubh Lakshmi Properties</div>
        )}
        {property.featured && <span className="badge">Featured</span>}
      </div>
      <div className="property-card-body">
        <span className="eyebrow">{property.category} · {property.purpose}</span>
        <h3>{property.title}</h3>
        <p>{property.locality || property.city}</p>
        <strong>
          {property.price
            ? `${property.priceUnit || "INR"} ${property.price.toLocaleString()}`
            : property.rentalPrice
              ? `${property.priceUnit || "INR"} ${property.rentalPrice.toLocaleString()} / month`
              : "Price on request"}
        </strong>
        <Link className="button secondary" to={`/properties/${property.propertyId}`}>
          View details
        </Link>
      </div>
    </article>
  );
}

function Home({ settings }) {
  const [categories, setCategories] = useState([]);
  const [featured, setFeatured] = useState([]);
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [type, setType] = useState("");
  useEffect(() => {
    api("/api/categories").then(setCategories).catch(() => setCategories([]));
    api("/api/properties").then((items) => setFeatured(items.filter((x) => x.featured))).catch(() => setFeatured([]));
  }, []);
  const submit = (event) => {
    event.preventDefault();
    const params = new URLSearchParams();
    if (search) params.set("search", search);
    if (type) params.set("type", type);
    navigate(`/properties?${params.toString()}`);
  };
  return (
    <>
      <section
        className="hero"
        style={
          settings.heroImagePath
            ? { backgroundImage: `linear-gradient(rgba(40,0,0,.58),rgba(40,0,0,.58)),url(/${settings.heroImagePath})` }
            : {}
        }
      >
        <div className="container hero-inner">
          <p className="eyebrow light">{settings.promotionalMessage}</p>
          <h1>{settings.heroTitle || "Find Your Dream Property"}</h1>
          <p>{settings.heroDescription}</p>
          <form className="hero-search" onSubmit={submit}>
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search by location or property"
            />
            <select value={type} onChange={(event) => setType(event.target.value)}>
              <option value="">All types</option>
              {categories.map((item) => (
                <option key={item.slug} value={item.slug}>{item.name}</option>
              ))}
            </select>
            <button className="button" type="submit">Search</button>
          </form>
        </div>
      </section>
      <section className="section">
        <div className="container">
          <div className="section-heading">
            <div>
              <p className="eyebrow">Explore</p>
              <h2>Browse by Property Type</h2>
            </div>
          </div>
          <div className="category-grid">
            {categories.map((category) => (
              <Link
                key={category.slug}
                to={`/properties?type=${encodeURIComponent(category.slug)}`}
                className="category-card"
              >
                {category.imagePath && <img src={`/${category.imagePath}`} alt="" />}
                <div>
                  <h3>{category.name}</h3>
                  <p>{category.description}</p>
                  <span>Explore →</span>
                </div>
              </Link>
            ))}
          </div>
          {settings.ctaLink && (
            <div className="cta-row">
              <Link className="button" to={settings.ctaLink}>
                {settings.ctaText || "Browse Properties"}
              </Link>
            </div>
          )}
        </div>
      </section>
      {featured.length > 0 && (
        <section className="section muted">
          <div className="container">
            <div className="section-heading">
              <div>
                <p className="eyebrow">Handpicked</p>
                <h2>Featured Properties</h2>
              </div>
              <Link to="/properties">View all</Link>
            </div>
            <div className="property-grid">
              {featured.slice(0, 6).map((property) => (
                <PropertyCard key={property._id} property={property} />
              ))}
            </div>
          </div>
        </section>
      )}
      {settings.whatsappGroupUrl && (
        <section className="whatsapp-cta">
          <div className="container">
            <div>
              <p className="eyebrow light">Get instant updates & deals</p>
              <h2>Join our Official WhatsApp Property Group</h2>
            </div>
            <a className="button gold" href={settings.whatsappGroupUrl} target="_blank" rel="noreferrer">
              Join Now
            </a>
          </div>
        </section>
      )}
    </>
  );
}

function Properties() {
  const [params, setParams] = useSearchParams();
  const [properties, setProperties] = useState([]);
  const [loading, setLoading] = useState(true);
  const [categories, setCategories] = useState([]);
  const query = useMemo(() => params.toString(), [params]);
  useEffect(() => {
    setLoading(true);
    Promise.all([
      api(`/api/properties?${query}`),
      api("/api/categories")
    ])
      .then(([items, cats]) => {
        setProperties(items);
        setCategories(cats);
      })
      .finally(() => setLoading(false));
  }, [query]);
  const update = (key, value) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next);
  };
  return (
    <section className="section">
      <div className="container">
        <p className="eyebrow">Our Listings</p>
        <h1>All Properties</h1>
        <div className="properties-layout">
          <aside className="filters">
            <h2>Filters</h2>
            <label>Search<input value={params.get("search") || ""} onChange={(event) => update("search", event.target.value)} /></label>
            <label>Type<select value={params.get("type") || ""} onChange={(event) => update("type", event.target.value)}><option value="">All types</option>{categories.map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}</select></label>
            <label>Purpose<select value={params.get("purpose") || ""} onChange={(event) => update("purpose", event.target.value)}><option value="">Sale or rent</option><option value="sale">For sale</option><option value="rent">For rent</option></select></label>
            <label>Status<select value={params.get("status") || ""} onChange={(event) => update("status", event.target.value)}><option value="">All status</option><option value="available">Available</option><option value="sold">Sold</option><option value="rented">Rented</option></select></label>
            <label>City<input value={params.get("city") || ""} onChange={(event) => update("city", event.target.value)} /></label>
          </aside>
          <div>
            {loading ? <p>Loading properties...</p> : properties.length === 0 ? <div className="empty">No properties match these filters.</div> : <div className="property-grid">{properties.map((property) => <PropertyCard key={property._id} property={property} />)}</div>}
          </div>
        </div>
      </div>
    </section>
  );
}

function PropertyDetails({ settings }) {
  const { propertyId } = useParams();
  const [property, setProperty] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    api(`/api/properties/${encodeURIComponent(propertyId)}`)
      .then(setProperty)
      .catch((err) => setError(err.message));
  }, [propertyId]);
  if (error) return <section className="section container"><div className="empty">{error}</div></section>;
  if (!property) return <section className="section container">Loading property...</section>;
  const cover = property.images?.find((image) => image.cover) || property.images?.[0];
  const whatsapp = property.whatsappNumber || settings.whatsappNumber;
  return (
    <section className="section">
      <div className="container property-details">
        <div className="detail-gallery">
          {cover ? <img src={`/${cover.path}`} alt={cover.alt || property.title} /> : <div className="image-placeholder">No image available</div>}
          <div className="thumbnail-row">{property.images?.map((image) => <img key={image.path} src={`/${image.path}`} alt={image.alt || ""} />)}</div>
        </div>
        <div className="detail-info">
          <p className="eyebrow">{property.category} · {property.purpose}</p>
          <h1>{property.title}</h1>
          <p className="detail-price">{property.price ? `${property.priceUnit || "INR"} ${property.price.toLocaleString()}` : property.rentalPrice ? `${property.priceUnit || "INR"} ${property.rentalPrice.toLocaleString()}` : "Price on request"}</p>
          <p>{property.address || [property.locality, property.city, property.state].filter(Boolean).join(", ")}</p>
          <div className="spec-grid">
            {property.totalArea && <div><span>Total area</span><strong>{property.totalArea} {property.areaUnit}</strong></div>}
            {property.bedrooms !== undefined && <div><span>Bedrooms</span><strong>{property.bedrooms}</strong></div>}
            {property.bathrooms !== undefined && <div><span>Bathrooms</span><strong>{property.bathrooms}</strong></div>}
            {property.parking && <div><span>Parking</span><strong>{property.parking}</strong></div>}
            {property.facing && <div><span>Facing</span><strong>{property.facing}</strong></div>}
            {property.furnishing && <div><span>Furnishing</span><strong>{property.furnishing.replaceAll("_", " ")}</strong></div>}
          </div>
          <h2>Description</h2>
          <p>{property.description || "Contact us for complete details."}</p>
          {property.amenities?.length > 0 && <><h2>Amenities</h2><div className="tags">{property.amenities.map((item) => <span key={item}>{item}</span>)}</div></>}
          <div className="detail-actions">
            {property.contactPhone && <a className="button" href={phoneHref(property.contactPhone)}>Call now</a>}
            {whatsapp && <a className="button secondary" href={whatsappHref(whatsapp, `I'm interested in ${property.title}`)} target="_blank" rel="noreferrer">WhatsApp</a>}
            {property.mapLink && <a className="button secondary" href={property.mapLink} target="_blank" rel="noreferrer">Map</a>}
          </div>
        </div>
      </div>
    </section>
  );
}

function Contact({ settings }) {
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const submit = async (event) => {
    event.preventDefault();
    setError("");
    setMessage("");
    const form = new FormData(event.currentTarget);
    try {
      await api("/api/enquiries", { method: "POST", body: JSON.stringify(Object.fromEntries(form)) });
      setMessage("Thank you. Your enquiry has been sent.");
      event.currentTarget.reset();
    } catch (err) {
      setError(err.message);
    }
  };
  return (
    <section className="section">
      <div className="container contact-layout">
        <div>
          <p className="eyebrow">Get in touch</p>
          <h1>{settings.contactPageTitle || "Contact Us"}</h1>
          <p>{settings.contactPageDescription}</p>
          <div className="contact-list">
            {settings.mainPhone && <a href={phoneHref(settings.mainPhone)}>Phone: {settings.mainPhone}</a>}
            {settings.emergencyPhone && <a href={phoneHref(settings.emergencyPhone)}>Emergency: {settings.emergencyPhone}</a>}
            {settings.whatsappNumber && <a href={whatsappHref(settings.whatsappNumber)}>WhatsApp: {settings.whatsappNumber}</a>}
            {settings.contactEmail && <a href={`mailto:${settings.contactEmail}`}>Email: {settings.contactEmail}</a>}
            {settings.address && <p>Address: {settings.address}</p>}
            {settings.operatingHours && <p>Hours: {settings.operatingHours}</p>}
          </div>
        </div>
        <form className="contact-form" onSubmit={submit}>
          <h2>Send Us a Message</h2>
          <label>Your Name<input name="name" required /></label>
          <label>Email Address<input name="email" type="email" required /></label>
          <label>Phone Number<input name="phone" /></label>
          <label>Message<textarea name="message" rows="5" required /></label>
          {message && <p className="success">{message}</p>}
          {error && <p className="error">{error}</p>}
          <button className="button" type="submit">Send Message</button>
        </form>
      </div>
    </section>
  );
}

function AdminLogin({ onLogin }) {
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const submit = async (event) => {
    event.preventDefault();
    setError("");
    setLoading(true);
    const form = new FormData(event.currentTarget);
    try {
      await api("/api/auth/login", { method: "POST", body: JSON.stringify(Object.fromEntries(form)) });
      onLogin();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };
  return (
    <main className="admin-login">
      <form className="login-card" onSubmit={submit}>
        <p className="eyebrow">Administrator</p>
        <h1>Sign in</h1>
        <label>Email address<input name="email" type="email" autoComplete="username" required /></label>
        <label>Password<input name="password" type="password" autoComplete="current-password" required /></label>
        {error && <p className="error">{error}</p>}
        <button className="button" disabled={loading}>{loading ? "Signing in..." : "Login"}</button>
      </form>
    </main>
  );
}

function AdminApp() {
  const [admin, setAdmin] = useState(null);
  const [checking, setChecking] = useState(true);
  const check = () => {
    setChecking(true);
    api("/api/auth/me")
      .then(setAdmin)
      .catch(() => setAdmin(null))
      .finally(() => setChecking(false));
  };
  useEffect(check, []);
  if (checking) return <main className="admin-login">Checking session...</main>;
  if (!admin) return <AdminLogin onLogin={check} />;
  return <AdminPanel admin={admin} onLogout={() => setAdmin(null)} />;
}

function AdminPanel({ admin, onLogout }) {
  const [tab, setTab] = useState("properties");
  const logout = async () => {
    await api("/api/auth/logout", { method: "POST", body: "{}" });
    onLogout();
  };
  const tabs = ["properties", "categories", "settings", "enquiries", "storage", "account"];
  return (
    <div className="admin-shell">
      <aside className="admin-sidebar">
        <strong>Shubh Lakshmi</strong>
        <nav>{tabs.map((item) => <button key={item} className={tab === item ? "active" : ""} onClick={() => setTab(item)}>{item}</button>)}</nav>
        <button className="logout" onClick={logout}>Logout</button>
      </aside>
      <main className="admin-main">
        <header className="admin-header"><h1>{tab}</h1><span>{admin.email}</span></header>
        {tab === "properties" && <PropertiesManager />}
        {tab === "categories" && <CategoriesManager />}
        {tab === "settings" && <SettingsManager />}
        {tab === "enquiries" && <EnquiriesManager />}
        {tab === "storage" && <StorageManager />}
        {tab === "account" && <AccountManager />}
      </main>
    </div>
  );
}

function PropertiesManager() {
  const [items, setItems] = useState([]);
  const [editing, setEditing] = useState(null);
  const [query, setQuery] = useState("");
  const load = () => api("/api/admin/properties").then(setItems);
  useEffect(load, []);
  const remove = async (item) => {
    if (!window.confirm(`Delete ${item.title}?`)) return;
    await api(`/api/admin/properties/${item._id}`, { method: "DELETE", body: "{}" });
    load();
  };
  const visible = items.filter((item) => `${item.title} ${item.propertyId} ${item.city}`.toLowerCase().includes(query.toLowerCase()));
  return (
    <div>
      <div className="panel-actions"><input placeholder="Search properties" value={query} onChange={(event) => setQuery(event.target.value)} /><button className="button" onClick={() => setEditing({})}>Add property</button></div>
      {editing !== null ? <PropertyForm initial={editing} onCancel={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} /> : <div className="table-wrap"><table><thead><tr><th>Property</th><th>Category</th><th>Purpose</th><th>Status</th><th>Published</th><th></th></tr></thead><tbody>{visible.map((item) => <tr key={item._id}><td><strong>{item.title}</strong><br /><small>{item.propertyId}</small></td><td>{item.category}</td><td>{item.purpose}</td><td>{item.status}</td><td>{item.published ? "Yes" : "No"}</td><td><button onClick={() => setEditing(item)}>Edit</button><button className="danger" onClick={() => remove(item)}>Delete</button></td></tr>)}</tbody></table></div>}
    </div>
  );
}

function Field({ label, children, wide = false }) {
  return <label className={wide ? "field wide" : "field"}><span>{label}</span>{children}</label>;
}

function PropertyForm({ initial, onCancel, onSaved }) {
  const [form, setForm] = useState({
    propertyId: "", title: "", category: "plot", purpose: "sale", description: "",
    status: "available", featured: false, published: true, price: "", rentalPrice: "",
    priceUnit: "INR", negotiable: false, additionalCharges: "", address: "",
    locality: "", city: "", state: "", postalCode: "", country: "India",
    landmarks: "", mapLink: "", totalArea: "", builtUpArea: "", carpetArea: "",
    areaUnit: "sq ft", bedrooms: "", bathrooms: "", balconies: "", floors: "",
    floorNumber: "", furnishing: "", parking: "", facing: "", constructionStatus: "",
    propertyAge: "", contactPerson: "", contactPhone: "",
    alternatePhone: "", contactEmail: "", whatsappNumber: "", images: [],
    ...initial,
    amenities: Array.isArray(initial.amenities) ? initial.amenities.join(", ") : initial.amenities || ""
  });
  const [categories, setCategories] = useState([]);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [progress, setProgress] = useState(0);
  useEffect(() => api("/api/categories").then(setCategories).catch(() => setCategories([])), []);
  const set = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    const payload = { ...form };
    delete payload._id;
    delete payload.createdAt;
    delete payload.updatedAt;
    payload.amenities = payload.amenities.split(",").map((x) => x.trim()).filter(Boolean);
    for (const key of ["price","rentalPrice","totalArea","builtUpArea","carpetArea","bedrooms","bathrooms","balconies","floors","floorNumber"]) {
      if (payload[key] !== "") payload[key] = Number(payload[key]);
      else delete payload[key];
    }
    try {
      if (initial._id) await api(`/api/admin/properties/${initial._id}`, { method: "PUT", body: JSON.stringify(payload) });
      else await api("/api/admin/properties", { method: "POST", body: JSON.stringify(payload) });
      onSaved();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };
  const upload = async (files) => {
    setProgress(1);
    try {
      const assets = await uploadImages(files, "properties", `property:${form.propertyId}`, setProgress);
      set("images", [...(form.images || []), ...assets.map((asset, index) => ({ assetId: asset._id, path: asset.path, alt: "", cover: !(form.images?.length) && index === 0, order: (form.images?.length || 0) + index }))]);
    } catch (err) {
      setError(err.message);
    } finally {
      setProgress(0);
    }
  };
  const isPlot = form.category === "plot";
  return (
    <form className="admin-form" onSubmit={submit}>
      <div className="form-heading"><h2>{initial._id ? "Edit property" : "Create property"}</h2><div><button type="button" className="button secondary" onClick={onCancel}>Cancel</button><button className="button" disabled={saving}>{saving ? "Saving..." : "Save"}</button></div></div>
      {error && <p className="error">{error}</p>}
      <div className="form-grid">
        <Field label="Property title"><input value={form.title} onChange={(e) => set("title", e.target.value)} required /></Field>
        <Field label="Unique property ID"><input value={form.propertyId} onChange={(e) => set("propertyId", e.target.value)} required /></Field>
        <Field label="Category"><select value={form.category} onChange={(e) => set("category", e.target.value)}>{categories.map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}</select></Field>
        <Field label="Listing purpose"><select value={form.purpose} onChange={(e) => set("purpose", e.target.value)}><option value="sale">Sale</option><option value="rent">Rent</option></select></Field>
        <Field label="Status"><select value={form.status} onChange={(e) => set("status", e.target.value)}><option value="available">Available</option><option value="sold">Sold</option><option value="rented">Rented</option><option value="under_offer">Under offer</option></select></Field>
        <Field label="Price"><input type="number" min="0" value={form.price} onChange={(e) => set("price", e.target.value)} /></Field>
        <Field label="Rental price"><input type="number" min="0" value={form.rentalPrice} onChange={(e) => set("rentalPrice", e.target.value)} /></Field>
        <Field label="Price unit"><input value={form.priceUnit} onChange={(e) => set("priceUnit", e.target.value)} /></Field>
        <Field label="Additional charges"><input value={form.additionalCharges} onChange={(e) => set("additionalCharges", e.target.value)} /></Field>
        <Field label="Address" wide><input value={form.address} onChange={(e) => set("address", e.target.value)} /></Field>
        <Field label="Nearby landmarks" wide><input value={form.landmarks} onChange={(e) => set("landmarks", e.target.value)} /></Field>
        <Field label="Locality"><input value={form.locality} onChange={(e) => set("locality", e.target.value)} /></Field>
        <Field label="City"><input value={form.city} onChange={(e) => set("city", e.target.value)} /></Field>
        <Field label="State"><input value={form.state} onChange={(e) => set("state", e.target.value)} /></Field>
        <Field label="Postal code"><input value={form.postalCode} onChange={(e) => set("postalCode", e.target.value)} /></Field>
        <Field label="Country"><input value={form.country} onChange={(e) => set("country", e.target.value)} /></Field>
        <Field label="Google Maps link" wide><input type="url" value={form.mapLink} onChange={(e) => set("mapLink", e.target.value)} /></Field>
        <Field label="Description" wide><textarea rows="5" value={form.description} onChange={(e) => set("description", e.target.value)} /></Field>
        <Field label="Total area"><input type="number" min="0" value={form.totalArea} onChange={(e) => set("totalArea", e.target.value)} /></Field>
        <Field label="Built-up area"><input type="number" min="0" value={form.builtUpArea} onChange={(e) => set("builtUpArea", e.target.value)} /></Field>
        <Field label="Carpet area"><input type="number" min="0" value={form.carpetArea} onChange={(e) => set("carpetArea", e.target.value)} /></Field>
        <Field label="Area unit"><input value={form.areaUnit} onChange={(e) => set("areaUnit", e.target.value)} /></Field>
        {!isPlot && <><Field label="Bedrooms"><input type="number" min="0" value={form.bedrooms} onChange={(e) => set("bedrooms", e.target.value)} /></Field><Field label="Bathrooms"><input type="number" min="0" value={form.bathrooms} onChange={(e) => set("bathrooms", e.target.value)} /></Field><Field label="Balconies"><input type="number" min="0" value={form.balconies} onChange={(e) => set("balconies", e.target.value)} /></Field></>}
        <Field label="Floors"><input type="number" min="0" value={form.floors} onChange={(e) => set("floors", e.target.value)} /></Field>
        <Field label="Floor number"><input type="number" value={form.floorNumber} onChange={(e) => set("floorNumber", e.target.value)} /></Field>
        <Field label="Furnishing"><select value={form.furnishing} onChange={(e) => set("furnishing", e.target.value)}><option value="">Not specified</option><option value="unfurnished">Unfurnished</option><option value="semi_furnished">Semi furnished</option><option value="fully_furnished">Fully furnished</option></select></Field>
        <Field label="Parking"><input value={form.parking} onChange={(e) => set("parking", e.target.value)} /></Field>
        <Field label="Facing"><input value={form.facing} onChange={(e) => set("facing", e.target.value)} /></Field>
        <Field label="Construction status"><input value={form.constructionStatus} onChange={(e) => set("constructionStatus", e.target.value)} /></Field>
        <Field label="Property age"><input value={form.propertyAge} onChange={(e) => set("propertyAge", e.target.value)} /></Field>
        <Field label="Amenities (comma separated)" wide><input value={form.amenities} onChange={(e) => set("amenities", e.target.value)} /></Field>
        <Field label="Contact person"><input value={form.contactPerson} onChange={(e) => set("contactPerson", e.target.value)} /></Field>
        <Field label="Contact phone"><input value={form.contactPhone} onChange={(e) => set("contactPhone", e.target.value)} /></Field>
        <Field label="Alternate phone"><input value={form.alternatePhone} onChange={(e) => set("alternatePhone", e.target.value)} /></Field>
        <Field label="Contact email"><input type="email" value={form.contactEmail} onChange={(e) => set("contactEmail", e.target.value)} /></Field>
        <Field label="WhatsApp number"><input value={form.whatsappNumber} onChange={(e) => set("whatsappNumber", e.target.value)} /></Field>
        <Field label="Negotiable"><input type="checkbox" checked={form.negotiable} onChange={(e) => set("negotiable", e.target.checked)} /></Field>
        <Field label="Featured"><input type="checkbox" checked={form.featured} onChange={(e) => set("featured", e.target.checked)} /></Field>
        <Field label="Published"><input type="checkbox" checked={form.published} onChange={(e) => set("published", e.target.checked)} /></Field>
      </div>
      <section className="image-manager">
        <h3>Property images</h3>
        <label
          className="drop-zone"
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault();
            upload([...event.dataTransfer.files]);
          }}
        >
          Drop images here or choose files
          <input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={(e) => upload([...e.target.files])} />
        </label>
        {progress > 0 && <progress value={progress} max="100">{progress}%</progress>}
        <div className="image-list">{(form.images || []).map((image, index) => <div className="image-item" key={image.path}><img src={`/${image.path}`} alt="" /><input value={image.alt || ""} onChange={(e) => set("images", form.images.map((item, i) => i === index ? { ...item, alt: e.target.value } : item))} placeholder="Alt text" /><label><input type="radio" name="cover" checked={image.cover} onChange={() => set("images", form.images.map((item, i) => ({ ...item, cover: i === index })))} /> Cover</label><label>Replace<input type="file" accept="image/jpeg,image/png,image/webp" onChange={async (e) => { const file=e.target.files[0]; if(!file)return; try { const assets=await uploadImages([file],"properties",`property:${form.propertyId}`,setProgress); set("images",form.images.map((item,i)=>i===index?{assetId:assets[0]._id,path:assets[0].path,alt:item.alt||"",cover:item.cover,order:item.order}:item)); } catch(err){setError(err.message);} }} /></label><button type="button" disabled={index === 0} onClick={() => { const next=[...form.images]; [next[index],next[index-1]]=[next[index-1],next[index]]; set("images",next); }}>Move left</button><button type="button" disabled={index === form.images.length - 1} onClick={() => { const next=[...form.images]; [next[index],next[index+1]]=[next[index+1],next[index]]; set("images",next); }}>Move right</button><button type="button" onClick={() => set("images", form.images.filter((_, i) => i !== index))}>Remove</button></div>)}</div>
      </section>
    </form>
  );
}

function CategoriesManager() {
  const [items, setItems] = useState([]);
  const [form, setForm] = useState(null);
  const load = () => api("/api/admin/categories").then(setItems);
  useEffect(load, []);
  const save = async (event) => {
    event.preventDefault();
    const payload = { ...form };
    delete payload._id;
    if (form._id) await api(`/api/admin/categories/${form._id}`, { method: "PUT", body: JSON.stringify(payload) });
    else await api("/api/admin/categories", { method: "POST", body: JSON.stringify(payload) });
    setForm(null); load();
  };
  const remove = async (item) => {
    if (window.confirm(`Delete ${item.name}?`)) {
      await api(`/api/admin/categories/${item._id}`, { method: "DELETE", body: "{}" }); load();
    }
  };
  return <div><div className="panel-actions"><button className="button" onClick={() => setForm({ slug:"",name:"",description:"",enabled:true,order:0,imagePath:"" })}>Add category</button></div>{form &&   <form className="admin-form" onSubmit={save}><div className="form-grid"><Field label="Slug"><input value={form.slug} onChange={(e)=>setForm({...form,slug:e.target.value})} required /></Field><Field label="Name"><input value={form.name} onChange={(e)=>setForm({...form,name:e.target.value})} required /></Field><Field label="Description" wide><textarea value={form.description} onChange={(e)=>setForm({...form,description:e.target.value})} /></Field><Field label="Image path"><input value={form.imagePath} onChange={(e)=>setForm({...form,imagePath:e.target.value})} /></Field><Field label="Upload category image"><input type="file" accept="image/jpeg,image/png,image/webp" onChange={async(e)=>{const file=e.target.files[0];if(!file)return;const assets=await uploadImages([file],"branding",`category:${form.slug}`);setForm({...form,imagePath:assets[0].path});}} /></Field><Field label="Order"><input type="number" value={form.order} onChange={(e)=>setForm({...form,order:Number(e.target.value)})} /></Field></div><button className="button">Save</button><button type="button" className="button secondary" onClick={()=>setForm(null)}>Cancel</button></form>}<div className="table-wrap"><table><thead><tr><th>Name</th><th>Slug</th><th>Enabled</th><th></th></tr></thead><tbody>{items.map((item)=><tr key={item._id}><td>{item.name}</td><td>{item.slug}</td><td>{item.enabled?"Yes":"No"}</td><td><button onClick={()=>setForm(item)}>Edit</button><button className="danger" onClick={()=>remove(item)}>Delete</button></td></tr>)}</tbody></table></div></div>;
}

function SettingsManager() {
  const [form, setForm] = useState(null);
  const [message, setMessage] = useState("");
  useEffect(() => api("/api/admin/settings").then(setForm), []);
  const set = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const save = async (event) => {
    event.preventDefault();
    await api("/api/admin/settings", { method:"PUT", body:JSON.stringify(form) });
    setMessage("Settings saved");
  };
  if (!form) return <p>Loading settings...</p>;
  const fields = [
    ["businessName","Business name"],["websiteTitle","Website title"],["mainPhone","Main phone"],["emergencyPhone","Emergency phone"],["alternatePhones","Alternate phones"],["mainEmail","Main business email"],["contactEmail","Contact email"],["whatsappNumber","WhatsApp number"],["whatsappGroupUrl","WhatsApp group URL"],["address","Business address"],["mapLink","Google Maps link"],["operatingHours","Operating hours"],["socialLinks","Social media links"],["heroTitle","Hero title"],["heroDescription","Hero description"],["promotionalMessage","Promotional message"],["ctaText","CTA text"],["ctaLink","CTA link"],["navHomeLabel","Home navigation label"],["navPropertiesLabel","Properties navigation label"],["navContactLabel","Contact navigation label"],["contactPageTitle","Contact page title"],["contactPageDescription","Contact page description"],["footerContent","Footer content"],["copyrightText","Copyright text"],["seoTitle","SEO title"],["seoDescription","SEO description"],["primaryColor","Primary color"],["secondaryColor","Secondary color"],["accentColor","Accent color"],["backgroundColor","Background color"],["textColor","Text color"],["logoPath","Logo path"],["faviconPath","Favicon path"],["heroImagePath","Hero image path"],["ogImagePath","Open Graph image path"]
  ];
  return <form className="admin-form" onSubmit={save}><div className="form-heading"><h2>Website settings</h2><button className="button">Save settings</button></div>{message && <p className="success">{message}</p>}<div className="form-grid">{fields.map(([key,label]) => <Field key={key} label={label} wide={["heroDescription","footerContent","contactPageDescription","seoDescription","socialLinks","address"].includes(key)}><input value={form[key] || ""} onChange={(e)=>set(key,e.target.value)} /></Field>)}</div><h3>Image uploads</h3><div className="form-grid">{[["logoPath","Logo"],["faviconPath","Favicon"],["heroImagePath","Hero image"],["ogImagePath","Open Graph image"]].map(([key,label]) => <Field key={key} label={label}><input type="file" accept="image/jpeg,image/png,image/webp" onChange={async(e)=>{const file=e.target.files[0];if(!file)return;const assets=await uploadImages([file],"branding","settings");set(key,assets[0].path);}} /></Field>)}</div></form>;
}

function EnquiriesManager() {
  const [items,setItems]=useState([]);
  useEffect(()=>api("/api/admin/enquiries").then(setItems),[]);
  return <div className="table-wrap"><table><thead><tr><th>Name</th><th>Email</th><th>Phone</th><th>Message</th><th>Date</th></tr></thead><tbody>{items.map((item)=><tr key={item._id}><td>{item.name}</td><td>{item.email}</td><td>{item.phone}</td><td>{item.message}</td><td>{new Date(item.createdAt).toLocaleString()}</td></tr>)}</tbody></table></div>;
}

function StorageManager() {
  const [data,setData]=useState(null);
  const load=()=>api("/api/admin/storage").then(setData);
  useEffect(load,[]);
  const remove=async(item)=>{
    if(!window.confirm(`Delete unused image ${item.path}?`)) return;
    await api(`/api/admin/uploads/${item._id}`,{method:"DELETE",body:"{}"});
    load();
  };
  if(!data)return <p>Loading storage...</p>;
  const gb=(bytes)=>`${(bytes/1e9).toFixed(2)} GB`;
  return <div><div className="storage-summary"><div><span>Total limit</span><strong>{gb(data.limit)}</strong></div><div><span>Used</span><strong>{gb(data.used)}</strong></div><div><span>Remaining</span><strong>{gb(data.remaining)}</strong></div><div><span>Used</span><strong>{data.percentage.toFixed(2)}%</strong></div><div><span>Files</span><strong>{data.fileCount}</strong></div><div><span>Uploaded images</span><strong>{data.imageCount}</strong></div></div>{data.percentage>=80&&<p className="warning">Storage warning: usage is at {data.percentage.toFixed(1)}%.</p>}<h2>Usage by category</h2><div className="category-usage">{Object.entries(data.categories).map(([key,value])=> <span key={key}>{key}: {gb(value)}</span>)}</div><h2>Large files</h2><div className="table-wrap"><table><thead><tr><th>Path</th><th>Size</th></tr></thead><tbody>{data.largeFiles.map((item)=><tr key={item.path}><td>{item.path}</td><td>{gb(item.size)}</td></tr>)}</tbody></table></div><h2>Unused image files</h2><div className="table-wrap"><table><thead><tr><th>Path</th><th>Size</th><th></th></tr></thead><tbody>{data.unused.map((item)=><tr key={item._id}><td>{item.path}</td><td>{(item.size/1024).toFixed(1)} KB</td><td><button className="danger" onClick={()=>remove(item)}>Delete</button></td></tr>)}</tbody></table></div><h2>Orphan paths</h2><ul>{data.orphanPaths.map((item)=><li key={item}>{item}</li>)}</ul></div>;
}

function AccountManager() {
  const [message,setMessage]=useState("");
  const [error,setError]=useState("");
  const submit=async(event)=>{
    event.preventDefault();
    setError("");setMessage("");
    const form=new FormData(event.currentTarget);
    try{
      await api("/api/admin/account",{method:"PUT",body:JSON.stringify(Object.fromEntries(form))});
      setMessage("Account updated. Please sign in again.");
      event.currentTarget.reset();
    }catch(err){setError(err.message);}
  };
  return <form className="admin-form account-form" onSubmit={submit}><h2>Change administrator account</h2><p>Reauthentication is required.</p><Field label="Current password"><input name="currentPassword" type="password" required /></Field><Field label="New email"><input name="email" type="email" /></Field><Field label="New password"><input name="password" type="password" minLength="12" /></Field>{message&&<p className="success">{message}</p>}{error&&<p className="error">{error}</p>}<button className="button">Update account</button></form>;
}

function App() {
  const settings = useSettings();
  return (
    <Routes>
      <Route path="/admin" element={<AdminApp />} />
      <Route path="/admin/*" element={<AdminApp />} />
      <Route path="/login" element={<Navigate to="/admin" replace />} />
      <Route path="*" element={
        <PublicLayout settings={settings}>
          <Routes>
            <Route path="/" element={<Home settings={settings} />} />
            <Route path="/properties" element={<Properties />} />
            <Route path="/properties/:propertyId" element={<PropertyDetails settings={settings} />} />
            <Route path="/contact" element={<Contact settings={settings} />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </PublicLayout>
      } />
    </Routes>
  );
}

export default App;
