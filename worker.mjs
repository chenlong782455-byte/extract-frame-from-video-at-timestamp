// CSP script-src (CSP_SCRIPT_SRC wrangler var):
//   unset / anything else -> no script-src of either kind (the default). The
//                            enforced header still carries base-uri,
//                            object-src, frame-src, frame-ancestors and
//                            form-action on every response.
//   "enforce"             -> script-src joins the enforced header, by an
//                            explicit per-site decision.
// The default used to be Content-Security-Policy-Report-Only with no report
// endpoint: it enforced nothing, reported nowhere, and every browser logged a
// console error about it on every page, which the QA tester reported as the
// site's defect (Mashup Creator run_0a7bd2d5-2e9-infra-qa, 2026-11-14).
// Enforcing by default is not safe yet: the sites' ad and analytics tags load
// scripts the allowlist cannot foresee, and a blocked script is a broken tool
// or lost revenue that nothing on the page reports.
// The enforce allowlist comes from dist/__shipsite/csp.json (written by the
// postbuild generate-csp-manifest.mjs): per-route sha256 hashes for inline
// scripts plus the sanctioned external script hosts, with 'wasm-unsafe-eval'
// and blob: for the in-browser tools (WebAssembly decoders, blob-URL workers
// and audio worklets). A missing manifest or an unmapped route fails open: no
// script-src is sent for that response, with a console note so the gap is
// observable.
const cspManifestCache = new WeakMap();

function loadCspManifest(env, requestUrl) {
  let cached = cspManifestCache.get(env.ASSETS);
  if (!cached) {
    cached = env.ASSETS.fetch(new URL("/__shipsite/csp.json", requestUrl))
      .then(async (response) => {
        if (!response.ok) throw new Error(`status_${response.status}`);
        const manifest = await response.json();
        if (!manifest || typeof manifest !== "object" || typeof manifest.routes !== "object" || manifest.routes === null) {
          throw new Error("malformed_manifest");
        }
        return manifest;
      })
      .catch((error) => {
        console.warn(`csp-manifest-unavailable: withholding script-src (fail-open): ${error?.message ?? error}`);
        return null;
      });
    cspManifestCache.set(env.ASSETS, cached);
  }
  return cached;
}

// Request pathname -> manifest route key. Must stay behavior-identical to
// routeKeyForDistPath in scripts/generate-csp-manifest.mjs.
export function cspRouteKey(pathname) {
  let path = pathname;
  if (path.endsWith("/index.html")) path = path.slice(0, -"/index.html".length);
  else if (path.endsWith(".html")) path = path.slice(0, -".html".length);
  while (path.length > 1 && path.endsWith("/")) path = path.slice(0, -1);
  return path === "" ? "/" : path;
}

// huggingface.co answers a model download whose Referer is a *.workers.dev
// page with a 404 and no CORS header, while the same request with no Referer,
// or with a custom-domain or pages.dev Referer, gets its CDN redirect and
// Access-Control-Allow-Origin (measured 2026-11-17). Under
// strict-origin-when-cross-origin every preview's on-device model failed to
// load and the tool fell back silently (Mashup Creator HTDemucs). A page on
// workers.dev (previews, dev Workers, a site with no domain yet) therefore
// sends no Referer off its own origin; a site on its own domain keeps the
// default policy, so ad networks, partners' referral reports and API keys
// restricted by referrer still see where the visitor came from. Must stay
// behavior-identical to referrerPolicyFor in worker.backend.mjs.
export function referrerPolicyFor(requestUrl) {
  let host = "";
  try { host = new URL(requestUrl).hostname.toLowerCase(); } catch { /* unparsable: strictest */ return "same-origin"; }
  return host === "workers.dev" || host.endsWith(".workers.dev") ? "same-origin" : "strict-origin-when-cross-origin";
}

// Search hygiene the asset layer leaves out (claude-seo audit of Beat Maker,
// 2026-11-18). Must stay behavior-identical to the same functions in
// worker.backend.mjs.
// - A visitor or crawler on plain http is sent to https once, permanently.
//   HSTS only works after a first https visit, and http answered 200, so
//   every page also existed at a second, insecure URL. Local hosts
//   (wrangler dev, the local stack) keep http.
export function httpsRedirectFor(requestUrl) {
  let url;
  try { url = new URL(requestUrl); } catch { return null; }
  if (url.protocol !== "http:") return null;
  const host = url.hostname.toLowerCase();
  if (host === "localhost" || host.endsWith(".localhost") || /^[\d.]+$/.test(host) || host.startsWith("[")) return null;
  url.protocol = "https:";
  return url.toString();
}

