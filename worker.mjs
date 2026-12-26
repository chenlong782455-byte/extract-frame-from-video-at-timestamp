import { handleShipsiteAuth } from "./lib/shipsite-auth.mjs";
import { handleShipsiteRelay } from "./lib/shipsite-relay.mjs";
import { TRIAL_TASK_NAME } from "./backend/trial-task.mjs";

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
  // trial_task is settled only by the Worker. A browser POST stores nothing.
  TRIAL_TASK_NAME,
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

// ---- Stripe checkout wiring (experiment checkout-wiring-20261217) ----
// The preview charges the owner's Stripe TEST key against this site's own
// test catalog (products and prices tagged shipsite_project_id /
// shipsite_tier_id, made once by the setup script; never another site's).
// Production charges the live key with live price ids and carries none of
// the test keys, so it can never fall back to a sandbox checkout. Keys and
// price ids are picked by the environment this Worker runs in, never by
// which key it happens to find.
const PAYMENT_PLANS = {
  pro: { cents: 900, priceVar: "PAYMENT_PRICE_PRO", billing: "month", mode: "subscription" },
  "pro-annual": { cents: 9000, priceVar: "PAYMENT_PRICE_PRO_ANNUAL", billing: "year", mode: "subscription" },
  studio: { cents: 1900, priceVar: "PAYMENT_PRICE_STUDIO", billing: "month", mode: "subscription" },
  "studio-annual": { cents: 19000, priceVar: "PAYMENT_PRICE_STUDIO_ANNUAL", billing: "year", mode: "subscription" },
  "cloud-pass": { cents: 1200, priceVar: "PAYMENT_PRICE_CLOUD_PASS", billing: "one-off", mode: "payment" },
};

function payConfig(env) {
  const preview = env.SHIPSITE_ENVIRONMENT === "preview";
  const key = preview ? env.PAYMENT_TEST_SECRET_KEY : env.PAYMENT_SECRET_KEY;
  const keyText = String(key ?? "");
  const mode = /^sk_live_|^rk_live_/.test(keyText) ? "live" : /^sk_test_|^rk_test_/.test(keyText) ? "test" : "";
  const prices = {};
  for (const [plan, spec] of Object.entries(PAYMENT_PLANS)) prices[plan] = String(env[spec.priceVar] ?? "");
  return { preview, key: keyText, mode, webhookSecret: String(env.STRIPE_WEBHOOK_SECRET ?? ""), prices };
}

async function stripeApi(key, path, params, method = "GET") {
  const body = method !== "GET" && params ? new URLSearchParams(params).toString() : undefined;
  const response = await fetch(`https://api.stripe.com/v1${path}`, {
    method,
    headers: {
      Authorization: `Basic ${btoa(`${key}:`)}`,
      ...(body ? { "Content-Type": "application/x-www-form-urlencoded" } : {}),
    },
    ...(body ? { body } : {}),
  });
  const data = await response.json();
  if (data?.error) throw new Error(String(data.error.message ?? data.error.type ?? "stripe_error"));
  return data;
}

// A crawler following a buy link must never open a checkout session. Named
// tokens on word boundaries only: a generic matcher would refuse real
// browsers, including QA's own test purchase.
function isCheckoutCrawler(request) {
  const ua = String(request.headers.get("user-agent") ?? "").toLowerCase();
  return /(?:^|[^a-z])(googlebot|bingbot|gptbot|claudebot|bot|crawler|spider)(?=[^a-z]|$)/.test(ua);
}

// purchase, refund, checkout_started and checkout_completed are written only
// by the Worker, with an "evs_" id (never the page's "evt_" prefix).
function workerEventId() {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return `evs_${Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("")}`;
}

async function storeWorkerEvent(env, name, path, props) {
  await env.DB.prepare(
    "INSERT INTO shipsite_events (id, name, path, props, occurred_at, sid) VALUES (?, ?, ?, ?, ?, ?)",
  ).bind(workerEventId(), name, path, JSON.stringify(props), new Date().toISOString(), "").run();
}

function wantsHtml(request) {
  return String(request.headers.get("accept") ?? "").includes("text/html") || request.headers.get("sec-fetch-mode") === "navigate";
}

