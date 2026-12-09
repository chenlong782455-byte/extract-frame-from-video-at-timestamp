// Site's own real-use script, run by verify_live on the deployed preview.
// Drives the frame tool (/) and lyric video maker (/lyric-video-maker/) with
// the real fixtures, every page, the contact form, play toggles, downloads,
// phone width and console errors.
import { chromium, webkit } from "playwright";
import { readFile } from "node:fs/promises";

const RAW_URL = process.env.SHIPSITE_URL || "http://localhost:4173/";
const URL = RAW_URL.endsWith("/") ? RAW_URL : RAW_URL + "/";
const BROWSER = process.env.SHIPSITE_BROWSER || "chromium";
let FIX = null;
try {
  const fx = process.env.SHIPSITE_FIXTURES;
  FIX = fx ? JSON.parse(fx.startsWith("{") ? fx : await readFile(fx, "utf8")) : null;
} catch { FIX = null; }
const fixDir = FIX ? FIX.dir : ".cache/fixtures";
const videoFile = FIX
  ? FIX.fixtures[FIX.assignments.find(a => a.tool === "extract-frame" && a.input === "video")?.fixture]?.file
  : "sintel-trailer-1080p.mp4";
const songFile = FIX
  ? FIX.fixtures[FIX.assignments.find(a => a.tool === "lyric-video-maker" && a.input === "song")?.fixture]?.file
  : "come-up-for-air.mp3";
const lyricsFile = FIX
  ? FIX.fixtures[FIX.assignments.find(a => a.tool === "lyric-video-maker" && a.input === "lyrics")?.fixture]?.file
  : "gift-of-the-magi.txt";
const path = (await import("node:path")).join;

const controls = [];
const downloads = [];
const overflow = [];
let consoleErrors = [];
const failedRequests = [];
let failures = 0;
const ok = (name, cond, detail) => {
  controls.push({ name, ok: !!cond, detail: String(detail).slice(0, 140) });
  if (!cond) failures++;
};

async function watchPage(page) {
  page.on("console", m => { if (m.type() === "error") consoleErrors.push(m.text().slice(0, 200)); });
  page.on("pageerror", e => consoleErrors.push("pageerror: " + String(e).slice(0, 200)));
  page.on("response", r => {
    if (r.url().startsWith(URL) && r.status() >= 400) failedRequests.push(r.status() + " " + r.url().slice(0, 120));
  });
  page.on("requestfailed", r => {
    if (r.url().startsWith(URL)) failedRequests.push("failed " + r.url().slice(0, 120));
  });
}

async function checkOverflow(page, label) {
  const w = await page.evaluate(() => ({
    sw: document.documentElement.scrollWidth,
    vw: window.innerWidth,
  }));
  if (w.sw > w.vw + 1) overflow.push(label + " scrollWidth " + w.sw + " > " + w.vw);
}

async function saveDownload(page, clickAction, name, magic) {
  const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 30000 }), clickAction()]);
  const p = await dl.path();
  const buf = await readFile(p);
  const head = buf.subarray(0, 12).toString("latin1");
  const good = !magic || head.startsWith(magic);
  downloads.push({ name, ok: good && buf.length > 1000, type: head.replace(/\0/g, " ").trim().slice(0, 12), bytes: buf.length });
  if (!good || buf.length <= 1000) failures++;
  return buf.length;
}

const pages = ["/", "/lyric-video-maker/", "/pricing/", "/ffmpeg-extract-frame/", "/about/", "/contact/", "/privacy/", "/terms/"];

/* ---------------- Frame tool on / (real 52s sintel trailer) ---------------- */
async function frameTool(browser) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await watchPage(page);
  await page.goto(URL, { waitUntil: "load" });
  const tool = page.locator('#tool[data-capability="extract-frame"]');
  ok("frame tool present", await tool.count() === 1, "on /");
  await page.setInputFiles('#tool input[type="file"]', path(process.cwd(), fixDir, videoFile));
  await page.waitForSelector('#tool[data-state="ready"]', { timeout: 60000 });
  ok("frame ready state", true, "data-state=ready after real video");

  // timestamp typed in, frame steps, png saved
  await page.fill('[data-timestamp-input]', "0:03.000");
  await page.locator('[data-timestamp-input]').blur();
  await page.waitForTimeout(800);
  const ts = await page.locator('[data-timestamp-input]').inputValue();
  ok("timestamp kept", ts.includes("3"), ts);
  const before = await page.evaluate(() => document.querySelector('#tool video, #tool canvas')?.currentTime ?? -1);
  const nf = page.locator('#tool button').filter({ hasText: /next/i });
  if (await nf.count()) await nf.first().click();
  await page.waitForTimeout(600);
  const after = await page.evaluate(() => document.querySelector('#tool video, #tool canvas')?.currentTime ?? -1);
  ok("next frame steps", after !== before, `currentTime ${before} -> ${after}`);
  await saveDownload(page, () => page.click('[data-download]'), "frame-png", "\x89PNG");
  ok("png bytes sane", downloads.at(-1)?.ok, downloads.at(-1)?.bytes);

  // change setting: new timestamp -> result follows
  await page.fill('[data-timestamp-input]', "0:10.500");
  await page.locator('[data-timestamp-input]').blur();
  await page.waitForTimeout(800);
  const t2 = await page.evaluate(() => document.querySelector('#tool video, #tool canvas')?.currentTime ?? -1);
  ok("result follows timestamp", Math.abs(t2 - 10.5) < 0.3, "currentTime " + t2);
  await checkOverflow(page, "/ desktop");
  await page.screenshot({ path: "shots/frame-desktop.jpg", type: "jpeg", quality: 70, fullPage: false });
  await ctx.close();
}