// - A page or crawler request is moved with 301. Any other method (a
//   webhook or form POST sent to http) gets 308, because a 301 lets the
//   client resend it as a GET without its body.
export function httpsRedirectStatus(method) {
  return method === "GET" || method === "HEAD" ? 301 : 308;
}

// - Release rule, production only: a request to any *.workers.dev host
//   (production's own workers.dev address included) answers with a 301 to
//   the owner's domain, same path and query, so the workers.dev address
//   never competes with the domain in search results or a visitor's
//   history. Preview deployments live on *.workers.dev too, so this rule
//   must never fire there: a preview answers only its own address. The
//   domain is written here rather than read from NEXT_PUBLIC_SITE_URL so
//   the redirect exists in code even before that var is set.
export function workersDevRedirectFor(requestUrl, environment) {
  if (environment === "preview") return null;
  let url;
  try { url = new URL(requestUrl); } catch { return null; }
  const host = url.hostname.toLowerCase();
  if (host !== "workers.dev" && !host.endsWith(".workers.dev")) return null;
  url.protocol = "https:";
  url.hostname = "framefromvideo.com";
  return url.toString();
}

// - The asset layer's trailing-slash redirect (/pricing -> /pricing/) is a
//   307, which says "temporary"; the slash URL is the canonical one for
//   good, so the redirect says so (308 keeps the method like 307 does).
export function permanentRedirectStatus(status) {
  return status === 307 ? 308 : status;
}

// - Next's hashed build output (/_next/static/), and the platform files
//   emit-static-assets.mjs names by their hash (/__shipsite/static/), never
//   change under their name, yet they were served max-age=0, so every page
//   view re-checked every script and stylesheet. Hashed files are cached for
//   a year, on a 304 too, since a revalidation answer replaces the cached
//   headers.
export function cacheControlFor(pathname, status) {
  return (status === 200 || status === 304) && (pathname.startsWith("/_next/static/") || pathname.startsWith("/__shipsite/static/")) ? "public, max-age=31536000, immutable" : null;
}

// Canonical-host hygiene, production only: the www twin of the owner's
// canonical host (either direction) answers 301 to the canonical host, so a
// static public page never lives at two hostnames. Static pages only —
// hashed assets, files and anything with a session or payment query
// parameter (code, token, state, session_id) are left alone, and /api/,
// sign-in, checkout and account paths never redirect. Previews never
// redirect: they answer only their own address. Uncertain or conflicting
// canonicals are skipped rather than guessed: a canonical without https, on
// a port or a path, without a dot, or itself on workers.dev/pages.dev/
// localhost disables the rule, and the workers.dev rule above already moved
// every *.workers.dev request off this Worker before this one runs.
export function publicHostRedirect(request, env) {
  if (env.SHIPSITE_ENVIRONMENT !== "production" || !["GET", "HEAD"].includes(request.method)) return null;
  const url = new URL(request.url);
  let site;
  try { site = new URL(env.NEXT_PUBLIC_SITE_URL); } catch { return null; }
  if (site.protocol !== "https:" || site.port || site.pathname !== "/" || url.port || url.protocol !== "https:" ||
      !site.hostname.includes(".") || /(?:^|\.)(?:workers\.dev|pages\.dev|localhost)$/.test(site.hostname)) return null;
  const twin = site.hostname.startsWith("www.") ? site.hostname.slice(4) : "www." + site.hostname;
  if (url.hostname !== twin || !/^\/(?:[a-z0-9-]+\/)*[a-z0-9-]*$|^\/(?:robots\.txt|sitemap\.xml)$/i.test(url.pathname) ||
      /\/(?:api|auth|oauth|callback|login|logout|sign-?in|sign-?up|account|billing|checkout|pay|payment|webhook|admin)(?:\/|$)/i.test(url.pathname) ||
      /(?:^|[?&])(?:code|token|state|session_id)=/i.test(url.search)) return null;
  url.hostname = site.hostname;
  return url.href;
}