async function payStatus(env) {
  const cfg = payConfig(env);
  const body = { keysBound: Boolean(cfg.key), mode: cfg.mode, project: String(env.SHIPSITE_PROJECT_ID ?? ""), products: {} };
  const priceIds = Object.values(cfg.prices).filter(Boolean);
  if (cfg.key && priceIds.length === Object.keys(PAYMENT_PLANS).length) {
    const cacheKey = `${cfg.mode}:${priceIds.join(",")}`;
    let hit = priceProductCache.get(cacheKey);
    if (!hit || Date.now() - hit.at > 600000) {
      try {
        const listed = await stripeApi(cfg.key, `/prices?limit=100&active=true&expand[]=data.product`);
        const products = {};
        for (const price of listed?.data ?? []) {
          const product = typeof price.product === "string" ? price.product : price.product?.id ?? "";
          const tier = Object.entries(cfg.prices).find(([, id]) => id === price.id)?.[0];
          if (tier && product) products[tier] = product;
        }
        hit = { at: Date.now(), products };
        priceProductCache.set(cacheKey, hit);
      } catch {
        hit = { at: Date.now(), products: priceProductCache.get(cacheKey)?.products ?? {} };
      }
    }
    body.products = hit.products;
  }
  return json(body);
}
const priceProductCache = new Map();

async function payCheckout(request, env) {
  if (isCheckoutCrawler(request)) return json({ error: "crawler_forbidden" }, 403);
  const url = new URL(request.url);
  const plan = url.searchParams.get("plan") ?? "";
  const spec = Object.hasOwn(PAYMENT_PLANS, plan) && PAYMENT_PLANS[plan];
  if (!spec) return json({ error: "unknown_plan" }, 400);
  const cfg = payConfig(env);
  if (!cfg.key || !cfg.prices[plan]) return json({ error: "payment_not_connected" }, 503);
  const period = spec.mode === "payment" ? "none" : spec.billing;
  for (const field of ["interval", "period", "billing_period"]) {
    if (url.searchParams.getAll(field).some(value => value !== period)) return json({ error: "wrong_interval" }, 400);
  }
  if (!env.DB || !env.SHIPSITE_PROJECT_ID) return json({ error: "payment_not_connected" }, 503);
  const buyer = await env.DB.prepare("SELECT user_sub FROM shipsite_sessions WHERE token_hash=? AND expires_at>?")
    .bind(await sha256Hex(getCookie(request, SESSION_COOKIE) || ""), new Date().toISOString()).first();
  if (!buyer?.user_sub && request.headers.get("sec-fetch-mode") === "navigate") {
    const login = new URL("/api/auth/google/start", url);
    login.searchParams.set("returnTo", `/api/pay/checkout?plan=${plan}`);
    return Response.redirect(login.href, 303);
  }
  if (!buyer?.user_sub) return json({ error: "sign_in_required" }, 401);
  const orderId = crypto.randomUUID();
  await env.DB.prepare(`INSERT INTO stripe_orders(id,project,buyer,tier,period,price,cents,currency,live)
    VALUES(?,?,?,?,?,?,?,'usd',?)`).bind(orderId,env.SHIPSITE_PROJECT_ID,buyer.user_sub,plan,period,cfg.prices[plan],spec.cents,Number(cfg.mode === "live")).run();
  const meta = {
    shipsite_project_id: env.SHIPSITE_PROJECT_ID,
    shipsite_tier_id: plan,
  };
  const metaPrefix = spec.mode === "payment" ? "payment_intent_data" : "subscription_data";
  const params = {
    mode: spec.mode,
    "line_items[0][price]": cfg.prices[plan],
    "line_items[0][quantity]": "1",
    success_url: `${url.origin}/api/pay/return?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${url.origin}/pricing/?checkout=canceled&plan=${encodeURIComponent(plan)}`,
    expires_at: String(Math.floor(Date.now() / 1000) + 7200),
    client_reference_id: orderId,
    "metadata[order_id]": orderId,
    "metadata[buyer]": buyer.user_sub,
    "metadata[price]": cfg.prices[plan],
    [`${metaPrefix}[metadata][order_id]`]: orderId,
    "metadata[shipsite_project_id]": meta.shipsite_project_id,
    "metadata[shipsite_tier_id]": meta.shipsite_tier_id,
    "metadata[shipsite_order_id]": orderId,
    "metadata[shipsite_local_order]": orderId,
    [`${metaPrefix}[metadata][shipsite_project_id]`]: meta.shipsite_project_id,
    [`${metaPrefix}[metadata][shipsite_tier_id]`]: meta.shipsite_tier_id,
  };
  let session;
  try {
    session = await stripeApi(cfg.key, "/checkout/sessions", params, "POST");
    if (!session.id || !session.url) throw new Error("Missing checkout session");
    await env.DB.prepare("UPDATE stripe_orders SET session=? WHERE id=?").bind(session.id,orderId).run();
  } catch (error) {
    return json({ error: "checkout_failed", message: String(error?.message ?? error) }, 502);
  }
  if (env.DB) {
    try {
      await storeWorkerEvent(env, "checkout_started", "/api/pay/checkout", {
        plan_id: plan,
        offer_id: "",
        order_id: await sha256Hex(orderId),
        provider: "stripe",
        test: cfg.mode === "test",
        ...(request.headers.get("x-shipsite-probe") ? { probe: 1 } : {}),
      });
    } catch { /* an opened checkout never fails on its log row */ }
  }
  if (wantsHtml(request)) {
    return new Response(null, { status: 303, headers: { Location: session.url, "Cache-Control": "private, no-store" } });
  }
  return json({ url: session.url, id: session.id });
}

