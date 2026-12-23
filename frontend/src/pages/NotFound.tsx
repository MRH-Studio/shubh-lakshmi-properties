import { Link } from "react-router-dom";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-24 text-center" data-testid="not-found-page">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-gold-dark">404</p>
      <h1 className="mt-2 font-heading text-4xl font-bold text-maroon">Page not found</h1>
      <p className="mt-3 text-ink-muted">The page you are looking for does not exist or has moved.</p>
      <Link to="/" className="mt-8 inline-flex h-11 items-center rounded-md bg-maroon px-6 font-semibold text-white" data-testid="not-found-home-link">Go to homepage</Link>
    </div>
  );
}
