import { NextRequest, NextResponse } from "next/server";
import { apiRequest, type ApiRequestOptions } from "@/lib/api/client";
import { ACCESS_COOKIE, REFRESH_COOKIE, callWithSession, clearSessionCookies, setSessionCookies } from "@/lib/api/session";

type Method = NonNullable<ApiRequestOptions["method"]>;
type AllowedRoute = { method: Method; pattern: RegExp; anonymous?: boolean; multipart?: boolean };
const MAX_MULTIPART_BYTES = 4 * 1024 * 1024;

/**
 * Spring endpoints the browser may reach through this BFF route, with the token from the HttpOnly cookies.
 * Anything not listed here answers 404 without calling the API.
 */
const ALLOWED_ROUTES: AllowedRoute[] = [
  { method: "GET", pattern: /^notifications$/ },
  { method: "GET", pattern: /^notifications\/unread-count$/ },
  { method: "POST", pattern: /^notifications\/\d+\/read$/ },
  { method: "POST", pattern: /^notifications\/read-all$/ },
  // Catalog (public: sent with the token when there is a session)
  { method: "GET", pattern: /^cards$/, anonymous: true },
  { method: "GET", pattern: /^cards\/\d+$/, anonymous: true },
  { method: "GET", pattern: /^factions$/, anonymous: true },
  { method: "GET", pattern: /^rarities$/, anonymous: true },
  { method: "GET", pattern: /^rules$/, anonymous: true },
  { method: "GET", pattern: /^packs$/, anonymous: true },
  // Backoffice. Spring authorizes every admin request.
  { method: "GET", pattern: /^admin\/cards$/ },
  { method: "POST", pattern: /^admin\/cards$/, multipart: true },
  { method: "PUT", pattern: /^admin\/cards\/\d+$/ },
  { method: "POST", pattern: /^admin\/cards\/\d+\/image$/, multipart: true },
  { method: "PUT", pattern: /^admin\/cards\/\d+\/tags$/ },
  { method: "POST", pattern: /^admin\/cards\/\d+\/(?:activate|deactivate)$/ },
  { method: "GET", pattern: /^admin\/(?:tags|effects)$/ },
  { method: "GET", pattern: /^admin\/packs$/ },
  { method: "POST", pattern: /^admin\/packs$/ },
  { method: "PUT", pattern: /^admin\/packs\/\d+$/ },
  { method: "POST", pattern: /^admin\/packs\/\d+\/(?:activate|deactivate)$/ },
  // Shop and inventory
  { method: "GET", pattern: /^inventory$/ },
  { method: "POST", pattern: /^packs\/\d+\/purchase$/ },
  { method: "POST", pattern: /^inventory\/packs\/\d+\/open$/ },
  // Missions
  { method: "GET", pattern: /^missions$/ },
  { method: "POST", pattern: /^missions\/\d+\/claim$/ },
  // Collection
  { method: "GET", pattern: /^collection$/ },
  { method: "GET", pattern: /^collection\/summary$/ },
  { method: "GET", pattern: /^users\/\d+\/collection$/ },
  // Trades
  { method: "GET", pattern: /^trades$/ },
  { method: "POST", pattern: /^trades$/ },
  { method: "GET", pattern: /^trades\/[0-9a-f-]{36}$/i },
  { method: "POST", pattern: /^trades\/[0-9a-f-]{36}\/(accept|counter|reject)$/i },
  // Decks
  { method: "GET", pattern: /^decks$/ },
  { method: "GET", pattern: /^decks\/rules$/ },
  { method: "GET", pattern: /^decks\/\d+$/ },
  { method: "POST", pattern: /^decks$/ },
  { method: "POST", pattern: /^decks\/validate$/ },
  { method: "PUT", pattern: /^decks\/\d+$/ },
  { method: "DELETE", pattern: /^decks\/\d+$/ },
  // Friends, challenges, matchmaking and battle history
  { method: "GET", pattern: /^friends$/ },
  { method: "GET", pattern: /^friends\/requests$/ },
  { method: "POST", pattern: /^friends\/requests$/ },
  { method: "POST", pattern: /^friends\/requests\/\d+\/(accept|reject)$/ },
  { method: "DELETE", pattern: /^friends\/requests\/\d+$/ },
  { method: "DELETE", pattern: /^friends\/\d+$/ },
  { method: "GET", pattern: /^rankings\/me$/ },
  { method: "POST", pattern: /^battle-invites$/ },
  { method: "GET", pattern: /^battle-invites$/ },
  { method: "POST", pattern: /^battle-invites\/[0-9a-fA-F-]{36}\/accept$/ },
  { method: "POST", pattern: /^battle-invites\/[0-9a-fA-F-]{36}\/reject$/ },
  { method: "DELETE", pattern: /^battle-invites\/[0-9a-fA-F-]{36}$/ },
  { method: "POST", pattern: /^matchmaking\/queue$/ },
  { method: "GET", pattern: /^matchmaking\/queue$/ },
  { method: "DELETE", pattern: /^matchmaking\/queue$/ },
  { method: "GET", pattern: /^battles$/ },
  { method: "GET", pattern: /^battles\/[0-9a-fA-F-]{36}$/ },
  { method: "POST", pattern: /^battles\/[0-9a-fA-F-]{36}\/retry$/ },
];

