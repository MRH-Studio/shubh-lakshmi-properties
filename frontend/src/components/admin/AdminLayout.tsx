import { useState } from "react";
import { NavLink, Outlet } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Building2, ExternalLink, HardDrive, Layers, Loader2, Lock, LogOut, Mail, Menu, MessageSquare, PlusCircle, Settings, UserCog } from "lucide-react";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Toaster } from "@/components/ui/sonner";
import { apiGet, apiPost, ApiError } from "@/lib/api";
import { errorMessage } from "@/lib/format";
import { endSession } from "@/lib/session";
import { queryClient } from "@/lib/queryClient";
import type { AdminUser, EnquiryList } from "@/lib/types";
import { inputCls } from "./shared";

const NAV = [
  { to: "/admin/properties", label: "Properties", icon: Building2, end: true },
  { to: "/admin/properties/new", label: "Add Property", icon: PlusCircle },
  { to: "/admin/enquiries", label: "Enquiries", icon: MessageSquare },
  { to: "/admin/categories", label: "Categories", icon: Layers },
  { to: "/admin/settings", label: "Website Settings", icon: Settings },
  { to: "/admin/storage", label: "Storage", icon: HardDrive },
  { to: "/admin/account", label: "My Account", icon: UserCog },
];

function AdminLogin() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [fieldErr, setFieldErr] = useState<{ email?: string; password?: string }>({});
  const login = useMutation({
    mutationFn: () => apiPost<{ user: AdminUser }>("/admin/login", { email: email.trim(), password }),
    onSuccess: async () => {
      // Drop any cached data from a previous session, then re-check who is signed in.
      queryClient.removeQueries({ predicate: (q) => q.queryKey[0] !== "admin-me" });
      await queryClient.refetchQueries({ queryKey: ["admin-me"] });
    },
    onError: (err) => setError(err instanceof ApiError && err.status === 401 ? "Invalid email or password" : errorMessage(err, "Login failed")),
  });
  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const fe: typeof fieldErr = {};
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) fe.email = "Enter a valid email address";
    if (!password) fe.password = "Enter your password";
    setFieldErr(fe);
    if (Object.keys(fe).length === 0) login.mutate();
  }
  return (
    <div className="flex min-h-screen items-center justify-center bg-cream px-4 py-12">
      <form onSubmit={submit} noValidate className="w-full max-w-sm rounded-xl border border-line bg-white p-7 shadow-lg" data-testid="admin-login-form">
        <h1 className="text-center font-heading text-2xl font-bold text-maroon">Admin Sign In</h1>
        <p className="mt-1 text-center text-sm text-ink-muted">Website management</p>
        {error && <p role="alert" className="mt-5 rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive" data-testid="admin-login-error">{error}</p>}
        <div className="mt-5 space-y-4">
          <div>
            <label htmlFor="admin-email" className="mb-1.5 block text-sm font-medium">Email address</label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-muted" aria-hidden />
              <input id="admin-email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} className={`${inputCls} h-11 pl-9`} data-testid="admin-login-email-input" />
            </div>
            {fieldErr.email && <p className="mt-1 text-xs text-destructive" data-testid="admin-login-email-error">{fieldErr.email}</p>}
          </div>
          <div>
            <label htmlFor="admin-password" className="mb-1.5 block text-sm font-medium">Password</label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-muted" aria-hidden />
              <input id="admin-password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className={`${inputCls} h-11 pl-9`} data-testid="admin-login-password-input" />
            </div>
            {fieldErr.password && <p className="mt-1 text-xs text-destructive" data-testid="admin-login-password-error">{fieldErr.password}</p>}
          </div>
        </div>
        <button type="submit" disabled={login.isPending} className="mt-6 inline-flex h-11 w-full items-center justify-center gap-2 rounded-md bg-maroon font-semibold text-white transition-colors hover:bg-maroon-dark disabled:opacity-70" data-testid="admin-login-submit-button">
          {login.isPending && <Loader2 className="size-4 animate-spin" />} Login
        </button>
      </form>
      <Toaster richColors />
    </div>
  );
}

