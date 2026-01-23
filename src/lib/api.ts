/**
 * API configuration for cross-origin requests to api.lindr.io
 */

export const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000/api';

/**
 * Client-side fetch wrapper that includes the Clerk session token.
 * Use this in client components ("use client") for authenticated API calls.
 *
 * @param path - API path (e.g., '/v1/sessions')
 * @param options - Fetch options
 * @param getToken - Clerk's getToken function from useAuth()
 */
export async function apiFetch(
  path: string,
  options?: RequestInit,
  getToken?: () => Promise<string | null>
): Promise<Response> {
  const headers: HeadersInit = {
    'Content-Type': 'application/json',
    ...options?.headers,
  };

  // Add authorization header if getToken is provided
  if (getToken) {
    const token = await getToken();
    if (token) {
      (headers as Record<string, string>)['Authorization'] = `Bearer ${token}`;
    }
  }

  return fetch(`${API_URL}${path}`, {
    ...options,
    headers,
    credentials: 'include',
  });
}

/**
 * Create a pre-configured fetch function with the token getter.
 * Useful for components that need to make multiple API calls.
 *
 * @example
 * const { getToken } = useAuth();
 * const api = createApiFetcher(getToken);
 * const res = await api('/v1/sessions');
 */
export function createApiFetcher(getToken: () => Promise<string | null>) {
  return (path: string, options?: RequestInit) => apiFetch(path, options, getToken);
}
