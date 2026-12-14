"use client";

// Batch frame extraction, entirely in the browser: seek the one <video>
// element, capture each frame at native size as JPEG and zip them with
// fflate. Nothing uploads; the ZIP is assembled in memory.
import { zipSync } from "fflate";
import { formatMessage } from "@/lib/ui-strings";

export type BatchMode = "interval" | "count" | "list";

export type BatchFrame = { name: string; bytes: Uint8Array };

export const MIN_INTERVAL = 0.1;

export type StampPlan = { stamps: number[]; note: string };
export type StampError = "interval" | "count" | "list";

// Turn the visitor's mode + input into the list of timestamps to grab.
// The note is the honest math shown next to the result.
export function buildStamps(
  mode: BatchMode,
  input: { interval: number; count: number; list: string; duration: number; fps: number },
  notes: { interval: string; count: string; list: string },
): StampPlan | { error: StampError } {
  const lastSafe = Math.max(input.duration - 1 / input.fps, 0);
  if (mode === "interval") {
    if (!isFinite(input.interval) || input.interval < MIN_INTERVAL) return { error: "interval" };
    const steps = Math.floor(input.duration / input.interval);
    const stamps: number[] = [];
    for (let i = 0; i <= steps; i++) stamps.push(Math.min(i * input.interval, lastSafe));
    const gaps = Math.max(stamps.length - 1, 0);
    return {
      stamps,
      note: formatMessage(notes.interval, {
        count: stamps.length,
        steps: gaps,
        interval: input.interval,
        duration: input.duration.toFixed(1),
      }),
    };
  }
  if (mode === "count") {
    if (!isFinite(input.count) || input.count < 2 || input.count > 500) return { error: "count" };
    const step = input.duration / input.count;
    const stamps: number[] = [];
    for (let i = 0; i < input.count; i++) stamps.push(Math.min(i * step, lastSafe));
    return { stamps, note: formatMessage(notes.count, { count: input.count, step: step.toFixed(2) }) };
  }
  const seen = new Set<number>();
  const stamps: number[] = [];
  for (const line of input.list.split("\n")) {
    const s = line.trim().replace(",", ".");
    if (!s) continue;
    const m = s.match(/^(?:(\d+):)?(\d+(?:\.\d{1,3})?)$/);
    if (!m) return { error: "list" };
    const t = (m[1] ? Number(m[1]) * 60 : 0) + Number(m[2]);
    if (!isFinite(t) || t < 0) return { error: "list" };
    const key = Math.round(t * 1000);
    if (seen.has(key)) continue;
    seen.add(key);
    stamps.push(Math.min(t, lastSafe));
  }
  if (!stamps.length) return { error: "list" };
  stamps.sort((a, b) => a - b);
  return { stamps, note: formatMessage(notes.list, { count: stamps.length }) };
}

// The file name a ZIP entry carries: source_at_HH-MM-SS.mmm.jpg
export function baseName(name: string): string {
  const stem = name
    .replace(/\.[^.]+$/, "")
    .replace(/[^\w.-]+/g, "-")
    .slice(0, 48)
    .replace(/^-+|-+$/g, "");
  return stem || "video";
}

function stampName(t: number): string {
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = Math.floor(t % 60);
  const ms = Math.round((t - Math.floor(t)) * 1000);
  const pad = (n: number, w: number) => String(n).padStart(w, "0");
  return `${pad(h, 2)}-${pad(m, 2)}-${pad(s, 2)}.${pad(ms, 3)}`;
}

function seekTo(v: HTMLVideoElement, t: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const done = () => {
      cleanup();
      resolve();
    };
    const fail = () => {
      cleanup();
      reject(new Error("seek-failed"));
    };
    const cleanup = () => {
      v.removeEventListener("seeked", done);
      v.removeEventListener("error", fail);
      clearTimeout(timer);
    };
    const timer = setTimeout(fail, 10000);
    v.addEventListener("seeked", done);
    v.addEventListener("error", fail);
    v.currentTime = t;
  });
}

export async function extractBatch(
  video: HTMLVideoElement,
  fileName: string,
  stamps: number[],
  onProgress: (done: number, total: number) => void,
): Promise<BatchFrame[]> {
  const base = baseName(fileName);
  const canvas = document.createElement("canvas");
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no-2d");
  const frames: BatchFrame[] = [];
  for (let i = 0; i < stamps.length; i++) {
    await seekTo(video, stamps[i]);
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/jpeg", 0.92));
    if (!blob) throw new Error("encode-failed");
    frames.push({
      name: `${base}_at_${stampName(stamps[i])}.jpg`,
      bytes: new Uint8Array(await blob.arrayBuffer()),
    });
    onProgress(i + 1, stamps.length);
    // Yield so the page keeps painting the progress.
    await new Promise((r) => setTimeout(r, 0));
  }
  return frames;
}

export function zipFrames(frames: BatchFrame[]): Uint8Array {
  const map: Record<string, Uint8Array> = {};
  for (const f of frames) map[f.name] = f.bytes;
  return zipSync(map, { level: 0 });
}
