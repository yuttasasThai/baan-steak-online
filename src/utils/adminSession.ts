// In-memory admin bearer token helper.
// Persistent authentication across browser/PWA restarts is handled strictly via
// the server-issued HttpOnly cookie (never persisted in localStorage/sessionStorage).

let memoryAdminToken: string | null = null;

export function getAdminMemoryToken(): string | null {
  return memoryAdminToken;
}

export function setAdminMemoryToken(token: string | null): void {
  memoryAdminToken = token && token.trim() ? token.trim() : null;
}

export function clearAdminMemoryToken(): void {
  memoryAdminToken = null;
}

export function clearLegacyAdminStorage(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage?.removeItem('admin_session_token');
    window.localStorage?.removeItem('admin_session_token');
  } catch {
    // Ignore storage access errors in restricted privacy contexts
  }
}
