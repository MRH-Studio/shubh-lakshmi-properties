import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query";
import { ApiError } from "./api";

// When an admin session expires mid-use, any 401 flips the admin gate back to the
// login form (the ["admin-me"] query refetches and fails with 401).
function onAuthError(err: unknown) {
  if (err instanceof ApiError && err.status === 401 && window.location.pathname.startsWith("/admin")) {
    const me = queryClient.getQueryState(["admin-me"]);
    if (me?.status === "success") queryClient.invalidateQueries({ queryKey: ["admin-me"] });
  }
}

// Exported so lib/session can wipe it at session boundaries — cached data outlives logout.
export const queryClient: QueryClient = new QueryClient({
  queryCache: new QueryCache({ onError: onAuthError }),
  mutationCache: new MutationCache({ onError: onAuthError }),
});