// Stylesheet recovery, production only. Next's hashed CSS is immutable and
// cached by browsers for a year; a deploy that drops or renames a sheet
// would 404 every cached page still asking for it. The Worker therefore
// keeps its own copy of each public hashed stylesheet in the edge cache as
// it serves it, and on a 404 for exactly such a path serves the cached copy
// back. Only the exact cached public hashed CSS is restored (same absolute
// URL, 200, text/css, marked X-Shipsite-Style): never HTML, never a
// preview, never a request with Authorization or a Range. The cache write
// runs through ctx.waitUntil, so it never delays the answer, and cache
// unavailability never blocks asset delivery. The caller awaits this before
// applying its response headers, so a restored sheet picks up the same
// security headers as a served one.
export async function retainedStyle(request, response, env, ctx) {
  const url = new URL(request.url);
  if (env.SHIPSITE_ENVIRONMENT !== "production" || request.method !== "GET" || url.search ||
      request.headers.has("Authorization") || request.headers.has("Range") ||
      !/^\/(?:_next\/static\/(?:chunks|css)|__shipsite\/static)\/(?:recipe\.)?[a-z0-9_-]{8,}\.css$/i.test(url.pathname)) return response;
  try {
    const cache = globalThis.caches?.default;
    if (!cache) return response;
    if (response.status === 404) {
      const old = await cache.match(url.href);
      if (old?.status === 200 && old.headers.get("X-Shipsite-Style") === "1" && /^text\/css\b/i.test(old.headers.get("Content-Type"))) return old;
    }
    if (ctx?.waitUntil && response.status === 200 && /^text\/css\b/i.test(response.headers.get("Content-Type")) &&
        !response.headers.has("Set-Cookie") && !/private|no-store/i.test(response.headers.get("Cache-Control"))) {
      const copy = new Response(response.clone().body, { headers: {
        "Content-Type": "text/css; charset=utf-8", "Cache-Control": "public, max-age=2592000, immutable", "X-Shipsite-Style": "1",
      } });
      ctx.waitUntil(cache.put(url.href, copy).catch(() => {}));
    }
  } catch { /* Cache availability never blocks asset delivery. */ }
  return response;
}

function json(body, status = 200, extra = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "private, no-store", ...extra },
  });
}

function googleConnected(env) {
  return Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
}

function paymentConnected(env) {
  return Boolean(env.PAYMENT_TEST_SECRET_KEY || env.PAYMENT_SECRET_KEY);
}

const FREE_LIMITS = {
  frames_per_export: 1,
  projects: 0,
  naming_presets: 0,
  delivery_records_per_month: 0,
  checklist_exports_per_month: 0,
};

const EVENT_NAMES = new Set([
  "task_start",
  "task_complete",
  "export",
  "checkout",
  "task_failure",
  "task_error",
  "page_view",
  "price_view",
  "tool_job",
  "paywall_shown",
  "upgrade_clicked",
  "cta_click",
]);
// purchase, refund and the checkout aliases are written by the Worker from a
// verified webhook, never accepted from the page.
const WORKER_ONLY_EVENTS = new Set([
  "purchase",
  "refund",
  "checkout_started",
  "checkout_completed",
]);
const eventRates = new Map();

function eventId() {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return `evt_${Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("")}`;
}

async function storeEvent(request, env) {
  let body;
  try { body = await request.json(); } catch { return json({ error: "invalid_json" }, 400); }
  const name = String(body.name ?? "").trim();
  const path = String(body.path ?? "").trim();
  if (WORKER_ONLY_EVENTS.has(name)) {
    return json({ error: "invalid_event" }, 400);
  }
  if (!EVENT_NAMES.has(name) || !path.startsWith("/") || path.length > 200) {
    return json({ error: "invalid_event" }, 400);
  }
  const props = body.props && typeof body.props === "object" && !Array.isArray(body.props) ? body.props : {};
  // Aggregate mode: the page sends no visitor id, and none is stored.
  const sid = "";
  if (!env.DB) return json({ error: "events_unavailable" }, 503);
  const ip = request.headers.get("cf-connecting-ip") || "unknown";
  const window = Math.floor(Date.now() / 60000);
  const limited = eventRates.get(ip);
  if (limited && limited.window === window && limited.count >= 60) {
    return json({ error: "rate_limited" }, 429);
  }
  eventRates.set(ip, { window, count: limited && limited.window === window ? limited.count + 1 : 1 });
  if (eventRates.size > 5000) eventRates.clear();
  const id = eventId();
  const occurred = new Date().toISOString();
  const insert = () => env.DB.prepare(
    "INSERT INTO shipsite_events (id, name, path, props, occurred_at, sid) VALUES (?, ?, ?, ?, ?, ?)",
  ).bind(id, name, path, JSON.stringify(props), occurred, sid).run();
  try {
    await env.DB.prepare("DELETE FROM shipsite_events WHERE occurred_at < ?").bind(
      new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString(),
    ).run();
    await insert();
  } catch (error) {
    const message = String(error?.message ?? error);
    if (!/no such table|no column named sid|has no column named sid/i.test(message)) throw error;
    // Local smoke D1 never applies migrations/. Remote preview and production
    // already have this table from migrations/0002_events.sql.
    await env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS shipsite_events (id TEXT PRIMARY KEY, name TEXT NOT NULL, path TEXT NOT NULL, props TEXT NOT NULL, occurred_at TEXT NOT NULL, sid TEXT NOT NULL DEFAULT '')",
    ).run();
    try {
      await env.DB.prepare("ALTER TABLE shipsite_events ADD COLUMN sid TEXT NOT NULL DEFAULT ''").run();
    } catch { /* column already present */ }
    await insert();
  }
  return json({ ok: true, id });
}