function SidebarNav({ unread, onNavigate }: { unread: number; onNavigate?: () => void }) {
  return (
    <nav className="flex flex-col gap-1 p-3" aria-label="Admin">
      {NAV.map(({ to, label, icon: Icon, end }) => (
        <NavLink
          key={to}
          to={to}
          end={end}
          onClick={onNavigate}
          className={({ isActive }) =>
            `flex items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium transition-colors ${isActive ? "bg-maroon text-white" : "text-white/80 hover:bg-white/10 hover:text-white"}`
          }
          data-testid={`admin-nav-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}
        >
          <Icon className="size-4" aria-hidden />
          <span className="flex-1">{label}</span>
          {label === "Enquiries" && unread > 0 && <span className="rounded-full bg-gold px-2 text-xs font-bold text-[#1E0505]" data-testid="admin-nav-unread-badge">{unread}</span>}
        </NavLink>
      ))}
    </nav>
  );
}

export default function AdminLayout() {
  const [open, setOpen] = useState(false);
  const me = useQuery({
    queryKey: ["admin-me"],
    queryFn: () => apiGet<{ user: AdminUser }>("/admin/me"),
    retry: false,
    staleTime: 60_000,
  });
  const enquiries = useQuery({
    queryKey: ["admin-enquiries", "badge"],
    queryFn: () => apiGet<EnquiryList>("/admin/enquiries?limit=1"),
    enabled: me.isSuccess,
    refetchInterval: 60_000,
  });

  if (me.isPending) {
    return <div className="flex min-h-screen items-center justify-center bg-cream"><Loader2 className="size-6 animate-spin text-maroon" /></div>;
  }
  if (me.isError) {
    if (me.error instanceof ApiError && me.error.status === 401) return <AdminLogin />;
    return (
      <div className="flex min-h-screen items-center justify-center bg-cream px-4 text-center" data-testid="admin-unavailable">
        <p className="text-ink-muted">The admin service is unavailable right now. Please try again shortly.</p>
      </div>
    );
  }
  const unread = enquiries.data?.unread ?? 0;
  const brand = (
    <div className="border-b border-white/10 px-5 py-5">
      <p className="font-heading text-lg font-bold text-gold">Shubh Lakshmi</p>
      <p className="text-xs text-white/60">Website admin</p>
    </div>
  );
  return (
    <div className="min-h-screen bg-[#F8F6F0]">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col bg-sidebar lg:flex">
        {brand}
        <SidebarNav unread={unread} />
      </aside>
      <div className="lg:pl-60">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b border-line bg-white px-4 sm:px-6">
          <div className="flex items-center gap-2">
            <Sheet open={open} onOpenChange={setOpen}>
              <SheetTrigger className="inline-flex size-9 items-center justify-center rounded-md border border-line lg:hidden" aria-label="Open admin menu" data-testid="admin-mobile-menu-button">
                <Menu className="size-4" />
              </SheetTrigger>
              <SheetContent side="left" className="w-64 bg-sidebar p-0 text-white" data-testid="admin-mobile-menu">
                <SheetTitle className="sr-only">Admin menu</SheetTitle>
                {brand}
                <SidebarNav unread={unread} onNavigate={() => setOpen(false)} />
              </SheetContent>
            </Sheet>
            <span className="hidden text-sm text-ink-muted sm:inline" data-testid="admin-current-user">Signed in as <strong className="text-ink">{me.data.user.email}</strong></span>
          </div>
          <div className="flex items-center gap-2">
            <a href="/" target="_blank" rel="noopener noreferrer" className="inline-flex h-9 items-center gap-1.5 rounded-md border border-line px-3 text-sm hover:bg-cream-deep" data-testid="admin-view-site-link">
              <ExternalLink className="size-3.5" /> <span className="hidden sm:inline">View site</span>
            </a>
            <button type="button" onClick={() => endSession("/admin")} className="inline-flex h-9 items-center gap-1.5 rounded-md bg-maroon px-3 text-sm font-semibold text-white hover:bg-maroon-dark" data-testid="admin-logout-button">
              <LogOut className="size-3.5" /> Logout
            </button>
          </div>
        </header>
        <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
          <Outlet />
        </main>
      </div>
      <Toaster richColors />
    </div>
  );
}