async function payReturn(request, env) {
  const url = new URL(request.url);
  const sessionId = url.searchParams.get("session_id") ?? "";
  const cfg = payConfig(env);
  let session = null;
  if (cfg.key && /^cs_(test|live)_/.test(sessionId)) {
    try { session = await stripeApi(cfg.key, `/checkout/sessions/${encodeURIComponent(sessionId)}`); } catch { session = null; }
  }
  const plan = String(session?.metadata?.shipsite_tier_id ?? url.searchParams.get("plan") ?? "");
  const paid = Boolean(session) && session.payment_status === "paid";
  const target = new URL("/pricing/", url.origin);
  target.searchParams.set("checkout", paid ? "success" : "canceled");
  if (plan) target.searchParams.set("plan", plan);
  const headers = { Location: target.toString(), "Cache-Control": "private, no-store" };
  // A guest purchase stays recoverable on this device: the cookie names the
  // order, and the order names the provider customer for the portal.
  if (paid && session?.id) {
    headers["Set-Cookie"] = `ss_order=${encodeURIComponent(session.id)}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=31536000`;
  }
  return new Response(null, { status: 303, headers });
}

async function portalCustomerForRequest(request, env, cfg) {
  const orderCookie = getCookie(request, "ss_order");
  if (orderCookie && /^cs_(test|live)_/.test(orderCookie)) {
    try {
      const customer = String((await stripeApi(cfg.key, `/checkout/sessions/${encodeURIComponent(orderCookie)}`))?.customer ?? "");
      if (customer) return customer;
    } catch { /* fall through to the signed-in order */ }
  }
  if (!env.DB) return "";
  const token = getCookie(request, SESSION_COOKIE);
  if (!token || !/^[A-Za-z0-9_-]{16,128}$/.test(token)) return "";
  const tokenHash = await sha256Hex(token);
  const session = await env.DB.prepare(
    "SELECT user_sub, user_email, expires_at FROM shipsite_sessions WHERE token_hash=? LIMIT 1",
  ).bind(tokenHash).first();
  if (!session) return "";
  const expires = Date.parse(String(session.expires_at ?? ""));
  if (!Number.isFinite(expires) || expires <= Date.now()) return "";
  const project = String(env.SHIPSITE_PROJECT_ID ?? "");
  if (!project || !session.user_sub) return "";
  const live = cfg.mode === "live" ? 1 : 0;
  const row = await env.DB.prepare(
    `SELECT customer FROM stripe_orders
      WHERE project=? AND live=? AND paid=1 AND customer IS NOT NULL AND customer != ''
        AND (buyer=? OR buyer=?)
      ORDER BY paid_at DESC LIMIT 1`,
  ).bind(project, live, session.user_sub, String(session.user_email ?? "")).first();
  return String(row?.customer ?? "");
}

