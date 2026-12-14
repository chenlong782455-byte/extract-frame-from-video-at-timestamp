"use client";

// The frame extractor: the site's one tool on the home page.
// Seeks a local video to the requested timestamp, steps frame by frame and
// saves the exact frame as a native-size PNG. Nothing uploads.
import { useCallback, useEffect, useRef, useState } from "react";
import type { UiStrings } from "@/lib/ui-strings";
import { formatMessage } from "@/lib/ui-strings";
import { beginAttempt, recordSiteEvent } from "@/lib/site-events";
import { baseName, buildStamps, extractBatch, zipFrames } from "@/lib/batch-extract";
import type { BatchFrame, BatchMode } from "@/lib/batch-extract";

// The credited sample: a real, freely licensed recording, chosen so the
// result shows what the tool is for. data-shipsite-example on the control,
// data-shipsite-example-credit beside it, persistent once it has run.
const SAMPLE = {
  url: "/samples/frame-extractor-tutorial.webm",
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

export default function FrameTool({ t }: { t: UiStrings }) {
  const [state, setState] = useState<State>("idle");
  const [dragOver, setDragOver] = useState(false);
  const [requested, setRequested] = useState("--");
  const [actual, setActual] = useState("--");
  const [frameSize, setFrameSize] = useState(t.frameSizeUnknown);
  const [tsValue, setTsValue] = useState("0:01.000");
  const [tsInvalid, setTsInvalid] = useState(false);
  const [errLine, setErrLine] = useState("");
  const [saving, setSaving] = useState(false);
  const [batchMode, setBatchMode] = useState<BatchMode | "single">("single");
  const [batchInterval, setBatchInterval] = useState("0.5");
  const [batchCount, setBatchCount] = useState("10");
  const [batchList, setBatchList] = useState("");
  const [batchBusy, setBatchBusy] = useState(false);
  const [batchPct, setBatchPct] = useState(0);
  const [batchStage, setBatchStage] = useState("");
  const [batchNote, setBatchNote] = useState("");
  const [batchFrames, setBatchFrames] = useState<BatchFrame[]>([]);
  const [batchOpen, setBatchOpen] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const fpsRef = useRef(30);
  const tsRef = useRef(tsValue);
  tsRef.current = tsValue;
  const toolRef = useRef<HTMLDivElement | null>(null);
  const attemptRef = useRef<string | null>(null);
  const completedRef = useRef(false);
  const fileNameRef = useRef<string | null>(null);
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
    if (!completedRef.current) {
      completedRef.current = true;
      recordSiteEvent("task_complete", { attempt_id: attemptRef.current, tool: "extract-frame" });
    }
    if ("requestVideoFrameCallback" in v) {
      (v as unknown as {
        requestVideoFrameCallback: (cb: (now: number, meta: { mediaTime: number }) => void) => number;
      }).requestVideoFrameCallback((_now, meta) => {
        if (isFinite(meta.mediaTime)) setActual(formatTime(meta.mediaTime));
      });
    }
  }, []);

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
      v.currentTime = clamped;
      const onSeeked = () => {
        v.removeEventListener("seeked", onSeeked);
        presentFrame(sec);
      };
      v.addEventListener("seeked", onSeeked);
    },
    [presentFrame, setStateAll, t.timestampInvalid, t.timestampOutside],
  );

  const loadFile = useCallback(
    (file: File) => {
      const v = videoRef.current;
      if (!v) return;
      setErrLine("");
      setTsInvalid(false);
      setStateAll("reading");
      fileNameRef.current = file.name;
      v.removeAttribute("crossorigin");
      v.src = URL.createObjectURL(file);
      v.load();
    },
    [setStateAll],
  );

  const loadSample = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    setErrLine("");
    setTsInvalid(false);
    setStateAll("reading");
    fileNameRef.current = "tutorial-clip.webm";
    v.setAttribute("crossorigin", "anonymous");
    v.src = SAMPLE.url;
    v.load();
  }, [setStateAll]);

  // Wire the video element's lifecycle once.
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    const onMeta = () => {
      setStateAll("ready");
      setFrameSize(`${v.videoWidth} × ${v.videoHeight}`);
      const attempt = beginAttempt();
      attemptRef.current = attempt;
      completedRef.current = false;
      recordSiteEvent("task_start", { attempt_id: attempt, tool: "extract-frame" });
      seekTo(tsRef.current);
    };
    const onErr = () => {
      if (!v.src) return;
      setErrLine("");
      setStateAll("error");
      recordSiteEvent("task_failure", { attempt_id: attemptRef.current, tool: "extract-frame" });
    };
    v.addEventListener("loadedmetadata", onMeta);
    v.addEventListener("error", onErr);
    return () => {
      v.removeEventListener("loadedmetadata", onMeta);
      v.removeEventListener("error", onErr);
    };
  }, [seekTo, setStateAll]);

  // The batch panel opens itself once there is a video to batch from; the
  // visitor can close it again and it stays closed.
  useEffect(() => {
    if (state === "ready") setBatchOpen(true);
  }, [state]);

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
    const plan = buildStamps(batchMode, {
      interval: Number(batchInterval),
      count: Number(batchCount),
      list: batchList,
      duration: v.duration,
      fps: fpsRef.current,
    });
    if ("error" in plan) {
      setErrLine(
        plan.error === "interval" ? t.batchBadInterval : plan.error === "count" ? t.batchBadCount : t.batchBadList,
      );
      return;
    }
    setErrLine("");
    setBatchBusy(true);
    setBatchFrames([]);
    setBatchNote("");
    setBatchPct(0);
    setBatchStage(t.batchWorking);
    const attempt = beginAttempt();
    attemptRef.current = attempt;
    recordSiteEvent("task_start", { attempt_id: attempt, tool: "frame-batch", mode: batchMode });
    try {
      const frames = await extractBatch(v, fileNameRef.current ?? "video", plan.stamps, (done, total) => {
        setBatchPct(Math.round((done / total) * 100));
        setBatchStage(formatMessage(t.batchFrameStage, { done, total }));
      });
      setBatchFrames(frames);
      setBatchNote(`${plan.note}, JPEG ${v.videoWidth} × ${v.videoHeight}`);
      setBatchStage(formatMessage(t.batchDone, { count: frames.length }));
      setBatchPct(100);
      recordSiteEvent("task_complete", { attempt_id: attempt, tool: "frame-batch", frames: frames.length });
    } catch {
      setBatchStage(t.batchError);
      setErrLine(t.batchError);
      recordSiteEvent("task_failure", { attempt_id: attempt, tool: "frame-batch" });
    } finally {
      setBatchBusy(false);
    }
  };

  const downloadZip = () => {
    if (!batchFrames.length) return;
    const zip = zipFrames(batchFrames);
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([zip], { type: "application/zip" }));
    a.download = `${baseName(fileNameRef.current ?? "video")}_frames.zip`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 8000);
    recordSiteEvent("export", { attempt_id: attemptRef.current, tool: "frame-batch", frames: batchFrames.length });
  };

  // One video element serves load, seek and the preview; the state rules in
  // globals.css keep it visible only while a frame is on screen.
  return (
    <div className="tool" id="tool" ref={toolRef} data-tool data-capability="extract-frame" data-operation="extract-frame" data-state={state}>
      <div className="preview-holder" aria-hidden={state !== "ready"}>
        <video ref={videoRef} preload="auto" playsInline style={{ maxHeight: 320 }} />
      </div>

      <div
        className={"zone" + (dragOver ? " drag-over" : "")}
        onClick={() => state === "idle" && fileRef.current?.click()}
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
        <svg width="54" height="34" viewBox="0 0 54 34" aria-hidden="true">
          <g fill="#F0A63C">
            <rect x="2" y="8" width="3" height="18" />
            <rect x="11" y="14" width="3" height="12" />
            <rect x="20" y="8" width="3" height="18" />
            <rect x="29" y="14" width="3" height="12" />
            <path d="M24 2l14 9-14 9z" opacity=".9" />
          </g>
        </svg>
        <h2>{t.toolZoneTitle}</h2>
        <p>{t.toolZoneHint}</p>
        {/* stopPropagation: the click must not bubble to the zone's onClick,
            which would fire a second .click() on the file input while the
            picker is opening (seen to disturb the picker on mobile). */}
        <button
          type="button"
          className="btn btn-primary"
          onClick={(e) => {
            e.stopPropagation();
            fileRef.current?.click();
          }}
        >
          {t.chooseFile}
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="video/*"
          data-file-input
          data-tool-input="video"
          aria-label={t.openVideoLabel}
          style={{ position: "absolute", width: 1, height: 1, opacity: 0, overflow: "hidden" }}
          onChange={(e) => {
            const f = e.target.files && e.target.files[0];
            if (f) loadFile(f);
          }}
        />
        <div className="quiet-row">
          <span className="quiet-link">
            <a href="#tool" data-shipsite-example onClick={(e) => { e.preventDefault(); loadSample(); }}>
              {t.trySample}
            </a>
          </span>
        </div>
      </div>

      <div className="state s-reading" role="status">
        <h2 className="stage-title">{t.readingTitle}</h2>
        <p style={{ color: "var(--quiet)", marginBottom: 12 }}>{t.readingHint}</p>
        <progress aria-label={t.readingProgress} />
      </div>

      <div className="state s-ready" role="status" data-tool-output>
        <div className="ruler" aria-hidden="true">
          {Array.from({ length: 25 }).map((_, i) => (
            <i key={i} className={i % 5 === 0 ? "maj" : "min"} />
          ))}
          <span className="ph" />
        </div>
        <p className="ruler-cap">{t.rulerCaption}</p>
        <label htmlFor="ts">{t.timestampLabel}</label>
        <input
          id="ts"
          type="text"
          value={tsValue}
          data-timestamp-input
          data-frame-ts
          data-tool-input="timestamp"
          aria-invalid={tsInvalid || undefined}
          aria-describedby={errLine ? "ts-err" : undefined}
          onChange={(e) => {
            const raw = e.target.value;
            setTsValue(raw);
            // The requested readout follows the typing at once; the actual
            // frame time lands when the seek lands.
            const sec = parseTimestamp(raw);
            if (sec !== null && state !== "idle") setRequested(formatTime(sec));
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") seekTo(tsValue);
          }}
          onBlur={() => state === "ready" && seekTo(tsValue)}
          style={{ width: "min(240px,100%)" }}
        />
        {errLine ? (
          <p className="err-line" id="ts-err" role="alert">
            {errLine}
          </p>
        ) : null}
        {state === "error" && !errLine ? (
          <p className="err-line" role="alert">
            {t.errorTitle} {t.errorHint}{" "}
            <a href="/ffmpeg-extract-frame/">{t.errorGuideLinkText}</a>
          </p>
        ) : null}
        <div className="times" data-frame-readout>
          <div className="readout">
            <b>{t.requestedTime}</b>
            <span>{requested}</span>
          </div>
          <div className="readout">
            <b>{t.actualFrameTime}</b>
            <span>{actual}</span>
          </div>
          <div className="readout">
            <b>{t.frameSize}</b>
            <span>{frameSize}</span>
          </div>
        </div>
        <div className="actions capability-actions">
          <button
            type="button"
            className={"btn btn-primary primary" + (hasVideo ? "" : " not-ready")}
            data-jtbd-action
            data-tool-primary
            aria-disabled={!hasVideo || undefined}
            data-notready={hasVideo ? undefined : "no-video"}
            aria-busy={batchBusy || undefined}
            onClick={() => {
              if (!hasVideo) {
                fileRef.current?.click();
                return;
              }
              if (batchMode === "single") seekTo(tsValue);
              else void runBatch();
            }}
          >
            {hasVideo ? (batchMode === "single" ? t.seekFrame : t.batchStart) : t.seekNotReady}
          </button>
          <button
            type="button"
            disabled={batchBusy || undefined}
            onClick={() => stepFrame(-1)}
            aria-label={t.prevFrameLabel}
          >
            {t.previousFrame}
          </button>
          <button
            type="button"
            disabled={batchBusy || undefined}
            onClick={() => stepFrame(1)}
            aria-label={t.nextFrameLabel}
          >
            {t.nextFrame}
          </button>
          <button
            type="button"
            className="btn btn-primary"
            data-download
            disabled={batchBusy || undefined}
            aria-busy={saving || undefined}
            onClick={() => void savePng()}
          >
            {saving ? t.savePngWorking : t.savePng}
          </button>
          <span className="quiet-link">
            <a
              href="#tool"
              aria-label={t.saveJpgLabel}
              onClick={(e) => {
                e.preventDefault();
                void saveJpg();
              }}
            >
              {t.saveJpg}
            </a>
          </span>
          <span className="quiet-link">
            <a
              href="#tool"
              onClick={(e) => {
                e.preventDefault();
                setStateAll("idle");
              }}
            >
              {t.changeVideo}
            </a>
          </span>
        </div>
      </div>

      <details
        className="tool-more"
        open={batchOpen}
        onToggle={(e) => setBatchOpen((e.target as HTMLDetailsElement).open)}
      >
        <summary>{t.batchTitle}</summary>
        <div className="batch-body">
          <label className="batch-field">
            <span>{t.batchModeLabel}</span>
            <select
              data-batch-mode
              value={batchMode}
              onChange={(e) => setBatchMode(e.target.value as BatchMode | "single")}
            >
              <option value="single">{t.batchModeSingle}</option>
              <option value="interval">{t.batchModeInterval}</option>
              <option value="count">{t.batchModeCount}</option>
              <option value="list">{t.batchModeList}</option>
            </select>
          </label>
          {batchMode === "interval" ? (
            <label className="batch-field">
              <span>{t.batchIntervalLabel}</span>
              <input
                type="number"
                data-batch-interval
                min={0.1}
                step={0.1}
                value={batchInterval}
                onChange={(e) => setBatchInterval(e.target.value)}
              />
            </label>
          ) : null}
          {batchMode === "count" ? (
            <label className="batch-field">
              <span>{t.batchCountLabel}</span>
              <input
                type="number"
                data-batch-count
                min={2}
                max={500}
                value={batchCount}
                onChange={(e) => setBatchCount(e.target.value)}
              />
            </label>
          ) : null}
          {batchMode === "list" ? (
            <label className="batch-field">
              <span>{t.batchListLabel}</span>
              <textarea
                data-batch-list
                rows={4}
                placeholder={"1.5\n12\n30.25"}
                value={batchList}
                onChange={(e) => setBatchList(e.target.value)}
              />
            </label>
          ) : null}
          {batchMode !== "single" ? (
            <div className="batch-actions">
              <button
                type="button"
                className="btn"
                data-download
                disabled={!batchFrames.length || batchBusy || undefined}
                onClick={downloadZip}
              >
                {t.batchZip}
              </button>
              <span className="batch-note">{t.batchJpgNote}</span>
            </div>
          ) : null}
          {batchMode !== "single" ? (
            <div className="batch-progress" role="status" aria-live="polite">
              {batchBusy ? <progress value={batchPct} max={100} aria-label={t.batchProgressLabel} /> : null}
              {batchNote ? <p data-batch-summary>{batchNote}</p> : null}
              {batchStage ? <p className="batch-stage">{batchStage}</p> : null}
            </div>
          ) : null}
        </div>
      </details>

      <p className="example-credit" data-shipsite-example-credit>
        {formatMessage(t.sampleCredit, {
          title: SAMPLE.title,
          creator: SAMPLE.creator,
          license: SAMPLE.license,
        })}{" "}
        <a href={SAMPLE.source} rel="license">
          Source
        </a>
      </p>
    </div>
  );
}
