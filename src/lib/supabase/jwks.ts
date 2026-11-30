export interface JwkKey {
  kty: 'RSA' | 'EC' | 'oct' | (string & {});
  key_ops: string[];
  kid?: string;
  alg?: string;
  [key: string]: unknown;
}

export interface JwksResponse {
  keys: JwkKey[];
}

const JWKS_TTL_MS = 10 * 60 * 1000;

let cachedJwks: JwksResponse | null = null;
let cachedAt = 0;
let inFlightFetch: Promise<JwksResponse | undefined> | null = null;

/**
 * Fetches and caches Supabase's public JWKS keys in module memory (10m TTL)
 * so middleware/proxy and RSC auth checks verify asymmetric JWTs locally with zero network RTT.
 */
export async function getCachedJwks(): Promise<JwksResponse | undefined> {
  const now = Date.now();
  if (cachedJwks && cachedAt + JWKS_TTL_MS > now) {
    return cachedJwks;
  }

  if (inFlightFetch) {
    return inFlightFetch;
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!supabaseUrl) {
    return undefined;
  }

  inFlightFetch = (async () => {
    try {
      const res = await fetch(`${supabaseUrl}/auth/v1/.well-known/jwks.json`, {
        next: { revalidate: 600 },
      });
      if (!res.ok) return cachedJwks || undefined;
      const json = (await res.json()) as JwksResponse;
      if (Array.isArray(json?.keys) && json.keys.length > 0) {
        cachedJwks = json;
        cachedAt = Date.now();
        return json;
      }
      return cachedJwks || undefined;
    } catch {
      return cachedJwks || undefined;
    } finally {
      inFlightFetch = null;
    }
  })();

  return inFlightFetch;
}