async function storeContact(request, env) {
  let body;
  try { body = await request.json(); } catch { return json({ error: "invalid_json" }, 400); }
  const email = String(body.email ?? "").trim();
  const message = String(body.message ?? "").trim();
  const name = String(body.name ?? "").trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || message.length < 10 || message.length > 4000) {
    return json({ error: "invalid_contact" }, 400);
  }
  if (!env.DB) return json({ error: "contact_unavailable" }, 503);
  const id = `msg_${crypto.randomUUID().replaceAll("-", "").slice(0, 16)}`;
  const created = new Date().toISOString();
  await env.DB.prepare(
    "INSERT INTO shipsite_contact_messages (id, path, payload, created_at) VALUES (?, ?, ?, ?)",
  ).bind(id, "/contact/", JSON.stringify({ name, email, message }), created).run();
  return json({ ok: true, id });
}

async function handleApi(request, env) {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method.toUpperCase();
  if (method === "OPTIONS") return new Response(null, { status: 204, headers: { Allow: "GET, POST, PATCH, DELETE, OPTIONS" } });

  if (path === "/api/auth/config" && method === "GET") {
    // QA reads exactly this one key. true only once Google sign-in is configured.
    return json({ sign_in_ready: googleConnected(env) });
  }
  if (path === "/api/auth/me" && method === "GET") return json({ user: null });
  if (path === "/api/auth/logout" && method === "POST") return json({ ok: true });
  if ((path === "/api/auth/google/start" || path === "/api/auth/google/callback") && method === "GET") {
    if (!googleConnected(env)) {
      const body = { error: "google_auth_not_configured" };
      if (request.headers.get("accept")?.includes("text/html")) {
        return new Response(null, { status: 302, headers: { Location: "/contact/?auth=not_connected", "Cache-Control": "private, no-store" } });
      }
      return json(body, 409);
    }
    return json({ error: "google_not_connected" }, 503);
  }
  if (path === "/api/pay/plan" && method === "GET") {
    return json({
      tier: "free",
      billing_period: "none",
      limits: FREE_LIMITS,
      checkout: "disabled",
      payment: paymentConnected(env) ? "connected" : "not_connected",
      auth: googleConnected(env) ? "connected" : "not_connected",
    });
  }
  if (["/api/pay/checkout", "/api/pay/return", "/api/pay/portal"].includes(path) && method === "GET") {
    return json({ error: "payment_not_connected" }, 503);
  }
  if (path === "/api/pay/webhook" && method === "POST") return json({ error: "payment_not_connected" }, 503);
  if (path === "/api/_site/contact" && method === "POST") {
    return storeContact(request, env);
  }
  if (path === "/api/_site/events" && method === "POST") {
    return storeEvent(request, env);
  }
  if (path === "/api/_site/results" && method === "GET") {
    // Real proof for the pricing trust strip: finished jobs in the last 7
    // days, counted from the aggregate events already recorded. Each
    // deliverable counts once — a rendered lyric video (task_complete) or a
    // frame export from the frame tools. No visitor ids, no PII, and no
    // estimate: the number is only what the tools actually finished.
    if (!env.DB) return json({ error: "results_unavailable" }, 503);
    const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
    try {
      const row = await env.DB.prepare(
        "SELECT COUNT(*) AS n FROM shipsite_events WHERE occurred_at >= ? AND (name = 'task_complete' OR (name = 'export' AND json_extract(props, '$.tool') IN ('extract-frame', 'frame-batch')))",
      ).bind(since).first();
      return json({ results_7d: Number(row?.n ?? 0) });
    } catch {
      return json({ error: "results_unavailable" }, 503);
    }
  }
  if (path.startsWith("/api/workflow/")) {
    return json({ error: "sign_in_required" }, 401);
  }
  if (path.startsWith("/api/")) return json({ error: "not_found" }, 404);
  return null;
}