async function payPortal(request, env) {
  const url = new URL(request.url);
  const cfg = payConfig(env);
  if (!cfg.key) return json({ error: "payment_not_connected" }, 503);
  const customer = await portalCustomerForRequest(request, env, cfg);
  if (!customer) {
    if (wantsHtml(request)) return new Response(null, { status: 302, headers: { Location: "/pricing/?billing=manage", "Cache-Control": "private, no-store" } });
    return json({ error: "purchase_not_found" }, 401);
  }
  try {
    const portal = await stripeApi(cfg.key, "/billing_portal/sessions", {
      customer,
      return_url: `${url.origin}/pricing/?billing=portal`,
    }, "POST");
    return new Response(null, { status: 303, headers: { Location: portal.url, "Cache-Control": "private, no-store" } });
  } catch (error) {
    return json({ error: "portal_failed", message: String(error?.message ?? error) }, 502);
  }
}

async function stripeSignatureValid(secret, payload, header) {
  const parts = Object.fromEntries(header.split(",").map((part) => part.split("=")));
  const t = parts.t, v1 = parts.v1;
  if (!t || !v1) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${t}.${payload}`));
  const expected = Array.from(new Uint8Array(mac), (byte) => byte.toString(16).padStart(2, "0")).join("");
  if (expected.length !== v1.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ v1.charCodeAt(i);
  return diff === 0;
}

async function payWebhook(request, env) {
  const cfg = payConfig(env);
  if (!cfg.webhookSecret) return json({ error: "payment_not_connected" }, 503);
  const payload = await request.text();
  if (!(await stripeSignatureValid(cfg.webhookSecret, payload, String(request.headers.get("stripe-signature") ?? "")))) {
    return json({ error: "invalid_signature" }, 400);
  }
  let event;
  try { event = JSON.parse(payload); } catch { return json({ error: "invalid_payload" }, 400); }
  if (!env.DB) return json({ error: "events_unavailable" }, 503);
  const stripeEventId = String(event?.id ?? "");
  if (stripeEventId) {
    // Handle each event once: a redelivery finds its id already applied.
    const seen = await env.DB.prepare(
      "SELECT id FROM shipsite_events WHERE json_extract(props, '$.stripe_event_id') = ? LIMIT 1",
    ).bind(stripeEventId).first();
    if (seen) return json({ received: true, duplicate: true });
  }
  const result = await fulfillStripeEvent(event, env);
  return result ? json(result) : json({ error: "fulfillment_failed" }, 503);
}

const stripeId = value => typeof value === "string" ? value : value?.id;

async function fulfillStripeEvent(event, env) {
  const received = { received: true };
  const { type, id, livemode } = event;
  const obj = event.data?.object;
  const project = env.SHIPSITE_PROJECT_ID;
  if (!project || !id || !obj?.id || !env.DB) return false;
  if (livemode !== (env.SHIPSITE_ENVIRONMENT === "production")) return received;
  const checkout = type === "checkout.session.completed";
  const renewal = type === "invoice.paid" && obj.billing_reason === "subscription_cycle";
  const lifecycle = ["customer.subscription.created", "customer.subscription.updated", "customer.subscription.deleted"].includes(type);
  const refund = ["charge.refunded", "refund.created", "refund.updated"].includes(type);
  if (!checkout && !renewal && !lifecycle && !refund) return received;
  const details = obj.parent?.subscription_details ?? obj.subscription_details;
  const meta = renewal ? details?.metadata ?? obj.metadata : obj.metadata;
  const sub = lifecycle ? obj.id : stripeId(obj.subscription ?? details?.subscription);
  const intent = stripeId(obj.payment_intent);
  const local = meta?.order_id ?? meta?.shipsite_order_id ?? meta?.shipsite_local_order;
  if (meta?.shipsite_project_id && meta.shipsite_project_id !== project) return received;
  const db = env.DB;
  const order = await db.prepare(`SELECT * FROM stripe_orders WHERE project=? AND live=? AND
    (id=? OR subscription=? OR intent=?) LIMIT 1`).bind(project, Number(livemode), local ?? null, sub ?? null, intent ?? null).first();
  if (!order) return received;
  for (const m of [meta, obj.metadata]) {
    if (!m) continue;
    if ([m.order_id,m.shipsite_order_id,m.shipsite_local_order].some(v => v != null && v !== order.id) ||
        [m.shipsite_tier_id,m.plan].some(v => v != null && v !== order.tier) ||
        (m.shipsite_project_id && m.shipsite_project_id !== project) ||
        (m.buyer && m.buyer !== order.buyer)) return received;
  }
  const customer = stripeId(obj.customer);
  if (customer && order.customer && customer !== order.customer) return received;
  if (obj.currency && obj.currency !== order.currency) return received;
  const nonce = crypto.randomUUID();
  const guard = `EXISTS (SELECT 1 FROM stripe_receipts WHERE event_id=? AND nonce=?)`;
  const writes = [db.prepare("INSERT OR IGNORE INTO stripe_receipts VALUES (?,?)").bind(id,nonce)];
  const update = (sql,...args) => writes.push(db.prepare(`UPDATE stripe_orders SET ${sql} WHERE id=? AND ${guard}`).bind(...args,order.id,id,nonce));
  const log = (name,key,cents) => {
    const props = { provider: "stripe", stripe_event_id: id, test: !livemode, order_id: order.id,
      plan: order.tier, billing_period: order.period, amount_usd: cents / 100,
      subscription: sub ?? order.subscription, payment_intent: intent ?? order.intent };
    writes.push(db.prepare(`INSERT OR IGNORE INTO shipsite_events (id,name,path,props,occurred_at,sid)
      SELECT ?,?,'/api/pay/webhook',?,?,'' WHERE ${guard}`).bind(`stripe:${name}:${key}`,name,JSON.stringify(props),new Date().toISOString(),id,nonce));
  };
  if (checkout) {
    if (!order.session) return false;
    if (obj.id !== order.session || local !== order.id || meta?.shipsite_project_id !== project ||
        meta.shipsite_tier_id !== order.tier || meta.buyer !== order.buyer || meta.price !== order.price ||
        obj.mode !== PAYMENT_PLANS[order.tier]?.mode || obj.payment_status !== "paid" ||
        obj.amount_total !== order.cents || obj.currency !== order.currency ||
        (obj.mode === "subscription" ? !sub || !customer : !intent) ||
        (obj.line_items && stripeId(obj.line_items.data?.[0]?.price) !== order.price)) return received;
    if (order.paid) return received;
    update("paid=1,paid_at=?,intent=?,subscription=?,customer=?",new Date().toISOString(),intent ?? null,sub ?? null,customer ?? null);
    log("checkout_completed",order.id,order.cents);
    log("purchase",order.id,order.cents);
  } else if (refund) {
    if (!order.paid) return false;
    if (!intent || intent !== order.intent || obj.currency !== order.currency) return received;
    const refunds = type === "charge.refunded" ? obj.refunds?.data : [obj];
    if (!refunds?.length) return false;
    for (const r of refunds) {
      if (!r.id || r.status !== "succeeded" || r.currency !== order.currency || !Number.isInteger(r.amount) || r.amount <= 0 || r.amount > order.cents) continue;
      writes.push(db.prepare(`INSERT OR IGNORE INTO stripe_refunds SELECT ?,?,? WHERE ${guard}`).bind(r.id,order.id,r.amount,id,nonce));
      log("refund",r.id,r.amount);
    }
    update("refunded=(SELECT COALESCE(SUM(cents),0) FROM stripe_refunds WHERE order_id=?)",order.id);
  } else {
    if (!order.paid) return false;
    if (!sub || sub !== order.subscription || customer !== order.customer) return received;
    if (renewal) {
      const line = obj.lines?.data?.[0];
      if (obj.status !== "paid" || obj.amount_paid !== order.cents || obj.currency !== order.currency ||
          stripeId(line?.price ?? line?.pricing?.price_details?.price) !== order.price) return received;
      log("purchase",obj.id,order.cents);
    } else if (type === "customer.subscription.deleted" || ["canceled","incomplete_expired"].includes(obj.status)) {
      update("ended=1");
    }
  }
  const results = await db.batch(writes);
  return results.every(r => r.success) ? received : false;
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

// --- Google sign-in (the owner's own client; accounts and sessions in D1) ---
// Signed-in state is a session row keyed by the SHA-256 of an opaque cookie
// token; the browser never sees the hash, only the token. When
// GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET are absent every route keeps its
// not-connected answer, so nothing changes until the owner's client is on the
// Worker — then the same routes sign visitors in.

const SESSION_COOKIE = "shipsite_session";
const HINT_COOKIE = "shipsite_session_hint";
const STATE_COOKIE = "shipsite_oauth_state";
const SESSION_TTL_SECONDS = 30 * 24 * 60 * 60;

function getCookie(request, name) {
  const match = new RegExp(`(?:^|;\\s*)${name}=([^;]*)`).exec(String(request.headers.get("cookie") ?? ""));
  return match ? decodeURIComponent(match[1]) : "";
}

function hexOf(buffer) {
  return [...new Uint8Array(buffer)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function randomHex(bytes = 32) {
  return hexOf(crypto.getRandomValues(new Uint8Array(bytes)));
}

async function sha256Hex(text) {
  return hexOf(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
}

function b64urlDecode(part) {
  const padded = part.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (part.length % 4)) % 4);
  return Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
}

function b64urlJson(part) {
  return JSON.parse(new TextDecoder().decode(b64urlDecode(part)));
}

let googleJwksCache = null;
async function googleJwks() {
  if (googleJwksCache && googleJwksCache.until > Date.now()) return googleJwksCache.jwks;
  const response = await fetch("https://www.googleapis.com/oauth2/v3/certs", { cache: "no-store" });
  if (!response.ok) throw new Error("jwks_unavailable");
  const jwks = await response.json();
  const maxAge = Number(/max-age=(\d+)/.exec(response.headers.get("cache-control") ?? "")?.[1] ?? 3600);
  googleJwksCache = { jwks, until: Date.now() + Math.min(maxAge, 86400) * 1000 };
  return jwks;
}

/** Checks a Google id_token: RS256 signature against Google's published keys, iss, aud, exp and our nonce. */
async function verifyGoogleIdToken(env, idToken, expectedNonce) {
  const parts = String(idToken).split(".");
  if (parts.length !== 3) throw new Error("id_token_malformed");
  const header = b64urlJson(parts[0]);
  const claims = b64urlJson(parts[1]);
  if (header.alg !== "RS256") throw new Error("id_token_alg");
  const jwks = await googleJwks();
  const jwk = (jwks.keys ?? []).find((key) => key.kid === header.kid);
  if (!jwk) throw new Error("id_token_kid");
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  const ok = await crypto.subtle.verify({ name: "RSASSA-PKCS1-v1_5" }, key, b64urlDecode(parts[2]), new TextEncoder().encode(`${parts[0]}.${parts[1]}`));
  if (!ok) throw new Error("id_token_signature");
  const now = Math.floor(Date.now() / 1000);
  if (typeof claims.exp !== "number" || claims.exp < now - 60) throw new Error("id_token_expired");
  const audOk = Array.isArray(claims.aud) ? claims.aud.includes(env.GOOGLE_CLIENT_ID) : claims.aud === env.GOOGLE_CLIENT_ID;
  if (!audOk) throw new Error("id_token_audience");
  if (claims.iss !== "accounts.google.com" && claims.iss !== "https://accounts.google.com") throw new Error("id_token_issuer");
  if (claims.nonce !== expectedNonce) throw new Error("id_token_nonce");
  return claims;
}

/** One place a visitor may be sent: their own site, a path on this origin. */
function safeReturnTo(value) {
  const path = String(value ?? "/");
  return path.startsWith("/") && !path.startsWith("//") ? path : "/";
}

function cookiesResponse(init, cookies) {
  const headers = new Headers(init.headers ?? {});
  headers.set("Cache-Control", "private, no-store");
  for (const cookie of cookies) headers.append("Set-Cookie", cookie);
  return new Response(init.body ?? null, { status: init.status ?? 200, headers });
}

function sessionCookies(token, maxAge) {
  const value = token === "" ? "" : token;
  return [
    `${SESSION_COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`,
    `${HINT_COOKIE}=${token === "" ? "" : "1"}; Path=/; SameSite=Lax; Max-Age=${maxAge}`,
  ];
}

async function googleStart(request, env) {
  const url = new URL(request.url);
  const returnTo = safeReturnTo(url.searchParams.get("returnTo"));
  const state = await randomHex();
  const nonce = await randomHex();
  const authorize = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authorize.searchParams.set("client_id", env.GOOGLE_CLIENT_ID);
  authorize.searchParams.set("redirect_uri", `${url.origin}/api/auth/google/callback`);
  authorize.searchParams.set("response_type", "code");
  authorize.searchParams.set("scope", "openid email profile");
  authorize.searchParams.set("state", state);
  authorize.searchParams.set("nonce", nonce);
  const pending = `${STATE_COOKIE}=${encodeURIComponent(JSON.stringify({ state, nonce, returnTo }))}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=600`;
  return cookiesResponse({ status: 302, headers: { Location: authorize.toString() } }, [pending]);
}

async function googleCallback(request, env) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  let pending = null;
  try { pending = JSON.parse(getCookie(request, STATE_COOKIE)); } catch { /* missing or corrupt */ }
  const stateOk = Boolean(code && pending && state && pending.state === state && typeof pending.nonce === "string");
  const fail = (reason) => cookiesResponse(
    { status: 302, headers: { Location: `${safeReturnTo(pending?.returnTo)}?auth=${reason}` } },
    [`${STATE_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`],
  );
  if (!stateOk) return fail("state");
  let tokens = null;
  try {
    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: env.GOOGLE_CLIENT_ID,
        client_secret: env.GOOGLE_CLIENT_SECRET,
        redirect_uri: `${url.origin}/api/auth/google/callback`,
        grant_type: "authorization_code",
      }),
    });
    if (tokenResponse.ok) tokens = await tokenResponse.json();
  } catch { /* network failure below */ }
  if (!tokens?.id_token) return fail("token");
  let claims = null;
  try { claims = await verifyGoogleIdToken(env, tokens.id_token, pending.nonce); } catch { return fail("verify"); }
  if (!env.DB) return fail("unavailable");
  const googleSub = String(claims.sub ?? "");
  const email = String(claims.email ?? "");
  if (!googleSub || !email) return fail("account");
  const now = new Date().toISOString();
  try {
    await env.DB.prepare(
      "INSERT INTO shipsite_users (google_sub, email, name, picture, created_at, last_seen_at) VALUES (?1, ?2, ?3, ?4, ?5, ?5) ON CONFLICT(google_sub) DO UPDATE SET email = ?2, name = ?3, picture = ?4, last_seen_at = ?5",
    ).bind(googleSub, email, claims.name ? String(claims.name) : null, claims.picture ? String(claims.picture) : null, now).run();
    const token = await randomHex(32);
    const tokenHash = await sha256Hex(token);
    await env.DB.prepare(
      "INSERT INTO shipsite_sessions (id, token_hash, user_sub, user_email, created_at, expires_at) VALUES (?1, ?1, ?2, ?3, ?4, ?5)",
    ).bind(tokenHash, googleSub, email, now, new Date(Date.now() + SESSION_TTL_SECONDS * 1000).toISOString()).run();
    return cookiesResponse(
      { status: 303, headers: { Location: safeReturnTo(pending.returnTo) } },
      [...sessionCookies(token, SESSION_TTL_SECONDS), `${STATE_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`],
    );
  } catch {
    return fail("store");
  }
}

async function authMe(request, env) {
  const token = getCookie(request, SESSION_COOKIE);
  if (!token) return json({ signedIn: false }, 401);
  if (!env.DB) return json({ error: "auth_unavailable" }, 503);
  try {
    const row = await env.DB.prepare(
      "SELECT s.user_sub, s.user_email, u.name, u.picture FROM shipsite_sessions s LEFT JOIN shipsite_users u ON u.google_sub = s.user_sub WHERE s.token_hash = ?1 AND s.expires_at > ?2",
    ).bind(await sha256Hex(token), new Date().toISOString()).first();
    if (!row) return json({ signedIn: false }, 401);
    const grant = await env.DB.prepare(`SELECT tier,subscription FROM stripe_orders WHERE project=? AND buyer=? AND live=?
      AND paid=1 AND ended=0 AND refunded<cents ORDER BY subscription IS NOT NULL DESC,paid_at DESC LIMIT 1`)
      .bind(env.SHIPSITE_PROJECT_ID,row.user_sub,Number(env.SHIPSITE_ENVIRONMENT === "production")).first();
    return json({
      signedIn: true,
      user: { email: row.user_email, name: row.name ?? null, picture: row.picture ?? null },
      plan: grant?.tier ?? "free",
      subscription: Boolean(grant?.subscription),
    });
  } catch {
    return json({ error: "auth_unavailable" }, 503);
  }
}

async function authLogout(request, env) {
  const token = getCookie(request, SESSION_COOKIE);
  if (token && env.DB) {
    try {
      await env.DB.prepare("DELETE FROM shipsite_sessions WHERE token_hash = ?1").bind(await sha256Hex(token)).run();
    } catch { /* the cookies are cleared regardless */ }
  }
  const wantsHtml = request.headers.get("x-requested-with") !== "fetch" && (request.headers.get("accept") ?? "").includes("text/html");
  if (wantsHtml) {
    return cookiesResponse({ status: 303, headers: { Location: "/" } }, sessionCookies("", 0));
  }
  return cookiesResponse({ status: 200, headers: { "Content-Type": "application/json; charset=utf-8" }, body: JSON.stringify({ ok: true }) }, sessionCookies("", 0));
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
  if (path === "/api/auth/me" && method === "GET") return authMe(request, env);
  if (path === "/api/auth/logout" && method === "POST") return authLogout(request, env);
  if (path === "/api/auth/google/start" && method === "GET") {
    if (!googleConnected(env)) {
      const body = { error: "google_auth_not_configured" };
      if (request.headers.get("accept")?.includes("text/html")) {
        return new Response(null, { status: 302, headers: { Location: "/contact/?auth=not_connected", "Cache-Control": "private, no-store" } });
      }
      return json(body, 409);
    }
    return googleStart(request, env);
  }
  if (path === "/api/auth/google/callback" && method === "GET") {
    if (!googleConnected(env)) {
      if (request.headers.get("accept")?.includes("text/html")) {
        return new Response(null, { status: 302, headers: { Location: "/contact/?auth=not_connected", "Cache-Control": "private, no-store" } });
      }
      return json({ error: "google_auth_not_configured" }, 409);
    }
    return googleCallback(request, env);
  }
  if (path === "/api/pay/plan" && method === "GET") {
    return json({
      tier: "free",
      billing_period: "none",
      limits: FREE_LIMITS,
      checkout: payConfig(env).key ? "available" : "disabled",
      payment: paymentConnected(env) ? "connected" : "not_connected",
      auth: googleConnected(env) ? "connected" : "not_connected",
    });
  }
  if (path === "/api/pay/status" && method === "GET") return payStatus(env);
  if (path === "/api/pay/checkout" && method === "GET") return payCheckout(request, env);
  if (path === "/api/pay/return" && method === "GET") return payReturn(request, env);
  if (path === "/api/pay/portal" && method === "GET") return payPortal(request, env);
  if (path === "/api/pay/webhook" && method === "POST") return payWebhook(request, env);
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
    const authResponse = await handleShipsiteAuth(request, env, { projectId: env.SHIPSITE_PROJECT_ID });
    if (authResponse) return authResponse;
    const relayResponse = await handleShipsiteRelay(request, env, {
      projectId: env.SHIPSITE_PROJECT_ID,
      fulfill: (event, e) => fulfillStripeEvent(event, e),
    });
    if (relayResponse) return relayResponse;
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
