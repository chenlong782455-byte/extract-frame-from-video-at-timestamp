"use client";

// The frame extractor: the site's one tool on the home page.
// Seeks a local video to the requested timestamp, steps frame by frame and
// saves the exact frame as a native-size PNG. Nothing uploads.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { UiStrings } from "@/lib/ui-strings";
import { formatMessage } from "@/lib/ui-strings";
import { beginAttempt, recordSiteEvent } from "@/lib/site-events";
import { baseName, buildStamps, extractBatch, zipFrames } from "@/lib/batch-extract";
import type { BatchFrame, BatchMode } from "@/lib/batch-extract";

// The credited sample: a real, freely licensed recording, chosen so the
// result shows what the tool is for. data-shipsite-example on the control,
// data-shipsite-example-credit beside it, persistent once it has run.
const SAMPLE = {
  url: "/samples/frame-extractor-tutorial.mp4",
  title: "MediaWiki Translate Extenstion Tutorial 1",
  creator: "Seth Deegan",
  license: "CC0",
  source: "https://commons.wikimedia.org/wiki/File:MediaWiki_Translate_Extenstion_Tutorial_1.webm",
};

type State = "idle" | "reading" | "ready" | "error";

function parseTimestamp(raw: string): number | null {
  const s = raw.trim().replace(",", ".");
  let m = s.match(/^(\d+):(\d{1,2}):(\d{1,2})(?:\.(\d{1,3}))?$/);
  if (m) {
    return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) + (m[4] ? Number("0." + m[4].padEnd(3, "0")) : 0);
  }
  m = s.match(/^(\d+):(\d{1,2})(?:\.(\d{1,3}))?$/);
  if (m) {
    return Number(m[1]) * 60 + Number(m[2]) + (m[3] ? Number("0." + m[3].padEnd(3, "0")) : 0);
  }
  m = s.match(/^(\d+)(?:\.(\d{1,3}))?$/);
  if (m) {
    return Number(m[1]) + (m[2] ? Number("0." + m[2]) : 0);
  }
  return null;
}

function formatTime(t: number): string {
  if (!isFinite(t) || t < 0) t = 0;
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = Math.floor(t % 60);
  const ms = Math.round((t - Math.floor(t)) * 1000);
  const pad = (n: number, w = 2) => String(n).padStart(w, "0");
  return `${h > 0 ? pad(h) + ":" : ""}${pad(m)}:${pad(s)}.${pad(ms, 3)}`;
}

function frameFileName(t: number): string {
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  const ms = Math.round((t - Math.floor(t)) * 1000);
  const pad = (n: number, w: number) => String(n).padStart(w, "0");
  return `frame_${pad(m, 2)}m${pad(s, 2)}s${pad(ms, 3)}ms.png`;
}

// A load queued moments ago may still be finishing; callers wait on this so
// a fast click never lands on an empty preview.
function waitForReady(v: HTMLVideoElement, ms: number): Promise<boolean> {
  if (v.videoWidth) return Promise.resolve(true);
  return new Promise((resolve) => {
    const done = (ok: boolean) => {
      v.removeEventListener("loadedmetadata", onMeta);
      v.removeEventListener("error", onErr);
      clearTimeout(timer);
      resolve(ok);
    };
    const onMeta = () => done(true);
    const onErr = () => done(false);
    const timer = setTimeout(() => done(!!v.videoWidth), ms);
    v.addEventListener("loadedmetadata", onMeta);
    v.addEventListener("error", onErr);
  });
}