export default {
  async fetch(request, env, ctx) {
    // In production *.workers.dev moves to the owner's domain before
    // anything else, so no production workers.dev URL ever serves a page,
    // over http or https; the preview stays on its own address.
    const domainUrl = workersDevRedirectFor(request.url, env.SHIPSITE_ENVIRONMENT);
    if (domainUrl) return new Response(null, { status: httpsRedirectStatus(request.method), headers: { Location: domainUrl, "Cache-Control": "public, max-age=3600" } });
    const secureUrl = httpsRedirectFor(request.url);
    if (secureUrl) return new Response(null, { status: httpsRedirectStatus(request.method), headers: { Location: secureUrl, "Cache-Control": "public, max-age=3600" } });
    const api = await handleApi(request, env);
    if (api) return api;
    // Canonical-host hygiene (production only, static public pages only):
    // the www twin of the configured canonical host answers 301 to the
    // domain itself. It runs after the custom routes, so /api, payment,
    // auth and webhook paths are never host-redirected, and the helper
    // itself returns null for the canonical host, unrelated hosts,
    // previews, non-GET/HEAD requests and URLs carrying an auth or
    // checkout query token.
    const hostUrl = publicHostRedirect(request, env);
    if (hostUrl) return new Response(null, { status: httpsRedirectStatus(request.method), headers: { Location: hostUrl, "Cache-Control": "public, max-age=3600" } });
    const assetsResponse = await env.ASSETS.fetch(request);
    // Stylesheet recovery (production only, public hashed CSS only): a
    // deploy that renames a hashed stylesheet 404s visitors whose browser
    // still holds the old URL. retainedStyle keeps a copy of every such
    // sheet it serves in the Worker's cache and returns that copy when the
    // asset layer answers 404. It receives the execution context for
    // waitUntil and is awaited before the headers below are applied, so a
    // restored sheet carries the same security headers as a served one.
    const response = await retainedStyle(request, assetsResponse, env, ctx);
    const headers = new Headers(response.headers);
    const cacheControl = cacheControlFor(new URL(request.url).pathname, response.status);
    if (cacheControl) headers.set("Cache-Control", cacheControl);
    // The assets layer answers a miss (404) with no Content-Type header at
    // all. Paired with the nosniff header this worker always sets, firefox
    // reports any such script/style miss as `blocked due to MIME type ("")
    // mismatch` — which reads like a serving bug and buried a propagation
    // 404 behind a MIME mystery (run_2873ca24-9c0-infra, 2026-08-12). A body
    // without a declared type is served as plain text, so the block message
    // names an honest type and the 404 stays diagnosable as a 404.
    if (!headers.has("Content-Type")) headers.set("Content-Type", "text/plain; charset=utf-8");
    const preview = env.SHIPSITE_ENVIRONMENT === "preview";
    headers.set("Content-Security-Policy", `base-uri 'self'; object-src 'none'; frame-src 'self' https://www.youtube-nocookie.com; frame-ancestors ${preview ? "https://shipsite.ai https://www.shipsite.ai" : "'none'"}; form-action 'self' https://accounts.google.com https://connect.stripe.com`);
    headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains; preload");
    headers.set("X-Content-Type-Options", "nosniff");
    if (!preview) headers.set("X-Frame-Options", "DENY");
    else headers.delete("X-Frame-Options");
    headers.set("Referrer-Policy", referrerPolicyFor(request.url));
    headers.set("Permissions-Policy", "camera=(), microphone=(self), geolocation=()");
    if (env.CF_VERSION_METADATA?.id) headers.set("X-Shipsite-Worker-Version", env.CF_VERSION_METADATA.id);
    const enforceScriptSrc = String(env.CSP_SCRIPT_SRC ?? "").toLowerCase() === "enforce";
    if (enforceScriptSrc && (headers.get("Content-Type") ?? "").toLowerCase().includes("text/html")) {
      const manifest = await loadCspManifest(env, request.url);
      // Unknown paths serve the exported 404 page, so its hashes are the
      // right ones for every 404 response regardless of the requested path.
      const routeKey = response.status === 404 ? "/404" : cspRouteKey(new URL(request.url).pathname);
      const hashes = manifest?.routes?.[routeKey];
      if (Array.isArray(hashes)) {
        const hosts = Array.isArray(manifest.hosts) ? manifest.hosts : [];
        const scriptSrc = ["script-src 'self' 'wasm-unsafe-eval' blob:", ...hosts, ...hashes.map((hash) => `'${hash}'`)].join(" ");
        headers.set("Content-Security-Policy", `${headers.get("Content-Security-Policy")}; ${scriptSrc}; worker-src 'self' blob:`);
      } else if (manifest) {
        console.warn(`csp-route-unmapped:${routeKey} — withholding script-src (fail-open)`);
      }
    }
    const status = permanentRedirectStatus(response.status);
    return new Response(response.body, { status, statusText: status === response.status ? response.statusText : "Permanent Redirect", headers });
  },
};
