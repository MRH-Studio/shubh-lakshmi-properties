import { Navigate, Routes, Route } from "react-router-dom";
import SiteLayout from "@/components/site/SiteLayout";
import AdminLayout from "@/components/admin/AdminLayout";
import Home from "@/pages/Home";
import Properties from "@/pages/Properties";
import PropertyDetail from "@/pages/PropertyDetail";
import Contact from "@/pages/Contact";
import NotFound from "@/pages/NotFound";
import AdminProperties from "@/pages/admin/AdminProperties";
import AdminPropertyForm from "@/pages/admin/AdminPropertyForm";
import AdminEnquiries from "@/pages/admin/AdminEnquiries";
import AdminCategories from "@/pages/admin/AdminCategories";
import AdminSettings from "@/pages/admin/AdminSettings";
import AdminStorage from "@/pages/admin/AdminStorage";
import AdminAccount from "@/pages/admin/AdminAccount";

// One <Route> per page in src/pages; BrowserRouter already wraps this in main.tsx.
export default function App() {
  return (
    <Routes>
      <Route element={<SiteLayout />}>
        <Route path="/" element={<Home />} />
        <Route path="/properties" element={<Properties />} />
        <Route path="/properties/:id" element={<PropertyDetail />} />
        <Route path="/contact" element={<Contact />} />
        {/* The original public /login had no public accounts; admin sign-in lives only at /admin. */}
        <Route path="/login" element={<Navigate to="/" replace />} />
        <Route path="*" element={<NotFound />} />
      </Route>
      <Route path="/admin" element={<AdminLayout />}>
        <Route index element={<Navigate to="/admin/properties" replace />} />
        <Route path="properties" element={<AdminProperties />} />
        <Route path="properties/new" element={<AdminPropertyForm />} />
        <Route path="properties/:pid" element={<AdminPropertyForm />} />
        <Route path="enquiries" element={<AdminEnquiries />} />
        <Route path="categories" element={<AdminCategories />} />
        <Route path="settings" element={<AdminSettings />} />
        <Route path="storage" element={<AdminStorage />} />
        <Route path="account" element={<AdminAccount />} />
        <Route path="*" element={<Navigate to="/admin/properties" replace />} />
      </Route>
    </Routes>
  );
}