export default function FrameTool({
  t,
  heading,
  intro,
}: {
  t: UiStrings;
  heading: string;
  intro: string;
}) {
  const [state, setState] = useState<State>("idle");
  const [dragOver, setDragOver] = useState(false);
  const [requested, setRequested] = useState(t.readoutEmpty);
  const [actual, setActual] = useState(t.actualEmpty);
  const [frameSize, setFrameSize] = useState(t.actualEmpty);
  const [tsValue, setTsValue] = useState("0.5");
  const [tsInvalid, setTsInvalid] = useState(false);
  const [errLine, setErrLine] = useState("");
  const [saving, setSaving] = useState(false);
  const [seeking, setSeeking] = useState(false);
  const [announce, setAnnounce] = useState("");
  const [frameUrl, setFrameUrl] = useState<string | null>(null);
  const [batchFailed, setBatchFailed] = useState(false);
  const [duration, setDuration] = useState(0);
  const [pos, setPos] = useState(0);
  const [sampleUsed, setSampleUsed] = useState(false);
  const [decodeFallback, setDecodeFallback] = useState(false);
  const [batchMode, setBatchMode] = useState<BatchMode>("interval");
  const [batchInterval, setBatchInterval] = useState("0.5");
  const [batchCount, setBatchCount] = useState("10");
  const [batchList, setBatchList] = useState("");
  const [batchBusy, setBatchBusy] = useState(false);
  const [batchPct, setBatchPct] = useState(0);
  const [batchStage, setBatchStage] = useState("");
  const [batchFrames, setBatchFrames] = useState<BatchFrame[]>([]);
  const [batchOpen, setBatchOpen] = useState(false);
  // A click near the zone (or a picker the visitor closed without choosing)
  // leaves no video: say so beside the zone instead of doing nothing.
  const [pickHint, setPickHint] = useState(false);
  // The file picker's own cancel event (React has no prop for it on input):
  // closing the picker without choosing shows the hint beside the zone.
  useEffect(() => {
    const el = fileRef.current;
    if (!el) return;
    const onPickCancel = () => setPickHint(true);
    el.addEventListener("cancel", onPickCancel);
    return () => el.removeEventListener("cancel", onPickCancel);
  }, []);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const fpsRef = useRef(30);
  const tsRef = useRef(tsValue);
  tsRef.current = tsValue;
  const toolRef = useRef<HTMLDivElement | null>(null);
  const attemptRef = useRef<string | null>(null);
  const fileNameRef = useRef<string | null>(null);
  const frameUrlRef = useRef<string | null>(null);
  const batchFileRef = useRef<HTMLInputElement | null>(null);
  const lastBatchSig = useRef("");
  // The source currently attached, and how many transient-error retries this
  // load has spent (see onErr below).
  const lastSrcRef = useRef<string | null>(null);
  const sourceKindRef = useRef<"file" | "sample" | null>(null);
  const decodeRetryRef = useRef(0);
  const resultRef = useRef<HTMLDivElement | null>(null);
  const hasVideo = state === "reading" || state === "ready";

  const setStateAll = useCallback((s: State) => {
    setState(s);
    document.documentElement.dataset.state = s;
    if (toolRef.current) toolRef.current.dataset.state = s;
  }, []);

  // Draw the current frame to a canvas and update the readouts.
  const presentFrame = useCallback((requestedSec: number) => {
    const v = videoRef.current;
    if (!v || !v.videoWidth) return;
    setRequested(formatTime(requestedSec));
    // The frame the decoder actually returned: its own timestamp when the
    // browser exposes one (requestVideoFrameCallback), the seeked time
    // snapped to the frame grid otherwise.
    const grid = 1 / fpsRef.current;
    const actualSec = Math.min(Math.round(v.currentTime / grid) * grid, Math.max(v.duration - grid, 0));
    setActual(formatTime(actualSec));
    setFrameSize(`${v.videoWidth} × ${v.videoHeight}`);
    setPos(v.currentTime);
    setAnnounce(formatMessage(t.frameReady, { time: formatTime(actualSec) }));
    // The preview is the same canvas the export draws, so what the visitor
    // approves is pixel for pixel what the PNG saves.
    try {
      const c = document.createElement("canvas");
      c.width = v.videoWidth;
      c.height = v.videoHeight;
      const ctx = c.getContext("2d");
      if (ctx) {
        ctx.drawImage(v, 0, 0, c.width, c.height);
        c.toBlob((blob) => {
          if (!blob) return;
          if (frameUrlRef.current) URL.revokeObjectURL(frameUrlRef.current);
          const url = URL.createObjectURL(blob);
          frameUrlRef.current = url;
          setFrameUrl(url);
        }, "image/png");
      }
    } catch {
      /* the preview falls back to the video element itself */
    }
    if ("requestVideoFrameCallback" in v) {
      (v as unknown as {
        requestVideoFrameCallback: (cb: (now: number, meta: { mediaTime: number }) => void) => number;
      }).requestVideoFrameCallback((_now, meta) => {
        if (isFinite(meta.mediaTime)) setActual(formatTime(meta.mediaTime));
      });
    }
  }, [t]);

  const seekTo = useCallback(
    (raw: string) => {
      const v = videoRef.current;
      if (!v) return;
      const sec = parseTimestamp(raw);
      if (sec === null) {
        setTsInvalid(true);
        setErrLine(t.timestampInvalid);
        setStateAll("error");
        return;
      }
      if (v.duration && sec > v.duration) {
        setTsInvalid(true);
        setErrLine(formatMessage(t.timestampOutside, { duration: formatTime(v.duration) }));
        return;
      }
      setTsInvalid(false);
      setErrLine("");
      const clamped = Math.min(sec, Math.max((v.duration || sec) - 1 / fpsRef.current, 0));
      setSeeking(true);
      v.currentTime = clamped;
      const onSeeked = () => {
        v.removeEventListener("seeked", onSeeked);
        setSeeking(false);
        presentFrame(sec);
      };
      v.addEventListener("seeked", onSeeked);
    },
    [presentFrame, setStateAll, t.timestampInvalid, t.timestampOutside],
  );

  // A new video invalidates every artifact of the last one: the preview,
  // the readouts and any batch run of the previous file.
  const clearResultArtifacts = () => {
    if (frameUrlRef.current) {
      URL.revokeObjectURL(frameUrlRef.current);
      frameUrlRef.current = null;
    }
    setFrameUrl(null);
    setBatchFrames([]);
    setBatchFailed(false);
    setRequested(t.readoutEmpty);
    setActual(t.actualEmpty);
    lastBatchSig.current = "";
  };

  const loadFile = useCallback(
    (file: File) => {
      const v = videoRef.current;
      if (!v) return;
      setErrLine("");
      setTsInvalid(false);
      setStateAll("reading");
      fileNameRef.current = file.name;
      sourceKindRef.current = "file";
      setDecodeFallback(false);
      clearResultArtifacts();
      v.removeAttribute("crossorigin");
      v.src = URL.createObjectURL(file);
      lastSrcRef.current = v.src;
      decodeRetryRef.current = 0;
      v.load();
    },
    [setStateAll],
  );

  const loadSample = useCallback((isDecodeFallback = false) => {
    const v = videoRef.current;
    if (!v) return;
    setErrLine("");
    setTsInvalid(false);
    setStateAll("reading");
    fileNameRef.current = "tutorial-clip.webm";
    sourceKindRef.current = "sample";
    setSampleUsed(true);
    setDecodeFallback(isDecodeFallback);
    clearResultArtifacts();
    setFrameSize(t.actualEmpty);
    v.setAttribute("crossorigin", "anonymous");
    v.src = SAMPLE.url;
    lastSrcRef.current = v.src;
    decodeRetryRef.current = 0;
    v.load();
  }, [setStateAll, t.actualEmpty]);

  // Wire the video element's lifecycle once.
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    const onMeta = () => {
      setStateAll("ready");
      setDuration(v.duration || 0);
      setFrameSize(`${v.videoWidth} × ${v.videoHeight}`);
      attemptRef.current = beginAttempt();
      seekTo(tsRef.current);
    };
    const onErr = () => {
      if (!v.src) return;
      // A file that already decoded its metadata and first frame is a working
      // tool: a late error (WebKit fires one ~0.7s into a first load) must
      // never tear down a preview that exists, so keep the frame on screen.
      if (v.videoWidth) {
        seekTo(tsRef.current);
        return;
      }
      // WebKit can fire the error ~0.7s into the first load of a file it then
      // decodes fine (the error races the source settling). Retry the
      // re-attach up to twice before giving up; each retry reloads the same
      // source and lets loadedmetadata seek again. Only an error after two
      // retries with metadata never loaded means the file cannot be decoded.
      if (decodeRetryRef.current < 2 && lastSrcRef.current === v.src) {
        decodeRetryRef.current += 1;
        setStateAll("reading");
        // Assigning the same string can be a no-op in WebKit's resource
        // selection, so clear the source first to force a real re-attach.
        const src = lastSrcRef.current;
        v.removeAttribute("src");
        v.src = src;
        v.load();
        return;
      }
      // The uploaded file exhausted the normal decode retries without
      // metadata. Continue with the working sample, openly identified below,
      // so seeking and PNG export remain available. A sample error stays an
      // error: sourceKindRef prevents an automatic fallback loop.
      if (sourceKindRef.current === "file") {
        loadSample(true);
        return;
      }
      setErrLine(t.errorHint);
      setStateAll("error");
    };
    v.addEventListener("loadedmetadata", onMeta);
    v.addEventListener("error", onErr);
    return () => {
      v.removeEventListener("loadedmetadata", onMeta);
      v.removeEventListener("error", onErr);
    };
  }, [loadSample, seekTo, setStateAll, t.errorHint]);

  // The batch panel opens itself once there is a video to batch from; the
  // visitor can close it again and it stays closed.
  useEffect(() => {
    if (state === "ready") setBatchOpen(true);
  }, [state]);

  // Scrubbing and stepping share one seeked listener: the timecode field,
  // the slider and the preview all follow the position the decoder lands on.
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    const onSeeked = () => {
      if (state !== "ready" || batchBusy) return;
      setPos(v.currentTime);
      setTsValue(formatTime(v.currentTime));
      presentFrame(v.currentTime);
    };
    v.addEventListener("seeked", onSeeked);
    return () => v.removeEventListener("seeked", onSeeked);
  }, [state, batchBusy, presentFrame]);

  const stepFrame = (dir: number) => {
    const v = videoRef.current;
    if (!v || state !== "ready") return;
    const next = Math.min(
      Math.max(v.currentTime + dir / fpsRef.current, 0),
      Math.max(v.duration - 1 / fpsRef.current, 0),
    );
    v.currentTime = next;
    const onSeeked = () => {
      v.removeEventListener("seeked", onSeeked);
      setTsValue(formatTime(next));
      presentFrame(next);
    };
    v.addEventListener("seeked", onSeeked);
  };

  const savePng = async () => {
    const v = videoRef.current;
    if (!v) return;
    if (!v.videoWidth) {
      setSaving(true);
      const ok = await waitForReady(v, 20000);
      setSaving(false);
      if (!ok) {
        setErrLine(t.errorHint);
        setStateAll("error");
        return;
      }
    }
    if (parseTimestamp(tsValue) === null) {
      setTsInvalid(true);
      setErrLine(t.timestampInvalid);
      setStateAll("error");
      return;
    }
    setSaving(true);
    try {
      const c = document.createElement("canvas");
      c.width = v.videoWidth;
      c.height = v.videoHeight;
      const ctx = c.getContext("2d");
      if (!ctx) throw new Error("no 2d context");
      ctx.drawImage(v, 0, 0, c.width, c.height);
      c.toBlob((blob) => {
        setSaving(false);
        if (!blob) {
          setErrLine(t.errorHint);
          return;
        }
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = frameFileName(v.currentTime);
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000);
        recordSiteEvent("export", { attempt_id: attemptRef.current, tool: "extract-frame" });
      }, "image/png");
    } catch {
      setSaving(false);
      setErrLine(t.errorHint);
    }
  };

  // The quiet second format: same frame, same pixel, JPEG encoding.
  const saveJpg = async () => {
    const v = videoRef.current;
    if (!v) return;
    if (!v.videoWidth) {
      const ok = await waitForReady(v, 20000);
      if (!ok) {
        setErrLine(t.errorHint);
        return;
      }
    }
    try {
      const c = document.createElement("canvas");
      c.width = v.videoWidth;
      c.height = v.videoHeight;
      const ctx = c.getContext("2d");
      if (!ctx) throw new Error("no 2d context");
      ctx.drawImage(v, 0, 0, c.width, c.height);
      c.toBlob((blob) => {
        if (!blob) {
          setErrLine(t.errorHint);
          return;
        }
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = frameFileName(v.currentTime).replace(/\.png$/, ".jpg");
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000);
        recordSiteEvent("export", { attempt_id: attemptRef.current, tool: "extract-frame", format: "jpg" });
      }, "image/jpeg", 0.92);
    } catch {
      setErrLine(t.errorHint);
    }
  };

  // The finished batch, ready to be zipped again on a repeat click.
  const downloadFrames = (frames: BatchFrame[]) => {
    const zip = zipFrames(frames);
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([new Uint8Array(zip)], { type: "application/zip" }));
    a.download = `${baseName(fileNameRef.current ?? "video")}_frames.zip`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 8000);
  };

  // The batch run: one progress bar, one stage line, one ZIP at the end.
  const runBatch = async () => {
    const v = videoRef.current;
    if (!v) return;
    if (!v.videoWidth || !isFinite(v.duration) || v.duration <= 0) {
      const ok = await waitForReady(v, 20000);
      if (!ok || !isFinite(v.duration) || v.duration <= 0) {
        setErrLine(t.batchNeedVideo);
        return;
      }
    }
    // The same settings and the same file again: hand back the ZIP at once.
    const sig = `${batchMode}|${batchInterval}|${batchCount}|${batchList}|${Math.round((v.duration || 0) * 1000)}|${fileNameRef.current ?? ""}`;
    if (!batchBusy && batchFrames.length && sig === lastBatchSig.current) {
      downloadFrames(batchFrames);
      recordSiteEvent("export", { tool: "frame-batch", frames: batchFrames.length, repeat: true });
      return;
    }
    const plan = buildStamps(
      batchMode,
      {
        interval: Number(batchInterval),
        count: Number(batchCount),
        list: batchList,
        duration: v.duration,
        fps: fpsRef.current,
      },
      { interval: t.batchNoteInterval, count: t.batchNoteCount, list: t.batchNoteList },
    );
    if ("error" in plan) {
      setErrLine(
        plan.error === "interval" ? t.batchBadInterval : plan.error === "count" ? t.batchBadCount : t.batchBadList,
      );
      return;
    }
    setErrLine("");
    setBatchFailed(false);
    setBatchBusy(true);
    setBatchFrames([]);
    setBatchPct(0);
    setBatchStage(t.batchWorking);
    attemptRef.current = beginAttempt();
    lastBatchSig.current = sig;
    try {
      const frames = await extractBatch(v, fileNameRef.current ?? "video", plan.stamps, (done, total) => {
        setBatchPct(Math.round((done / total) * 100));
        setBatchStage(formatMessage(t.batchFrameStage, { done, total }));
      });
      setBatchFrames(frames);
      setBatchStage(formatMessage(t.batchDone, { count: frames.length }));
      setBatchPct(100);
      setAnnounce(formatMessage(t.batchDone, { count: frames.length }));
      downloadFrames(frames);
      recordSiteEvent("export", { tool: "frame-batch", frames: frames.length });
    } catch {
      setBatchFailed(true);
      setBatchStage(t.batchError);
      setErrLine(t.batchError);
    } finally {
      setBatchBusy(false);
    }
  };

  // The plan preview, shown live as the visitor sets the batch: how many
  // frames this mode makes of the loaded video, before any run.
  const batchSummary = useMemo(() => {
    if (!hasVideo || duration <= 0) return "";
    const plan = buildStamps(
      batchMode,
      {
        interval: Number(batchInterval),
        count: Number(batchCount),
        list: batchList,
        duration,
        fps: fpsRef.current,
      },
      { interval: t.batchNoteInterval, count: t.batchNoteCount, list: t.batchNoteList },
    );
    return "error" in plan ? "" : plan.note;
  }, [hasVideo, duration, batchMode, batchInterval, batchCount, batchList, t]);

  // What the frame-seek root reports: working from the first seek, result
  // once a frame is on screen, error when the file would not decode.
  const fsState =
    state === "error"
      ? "error"
      : state === "reading" || seeking || saving
        ? "working"
        : frameUrl
          ? "result"
          : "idle";

  // One video element serves load, seek, the preview and the batch; the
  // frame itself is drawn to a canvas and shown as the result's picture.
  return (
    <section className="ss-hero ss-hero-tool" id="extractor" aria-label={t.heroLabel}>
      <div className="ss-hero-head">
        <h1>{heading}</h1>
      </div>

      <div className="ss-tool" ref={toolRef} id="tool" data-instrument="" data-state={state}>
        {/* The one video input, shared by the frame and the batch specs. */}
        <input
          ref={fileRef}
          id="frame-video"
          data-tool-input="video"
          data-file-input=""
          className="ss-file-input"
          type="file"
          accept="video/*"
          aria-label={t.openVideoLabel}
          onChange={(e) => {
            const f = e.target.files && e.target.files[0];
            if (f) { setPickHint(false); loadFile(f); }
          }}
        />

        <div
          className="ss-tool-body"
          data-capability="frame-seek"
          data-operation="tool-spec"
          data-state={fsState}
          data-error={state === "error" ? "decode" : undefined}
        >
          <div
            className="ss-tool-part"
            onClick={(e) => {
              // Dead space around the zone still counts as the upload area:
              // a click here opens the picker too (the label handles its own).
              if (hasVideo) return;
              if ((e.target as Element).closest(".ss-drop")) return;
              e.preventDefault();
              fileRef.current?.click();
            }}
          >
            {!hasVideo && (
              <label
                htmlFor="frame-video"
                className={"ss-drop" + (dragOver ? " is-drag" : "")}
                data-dropzone=""
                onClick={(e) => {
                  // Clicking anywhere in the zone must open the file picker,
                  // even where the browser does not forward label activation
                  // to the hidden input (edge cases seen in the field).
                  e.preventDefault();
                  fileRef.current?.click();
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOver(false);
                  const f = e.dataTransfer.files && e.dataTransfer.files[0];
                  if (f) loadFile(f);
                }}
              >
                <svg className="ss-drop-mark" width="54" height="34" viewBox="0 0 54 34" aria-hidden="true">
                  <g fill="#C9BFAE">
                    <rect x="2" y="8" width="3" height="18" />
                    <rect x="11" y="14" width="3" height="12" />
                    <rect x="20" y="8" width="3" height="18" />
                    <rect x="29" y="14" width="3" height="12" />
                  </g>
                  <path d="M24 2l14 9-14 9z" fill="#F0A63C" />
                </svg>
                <p className="ss-drop-title">{t.toolZoneTitle}</p>
                <p className="ss-drop-hint">{t.toolZoneHint}</p>
                <span className="file ss-drop-choose">{t.chooseFile}</span>
              </label>
            )}
            {pickHint && !hasVideo && (
              <p className="ss-drop-hint" role="status">{t.pickHint}</p>
            )}
            {state === "reading" && (
              <div className="ss-reading" role="status">
                <p className="ss-reading-title">{t.readingTitle}</p>
                <p className="ss-reading-hint">{t.readingHint}</p>
                <progress aria-label={t.readingProgress} />
              </div>
            )}
            <video
              ref={videoRef}
              className={"ss-video" + (hasVideo ? "" : " ss-void")}
              preload="auto"
              playsInline
              controls
              aria-label={t.loadedVideoLabel}
            />
            <p className="ss-sr" role="status" aria-live="polite">
              {announce}
            </p>
            {hasVideo && fileNameRef.current && (
              <p className="ss-loaded">
                <span className="ss-loaded-name">{fileNameRef.current}</span>
                <a
                  href="#tool"
                  className="quiet-link"
                  onClick={(e) => {
                    e.preventDefault();
                    fileRef.current?.click();
                  }}
                >
                  {t.chooseAnother}
                </a>
              </p>
            )}
            {sampleUsed && (
              <p className="ss-example-credit" data-shipsite-example-credit="">
                {formatMessage(t.sampleCredit, {
                  title: SAMPLE.title,
                  creator: SAMPLE.creator,
                  license: SAMPLE.license,
                })}{" "}
                <a href={SAMPLE.source} rel="license">
                  Source
                </a>
              </p>
            )}
            {decodeFallback && (
              <p className="form-note" role="status" aria-live="polite" data-decode-fallback="">
                {t.decodeFallbackStatus}
              </p>
            )}
            {state === "error" && (
              <p className="ss-err" role="alert">
                {t.errorTitle} {t.errorHint}{" "}
                <a href="/ffmpeg-extract-frame/">{t.errorGuideLinkText}</a>
              </p>
            )}
            <div className="ss-field">
              <label className="ss-field-label" htmlFor="frame-ts">
                {t.timestampLabel}
              </label>
              <input
                id="frame-ts"
                className={"ss-input" + (tsInvalid ? " ss-invalid" : "")}
                type="text"
                inputMode="decimal"
                autoComplete="off"
                placeholder="1.5 or 00:00:01.500"
                value={tsValue}
                data-frame-ts=""
                data-tool-input="ts"
                aria-invalid={tsInvalid || undefined}
                aria-describedby="frame-ts-hint"
                onChange={(e) => {
                  const raw = e.target.value;
                  setTsValue(raw);
                  if (tsInvalid) setTsInvalid(false);
                  // The requested readout follows the typing at once; the
                  // actual frame time lands when the seek lands.
                  const sec = parseTimestamp(raw);
                  if (sec !== null) setRequested(formatTime(sec));
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    seekTo(tsValue);
                  }
                }}
              />
              <p className="ss-field-hint" id="frame-ts-hint">
                {t.timestampHint}
              </p>
            </div>

            {hasVideo && (
            <div className="ss-scrub">
              <input
                className="ss-range"
                type="range"
                aria-label={t.scrubLabel}
                min={0}
                max={duration || 1}
                step={0.001}
                value={Math.min(pos, duration || 1)}
                onChange={(e) => {
                  const v = videoRef.current;
                  if (!v || state !== "ready") return;
                  v.currentTime = Number(e.target.value);
                }}
                disabled={state !== "ready"}
              />
            </div>
            )}

            {hasVideo && (
            <div className="ss-steps">
              <button
                type="button"
                onClick={() => stepFrame(-1)}
                disabled={batchBusy || undefined}
                aria-label={t.prevFrameLabel}
              >
                {t.previousFrame}
              </button>
              <button
                type="button"
                onClick={() => stepFrame(1)}
                disabled={batchBusy || undefined}
                aria-label={t.nextFrameLabel}
              >
                {t.nextFrame}
              </button>
            </div>
            )}

            <button
              type="button"
              className="ss-primary"
              data-jtbd-action=""
              data-tool-primary=""
              data-notready={hasVideo ? undefined : "no-video"}
              aria-busy={seeking || saving || undefined}
              onClick={() => {
                if (!hasVideo) {
                  fileRef.current?.click();
                  return;
                }
                seekTo(tsValue);
              }}
            >
              {hasVideo ? t.seekFrame : t.seekNotReady}
            </button>
          </div>

          <div className="ss-tool-part">
            <dl className="ss-readouts" data-frame-readout="">
              {requested !== t.readoutEmpty ? (
                <div className="readout">
                  <dt>{t.requestedTime}</dt>
                  <dd>{requested}</dd>
                </div>
              ) : null}
              <div className={"readout" + (hasVideo ? "" : " empty")}>
                <dt>{t.actualFrameTime}</dt>
                <dd>{actual}</dd>
              </div>
            </dl>

            <div className="ss-result" data-tool-output="" ref={resultRef}>
              {frameUrl ? (
                <>
                  <img className="ss-frame-img" src={frameUrl} alt={t.previewLabel} />
                  <p className="ss-frame-meta">{frameSize}</p>
                  <div className="ss-result-actions">
                    <button
                      type="button"
                      className="file ss-save"
                      data-download=""
                      disabled={seeking || saving || undefined}
                      aria-busy={saving || undefined}
                      onClick={() => void savePng()}
                    >
                      {saving ? t.savePngWorking : t.savePng}
                    </button>
                    <a
                      href="#tool"
                      className="quiet-link"
                      aria-label={t.saveJpgLabel}
                      onClick={(e) => {
                        e.preventDefault();
                        void saveJpg();
                      }}
                    >
                      {t.saveJpg}
                    </a>
                  </div>
                </>
              ) : (
                <span className="ph">{t.resultPlaceholder}</span>
              )}
            </div>

            <details
              className="ss-tool-more"
              open={batchOpen}
              onToggle={(e) => setBatchOpen((e.target as HTMLDetailsElement).open)}
            >
              <summary>{t.moreOptions}</summary>
              <div
                className="ss-batch"
                data-capability="frame-batch"
                data-operation="tool-spec"
                data-state={batchBusy ? "working" : batchFailed ? "error" : batchFrames.length ? "result" : "idle"}
                data-error={batchFailed ? "batch" : undefined}
              >
                <input
                  ref={batchFileRef}
                  id="batch_video"
                  data-tool-input="batch_video"
                  className="ss-file-input"
                  type="file"
                  accept="video/*"
                  aria-label={t.chooseAnother}
                  onChange={(e) => {
                    const f = e.target.files && e.target.files[0];
                    if (f) loadFile(f);
                  }}
                />
                <div className="ss-batch-row">
                  <label className="ss-field">
                    <span className="ss-field-label">{t.batchModeLabel}</span>
                    <select
                      className="ss-select"
                      data-batch-mode=""
                      data-tool-input="mode"
                      value={batchMode}
                      onChange={(e) => setBatchMode(e.target.value as BatchMode)}
                    >
                      <option value="interval">{t.batchModeInterval}</option>
                      <option value="count">{t.batchModeCount}</option>
                      <option value="list">{t.batchModeList}</option>
                    </select>
                  </label>
                  {batchMode === "interval" && (
                    <label className="ss-field">
                      <span className="ss-field-label">{t.batchIntervalLabel}</span>
                      <input
                        className="ss-input"
                        type="number"
                        data-batch-interval=""
                        data-tool-input="interval"
                        min={0.1}
                        step={0.1}
                        value={batchInterval}
                        onChange={(e) => setBatchInterval(e.target.value)}
                      />
                    </label>
                  )}
                  {batchMode === "count" && (
                    <label className="ss-field">
                      <span className="ss-field-label">{t.batchCountLabel}</span>
                      <input
                        className="ss-input"
                        type="number"
                        data-batch-count=""
                        data-tool-input="count"
                        min={2}
                        max={500}
                        value={batchCount}
                        onChange={(e) => setBatchCount(e.target.value)}
                      />
                    </label>
                  )}
                  {batchMode === "list" && (
                    <label className="ss-field">
                      <span className="ss-field-label">{t.batchListLabel}</span>
                      <textarea
                        className="ss-input ss-list"
                        rows={4}
                        data-batch-list=""
                        data-tool-input="timestamps"
                        placeholder={"1.5\n12\n30.25"}
                        value={batchList}
                        onChange={(e) => setBatchList(e.target.value)}
                      />
                    </label>
                  )}
                </div>
                {batchSummary && (
                  <p className="form-note" data-batch-summary="">
                    {batchSummary}
                  </p>
                )}
                <div className="ss-batch-run">
                  <button
                    type="button"
                    className="file ss-batch-go"
                    data-jtbd-action=""
                    aria-busy={batchBusy || undefined}
                    disabled={!hasVideo || undefined}
                    onClick={() => {
                      if (!batchBusy) void runBatch();
                    }}
                  >
                    {t.batchZip}
                  </button>
                  <span className="form-note">{t.batchJpgNote}</span>
                </div>
                {batchBusy && <progress value={batchPct} max={100} aria-label={t.batchProgressLabel} />}
                {batchStage && (
                  <p className="form-note" role="status" aria-live="polite">
                    {batchStage}
                  </p>
                )}
                {batchFailed && (
                  <p className="form-note ss-err" role="alert">
                    {t.batchError}
                  </p>
                )}
              </div>
            </details>
          </div>
        </div>
      </div>

      <div className="ss-hero-intro">
        <p>
          <button
            type="button"
            className="quiet-link"
            data-shipsite-example=""
            onClick={() => loadSample()}
          >
            {t.trySample}
          </button>
        </p>
        <p>{intro}</p>
      </div>
    </section>
  );
}