function noStore(response: NextResponse): NextResponse {
  response.headers.set("Cache-Control", "private, no-store, max-age=0");
  return response;
}

function problem(status: number, code: string, detail: string): NextResponse {
  return noStore(NextResponse.json({ status, code, detail }, { status }));
}

/** Mutations must come from this site: SameSite=Lax already blocks most cross-site posts, this closes the rest. */
function isCrossSite(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  if (origin === null) return false;
  // Compare with the Host the browser used: behind Docker, nextUrl.origin is the bind address (0.0.0.0).
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  try {
    return new URL(origin).host !== host;
  } catch {
    return true;
  }
}

async function readBody(request: NextRequest): Promise<{ ok: true; value: unknown } | { ok: false }> {
  const text = await request.text();
  if (!text) return { ok: true, value: undefined };
  try {
    return { ok: true, value: JSON.parse(text) as unknown };
  } catch {
    return { ok: false };
  }
}

async function proxy(request: NextRequest, method: Method, segments: string[]): Promise<NextResponse> {
  const path = segments.map(encodeURIComponent).join("/");
  const route = ALLOWED_ROUTES.find((entry) => entry.method === method && entry.pattern.test(path));
  if (!route) return problem(404, "NOT_FOUND", "Path not found.");
  if (method !== "GET" && isCrossSite(request)) return problem(403, "CROSS_SITE_REQUEST", "Request refused.");

  let body: unknown;
  if (route.multipart) {
    if (!request.cookies.get(ACCESS_COOKIE)?.value && !request.cookies.get(REFRESH_COOKIE)?.value) {
      return problem(401, "AUTH_REQUIRED", "Sign in to continue.");
    }
    const contentType = request.headers.get("content-type");
    if (!contentType?.toLowerCase().startsWith("multipart/form-data;")) {
      return problem(415, "UNSUPPORTED_MEDIA_TYPE", "Expected a multipart form.");
    }
    if (Number(request.headers.get("content-length")) > MAX_MULTIPART_BYTES) {
      return problem(413, "PAYLOAD_TOO_LARGE", "The multipart request must not exceed 4 MiB.");
    }
    const reader = request.body?.getReader();
    if (!reader) return problem(400, "INVALID_MULTIPART", "The upload could not be read.");
    const chunks: Uint8Array[] = [];
    let bytesRead = 0;
    try {
      // Bound the bytes before parsing, including requests without Content-Length.
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        bytesRead += value.byteLength;
        if (bytesRead > MAX_MULTIPART_BYTES) {
          void reader.cancel().catch(() => undefined);
          return problem(413, "PAYLOAD_TOO_LARGE", "The multipart request must not exceed 4 MiB.");
        }
        chunks.push(value);
      }
      body = await new Response(Buffer.concat(chunks, bytesRead), {
        headers: { "Content-Type": contentType },
      }).formData();
    } catch {
      return problem(400, "INVALID_MULTIPART", "The upload could not be read.");
    } finally {
      reader.releaseLock();
    }
  } else if (method === "POST" || method === "PUT") {
    const parsed = await readBody(request);
    if (!parsed.ok) return problem(400, "INVALID_JSON", "The request body is not valid JSON.");
    body = parsed.value;
  }

  const target = `/${path}${request.nextUrl.search}`;
  const { result, refreshedTokens, sessionEnded } = await callWithSession(
    request,
    (accessToken) => apiRequest(target, { method, body, accessToken }),
    route.anonymous,
  );

  const response = result.body === null
    ? new NextResponse(null, { status: result.status })
    : NextResponse.json(result.body, { status: result.status });
  if (refreshedTokens) setSessionCookies(response, refreshedTokens);
  else if (sessionEnded) clearSessionCookies(response);
  return noStore(response);
}

type Context = { params: Promise<{ path: string[] }> };

export async function GET(request: NextRequest, context: Context) {
  return proxy(request, "GET", (await context.params).path);
}

export async function POST(request: NextRequest, context: Context) {
  return proxy(request, "POST", (await context.params).path);
}

export async function PUT(request: NextRequest, context: Context) {
  return proxy(request, "PUT", (await context.params).path);
}

export async function DELETE(request: NextRequest, context: Context) {
  return proxy(request, "DELETE", (await context.params).path);
}