/* ---------------- Lyric video maker (real 3:44 song + prose) ---------------- */
async function lyricTool(browser) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await watchPage(page);
  await page.goto(URL + "lyric-video-maker/", { waitUntil: "load" });
  const tool = page.locator('#lyric-tool[data-capability="lyric-video-maker"]');
  ok("lyric tool present", await tool.count() === 1, "on /lyric-video-maker/");
  await page.setInputFiles('#lyric-tool input[type="file"]', path(process.cwd(), fixDir, songFile));
  const lyrics = await readFile(path(process.cwd(), fixDir, lyricsFile), "utf8");
  await page.fill('[data-lyrics-input]', lyrics);
  const start = page.locator('#lyric-tool button.btn-primary').first();
  ok("start enabled with inputs", await start.isEnabled() && !(await start.getAttribute("aria-disabled")), await start.textContent());
  const t0 = Date.now();
  await start.click();
  try {
    await page.waitForSelector('#lyric-tool[data-state="ready"]', { timeout: 480000 });
    ok("lyric render finished", true, `${Math.round((Date.now() - t0) / 1000)}s`);
  } catch {
    const busy = await page.locator('#lyric-tool[aria-busy], #lyric-tool button[aria-busy]').count();
    ok("lyric render finished", false, busy ? "still encoding at 8min" : "no ready state and no progress");
    await ctx.close();
    return;
  }
  // play toggles to pause
  const play = page.locator('[data-play]').first();
  const label1 = await play.getAttribute("aria-label");
  await play.click();
  await page.waitForTimeout(1200);
  const label2 = await play.getAttribute("aria-label");
  const v = await page.evaluate(() => { const el = document.querySelector('#lyric-tool video'); return el ? { paused: el.paused, t: el.currentTime } : null; });
  ok("play starts", label1 !== label2 && v && !v.paused, `${label1} -> ${label2}, t=${v && v.t.toFixed(2)}`);
  await play.click();
  await page.waitForTimeout(400);
  const v2 = await page.evaluate(() => { const el = document.querySelector('#lyric-tool video'); return el ? { paused: el.paused, t: el.currentTime } : null; });
  ok("pause stops", v2 && v2.paused, `t=${v2 && v2.t.toFixed(2)}`);
  await saveDownload(page, () => page.click('[data-download-mp4]'), "lyric-mp4", null);
  const d = downloads.at(-1);
  ok("mp4 header", d.ok && d.bytes > 500000, `${d.type} ${d.bytes}B`);
  await checkOverflow(page, "/lyric-video-maker/ desktop");
  await ctx.close();
}

/* ---------------- Phone: core frame flow, no WebGPU path ---------------- */
async function phoneFlow(browser) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await watchPage(page);
  await page.addInitScript(() => { delete Navigator.prototype.gpu; });
  await page.goto(URL, { waitUntil: "load" });
  await page.setInputFiles('#tool input[type="file"]', path(process.cwd(), fixDir, videoFile));
  await page.waitForSelector('#tool[data-state="ready"]', { timeout: 60000 });
  await saveDownload(page, () => page.click('[data-download]'), "phone-png", "\x89PNG");
  ok("phone png", downloads.at(-1)?.ok, downloads.at(-1)?.bytes);
  await checkOverflow(page, "/ phone");
  await page.screenshot({ path: "shots/frame-phone.jpg", type: "jpeg", quality: 70, fullPage: false });
  await ctx.close();
}

/* ---------------- All pages, contact form ---------------- */
async function pagesFlow(browser) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await watchPage(page);
  for (const p of pages) {
    const r = await page.goto(URL.replace(/\/$/, "") + p, { waitUntil: "load" });
    ok("page 200 " + p, r && r.status() === 200, r ? r.status() : "no response");
    const h1 = await page.locator("h1").first().textContent().catch(() => "");
    ok("h1 " + p, h1 && h1.trim().length > 0, (h1 || "").trim().slice(0, 60));
    await checkOverflow(page, p + " desktop");
  }
  // contact form round trip
  await page.goto(URL.replace(/\/$/, "") + "/contact/", { waitUntil: "load" });
  await page.fill('form[data-shipsite-contact] input[name="email"]', "test@example.com");
  await page.fill('form[data-shipsite-contact] textarea[name="message"]', "verify-live test message");
  await page.click('form[data-shipsite-contact] button[type="submit"]');
  const status = page.locator('[data-shipsite-status]');
  await page.waitForFunction(() => {
    const el = document.querySelector('[data-shipsite-status]');
    return el && el.textContent.trim().length > 0;
  }, { timeout: 20000 });
  ok("contact status line", (await status.textContent()).length > 0, await status.textContent());
  await ctx.close();
}

/* ---------------- Run ---------------- */
const browserType = BROWSER === "webkit" ? webkit : chromium;
const browser = await browserType.launch();
try {
  if (BROWSER !== "webkit") {
    await frameTool(browser);
    await lyricTool(browser);
    await phoneFlow(browser);
  }
  await pagesFlow(browser);
} finally {
  await browser.close();
}
consoleErrors = [...new Set(consoleErrors)].filter(e => !/Report Only|report-only/i.test(e));
for (const e of consoleErrors.slice(0, 10)) failures++;
ok("console clean", consoleErrors.length === 0, consoleErrors.slice(0, 3).join(" | "));
ok("no failed same-origin requests", failedRequests.length === 0, failedRequests.slice(0, 3).join(" | "));
ok("no overflow", overflow.length === 0, overflow.slice(0, 3).join(" | "));

console.log("VERIFY_LIVE " + JSON.stringify({
  controls,
  downloads,
  overflow,
  consoleErrors: consoleErrors.slice(0, 10),
  failedRequests: failedRequests.slice(0, 10),
}));
process.exit(failures ? 1 : 0);
