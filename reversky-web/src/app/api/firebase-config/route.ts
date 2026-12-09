import { NextResponse } from "next/server";

/**
 * Public Firebase Web configuration for "Continue with Google", read on the server.
 *
 * The hosted JSON on Firebase Hosting only answers CORS for http://localhost:3000, so the browser cannot
 * read it from any other origin or port. Next fetches it here instead and serves it same-origin, along with
 * the project's authorized domains, so the button shows only where Firebase will accept the popup.
 * None of these values is a secret: they end up in every browser that signs in with Google.
 */

const PROJECT_ID = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "reversky-595e8";
const AUTH_DOMAIN = process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || PROJECT_ID + ".firebaseapp.com";
const HOSTED_CONFIG_URL = "https://reversky-595e8-web-config.web.app/firebase-web.json";
const CACHE_MS = 10 * 60 * 1000;
const RETRY_MS = 30 * 1000;

type FirebaseWebConfig = {
  apiKey: string;
  appId: string;
  projectId: string;
  authDomain: string;
  /** Null when Firebase could not be asked: the browser then shows the button anyway. */
  authorizedDomains: string[] | null;
};

let cached: { value: FirebaseWebConfig | null; expires: number } | null = null;
let pending: Promise<FirebaseWebConfig | null> | null = null;

const isApiKey = (value: unknown): value is string => typeof value === "string" && /^AIza[\w-]{35}$/.test(value);
const isAppId = (value: unknown): value is string => typeof value === "string" && /^1:\d+:web:[a-f0-9]+$/.test(value);

async function fetchJson(url: string): Promise<unknown> {
  const response = await fetch(url, { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(4_000) });
  return response.ok ? response.json() : null;
}

/** Web key and app id: explicit environment values first, otherwise the hosted demo configuration. */
async function webKeys(): Promise<{ apiKey: string; appId: string } | null> {
  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
  const appId = process.env.NEXT_PUBLIC_FIREBASE_APP_ID;
  if (apiKey && appId) return { apiKey, appId };
  if (apiKey || appId || PROJECT_ID !== "reversky-595e8") return null;

  const hosted = await fetchJson(HOSTED_CONFIG_URL) as { apiKey?: unknown; appId?: unknown } | null;
  if (!isApiKey(hosted?.apiKey) || !isAppId(hosted.appId)) return null;
  return { apiKey: hosted.apiKey, appId: hosted.appId };
}

async function authorizedDomains(apiKey: string): Promise<string[] | null> {
  const project = await fetchJson(
    "https://identitytoolkit.googleapis.com/v1/projects?key=" + encodeURIComponent(apiKey),
  ) as { authorizedDomains?: unknown } | null;
  const domains = project?.authorizedDomains;
  return Array.isArray(domains) ? domains.filter((domain): domain is string => typeof domain === "string") : null;
}

async function load(): Promise<FirebaseWebConfig | null> {
  const keys = await webKeys();
  if (!keys) return null;
  return { ...keys, projectId: PROJECT_ID, authDomain: AUTH_DOMAIN, authorizedDomains: await authorizedDomains(keys.apiKey).catch(() => null) };
}

export async function GET() {
  if (!cached || cached.expires <= Date.now()) {
    pending ??= load().catch(() => null).finally(() => {
      pending = null;
    });
    const value = await pending;
    cached = { value, expires: Date.now() + (value ? CACHE_MS : RETRY_MS) };
  }

  if (!cached.value) return NextResponse.json({ code: "GOOGLE_SIGN_IN_UNAVAILABLE" }, { status: 503 });
  return NextResponse.json(cached.value, { headers: { "Cache-Control": "public, max-age=600" } });
}
