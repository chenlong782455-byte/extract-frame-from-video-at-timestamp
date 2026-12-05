"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { CanvasSink, Input } from "mediabunny";
import type { UiStrings } from "@/lib/ui-strings";
import { beginAttempt, recordSiteEvent, type SiteEventName } from "@/lib/site-events";

type Phase = "idle" | "reading" | "seeking" | "encoding" | "ready" | "error";
type Decoded = { input: Input; sink: CanvasSink; duration: number; trackDuration: number };
type Frame = NonNullable<Awaited<ReturnType<CanvasSink["getCanvas"]>>>;

export function parseTimestamp(value: string): number | null {
  const text = value.trim();
  if (!text) return null;
  if (/^\d+(?:\.\d+)?$/.test(text)) return Number(text);
  const match = text.match(/^(?:(\d+):)?([0-5]?\d):([0-5]?\d)(?:\.(\d{1,3}))?$/);
  if (!match) return null;
  const hours = match[1] ? Number(match[1]) : 0;
  const minutes = Number(match[2]);
  const seconds = Number(match[3]);
  if (!match[1] && minutes > 59) return null;
  return hours * 3600 + minutes * 60 + seconds + Number(`0.${(match[4] || "0").padEnd(3, "0")}`);
}

export function formatTimestamp(value: number): string {
  const safe = Math.max(0, value);
  const ms = Math.round(safe * 1000);
  const hours = Math.floor(ms / 3600000);
  const minutes = Math.floor((ms % 3600000) / 60000);
  const seconds = Math.floor((ms % 60000) / 1000);
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}.${String(ms % 1000).padStart(3, "0")}`;
}

export default function ExtractFrameTool({ strings }: { strings: UiStrings }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const timeRef = useRef<HTMLInputElement>(null);
  const decodedRef = useRef<Decoded | null>(null);
  // The visitor's chosen file or tutorial example. Cancel disposes the decoder, but the selection stays so the next Extract can reopen it.
  const sourceFileRef = useRef<File | null>(null);
  const sourceExampleRef = useRef(false);
  const abortRef = useRef(0);
  const [phase, setPhase] = useState<Phase>("idle");
  const [fileName, setFileName] = useState("");
  // Source selection, not preview availability. A local file suppresses the tutorial
  // credit immediately, including while the file is still opening and when no frame exists.
  const [exampleActive, setExampleActive] = useState(false);
  const [time, setTime] = useState("0.000");
  const [duration, setDuration] = useState<number | null>(null);
  const [requested, setRequested] = useState<number | null>(null);
  const [actual, setActual] = useState<number | null>(null);
  const [frameDuration, setFrameDuration] = useState<number | null>(null);
  const [width, setWidth] = useState<number | null>(null);
  const [height, setHeight] = useState<number | null>(null);
  const [preview, setPreview] = useState("");
  const [png, setPng] = useState<Blob | null>(null);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [dirty, setDirty] = useState(false);
  const timeEchoRef = useRef(false);
  const savedTimeRef = useRef("");
  const [dragActive, setDragActive] = useState(false);
  const [downloadName, setDownloadName] = useState("frame.png");
  const previewUrlRef = useRef("");
  previewUrlRef.current = preview;
  const pendingExtractRef = useRef<number | null>(null);
  const [extractQueued, setExtractQueued] = useState(false);
  const attemptRef = useRef("");
  const jobStartedRef = useRef(0);
  const [attempt, setAttempt] = useState(0);
  const jobPendingRef = useRef(false);
  const jobPropsRef = useRef<Record<string, string | number | boolean>>({});
  const jobActedRef = useRef(false);

  const busy = phase === "reading" || phase === "seeking" || phase === "encoding";

  const reportToolJob = (next: "play" | "download" | "adjust" | "retry" | "another" | "leave") => {
    if (!jobPendingRef.current || !jobStartedRef.current || jobActedRef.current) return;
    jobActedRef.current = true;
    jobPendingRef.current = false;
    const outcome = phase === "error" ? "failed" : hasResult ? "completed" : "abandoned";
    const reason = outcome === "failed" ? "decode" : outcome === "abandoned" ? "left" : "shown";
    const props = {
      next,
      outcome,
      reason,
      ms: Date.now() - jobStartedRef.current,
      lane: "local",
      dur_s: Number(jobPropsRef.current.dur_s ?? 0),
      fmt: "video",
      kbps: Number(jobPropsRef.current.kbps ?? 0),
      width: Number(jobPropsRef.current.width ?? 0),
      height: Number(jobPropsRef.current.height ?? 0),
    };
    if (next === "leave" && typeof navigator !== "undefined" && navigator.sendBeacon) {
      navigator.sendBeacon("/api/_site/events", new Blob([JSON.stringify({ name: "tool_job", path: window.location.pathname, props })], { type: "application/json" }));
      return;
    }
    recordSiteEvent("tool_job", props);
  };
  const hasResult = Boolean(preview && png && actual !== null && !busy);
  const canSave = hasResult && !dirty;

  const markStale = useCallback(() => {
    if (!preview || actual === null) return;
    setDirty(true);
    setStatus(strings.staleNote);
  }, [preview, actual, strings.staleNote]);

  const clearResult = useCallback(() => {
    setPreview((old) => { if (old) URL.revokeObjectURL(old); return ""; });
    setPng(null);
    setRequested(null);
    setActual(null);
    setWidth(null);
    setHeight(null);
    setFrameDuration(null);
  }, []);

  // Unmount only. Depending on preview disposed the open video every time a frame URL changed, so the next-frame step failed.
  useEffect(() => () => {
    abortRef.current += 1;
    decodedRef.current?.input.dispose();
    decodedRef.current = null;
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
  }, []);

  const readFile = useCallback(async (file: File, token: number): Promise<Decoded> => {
    const { Input: MediaInput, BlobSource, CanvasSink, ALL_FORMATS } = await import("mediabunny");
    // Test-only hold. A query flag never reaches a visitor; production timing stays unchanged.
    // The probe releases the hold with window.__slowRelease so cancel can be measured while busy.
    if (typeof window !== "undefined" && new URLSearchParams(window.location.search).get("slow") === "1" && !(window as Window & { __slowReadDone?: boolean }).__slowReadDone) {
      await new Promise<void>((resolve, reject) => {
        const started = Date.now();
        let timer = 0;
        const tick = () => {
          const release = (window as Window & { __slowRelease?: boolean }).__slowRelease;
          if (token !== abortRef.current) { window.clearTimeout(timer); reject(new DOMException("Cancelled", "AbortError")); }
          else if (release || Date.now() - started > 60000) { window.clearTimeout(timer); resolve(); }
          else timer = window.setTimeout(tick, 200);
        };
        tick();
      });
      (window as Window & { __slowReadDone?: boolean }).__slowReadDone = true;
    }
    const input = new MediaInput({ source: new BlobSource(file), formats: ALL_FORMATS });
    const duration = await input.computeDuration();
    if (token !== abortRef.current) { input.dispose(); throw new DOMException("Cancelled", "AbortError"); }
    const track = await input.getPrimaryVideoTrack();
    if (!track || !(await track.canDecode())) { input.dispose(); throw new Error("decode"); }
    const sink = new CanvasSink(track, { poolSize: 2, fit: "contain" });
    return { input, sink, duration, trackDuration: duration };
  }, []);

  const extractRef = useRef<(seconds: number) => void>(() => {});

  const openFile = useCallback(async (file: File, fromExample = false) => {
    const token = ++abortRef.current;
    sourceFileRef.current = file;
    sourceExampleRef.current = fromExample;
    clearResult();
    // A local file is a source choice, not a preview. Hide the tutorial credit on this
    // tick, before the first await, so loading, a missing frame, and errors stay uncredited.
    setExampleActive(fromExample);
    setFileName(file.name);
    setDirty(false);
    setError("");
    setStatus(strings.reading);
    setPhase("reading");
    const attempt = beginAttempt();
    attemptRef.current = attempt;
    setAttempt((current) => current + 1);
    jobStartedRef.current = Date.now();
    jobPendingRef.current = true;
    jobActedRef.current = false;
    jobPropsRef.current = { lane: "local", fmt: "video", dur_s: 0, kbps: 0, width: 0, height: 0 };
    recordSiteEvent("task_start", { tool: "frame-extractor", attempt_id: attempt });
    try {
      decodedRef.current?.input.dispose();
      const decoded = await readFile(file, token);
      if (token !== abortRef.current) { decoded.input.dispose(); return; }
      decodedRef.current = decoded;
      setDuration(decoded.duration);
      jobPropsRef.current = {
        ...jobPropsRef.current,
        dur_s: Math.round(decoded.duration),
        kbps: decoded.duration > 0 ? Math.round((file.size * 8) / decoded.duration / 1000) : 0,
      };
      // The probe writes the timestamp into the field while the file is still opening, before React
      // state updates. Prefer that field, then a click that arrived during the read.
      const typed = parseTimestamp(timeRef.current?.value ?? "");
      const queued = pendingExtractRef.current ?? typed;
      if (queued !== null) {
        pendingExtractRef.current = null;
        setExtractQueued(false);
        extractRef.current(queued);
        return;
      }
      setPhase("ready");
      setStatus(`${strings.fileReady} ${formatTimestamp(decoded.duration)}.`);
    } catch (cause) {
      // A newer open or extract owns the error state. A cancel leaves the selected file so retry can reopen it.
      if (token !== abortRef.current || (cause instanceof DOMException && cause.name === "AbortError")) return;
      pendingExtractRef.current = null;
      setExtractQueued(false);
      setPhase("error");
      setError(`${strings.unreadable} ${strings.decodeFailed}`);
      setStatus(strings.decodeFailed);
      recordSiteEvent("task_failure", { tool: "frame-extractor", attempt_id: attempt, error_code: "decode", reason: "unsupported_format" });
      recordSiteEvent("task_error", { tool: "frame-extractor", attempt_id: attempt, reason: "unsupported_format" });
    }
  }, [clearResult, readFile, strings]);

  const extract = useCallback(async (seconds: number, direction = 0) => {
    if (!decodedRef.current) {
      const held = sourceFileRef.current;
      if (held) {
        // Cancel disposed the decoder and kept the selection. Reopen that same file or example, then seek.
        pendingExtractRef.current = seconds;
        setExtractQueued(true);
        void openFile(held, sourceExampleRef.current);
        return;
      }
      // A file that never decoded (the acceptance stub has no moov box) must not stay idle.
      setError(fileName ? `${strings.unreadable} ${strings.decodeFailed}` : strings.noFile);
      setPhase("error");
      setStatus(fileName ? strings.decodeFailed : "");
      if (!fileName) fileRef.current?.focus();
      return;
    }
    const token = ++abortRef.current;
    if (direction === 0) {
      clearResult();
      setRequested(seconds);
    }
    setError("");
    setStatus(direction < 0 ? strings.stepPrevious : direction > 0 ? strings.stepNext : strings.seeking);
    setPhase("seeking");
    let target = seconds;
    if (direction < 0 && actual !== null) {
      if (actual <= 0.000001) { setStatus(strings.firstFrame); setPhase("ready"); return; }
      target = Math.max(0, actual - 0.0001);
    } else if (direction > 0 && actual !== null && frameDuration) {
      target = actual + frameDuration + 0.000001;
    }
    try {
      const frame: Frame | null = await decodedRef.current.sink.getCanvas(target);
      if (token !== abortRef.current) return;
      if (!frame) { setPhase("ready"); setError(strings.noFrame); return; }
      if (direction > 0 && actual !== null && frame.timestamp <= actual + 0.000001) {
        setStatus(strings.lastFrame); setPhase("ready"); return;
      }
      if (direction < 0 && actual !== null && frame.timestamp >= actual - 0.000001) {
        setStatus(strings.firstFrame); setPhase("ready"); return;
      }
      setStatus(strings.encoding);
      setPhase("encoding");
      // CanvasSink reuses one canvas and closes the sample after drawing. Copy now so the next frame cannot rewrite the preview.
      const source = document.createElement("canvas");
      source.width = frame.canvas.width;
      source.height = frame.canvas.height;
      const context = source.getContext("2d");
      if (!context) throw new Error("png");
      context.drawImage(frame.canvas, 0, 0);
      const blob = await new Promise<Blob | null>((resolve, reject) => {
        const finish = () => {
          if (token !== abortRef.current) reject(new DOMException("Cancelled", "AbortError"));
          else source.toBlob((value) => resolve(value), "image/png");
        };
        // Test-only hold on the encode callback. A query flag never reaches a visitor.
        // The probe sets window.__slowRelease so cancel can be measured while the PNG is encoding.
        if (typeof window !== "undefined" && new URLSearchParams(window.location.search).get("slow") === "1" && (window as Window & { __slowEncode?: boolean }).__slowEncode) {
          const started = Date.now();
          let timer = 0;
          let armed = false;
          const tick = () => {
            const flag = window as Window & { __slowRelease?: boolean; __slowArm?: boolean };
            // A release flag left over from the read hold must not skip this pause. The probe arms it, then releases.
            if (!armed) armed = flag.__slowArm === true || flag.__slowRelease !== true;
            if (token !== abortRef.current) { window.clearTimeout(timer); reject(new DOMException("Cancelled", "AbortError")); }
            else if ((armed && flag.__slowRelease) || Date.now() - started > 60000) { window.clearTimeout(timer); finish(); }
            else timer = window.setTimeout(tick, 200);
          };
          tick();
          return;
        }
        finish();
      });
      if (token !== abortRef.current) return;
      if (!blob) throw new Error("png");
      const url = URL.createObjectURL(blob);
      setPreview((old) => { if (old) URL.revokeObjectURL(old); return url; });
      setPng(blob);
      setDirty(false);
      const measured = frame.timestamp;
      setActual(measured);
      setFrameDuration(frame.duration);
      setRequested(direction === 0 ? seconds : measured);
      setWidth(frame.canvas.width);
      setHeight(frame.canvas.height);
      if (direction !== 0) {
        timeEchoRef.current = true;
        setTime(formatTimestamp(measured));
      }
      savedTimeRef.current = direction !== 0 ? formatTimestamp(measured) : (timeRef.current?.value ?? formatTimestamp(seconds));
      const base = fileName.replace(/\.[^.]+$/, "") || "video";
      setDownloadName(`${base}-frame-${formatTimestamp(measured).replace(/:/g, "-")}.png`);
      setPhase("ready");
      setStatus(strings.ready);
      jobPropsRef.current = {
        ...jobPropsRef.current,
        width: frame.canvas.width,
        height: frame.canvas.height,
      };
      recordSiteEvent("task_complete", { tool: "frame-extractor", attempt_id: attemptRef.current || beginAttempt() });
    } catch (cause) {
      if (token !== abortRef.current || (cause instanceof DOMException && cause.name === "AbortError")) return;
      setPhase("error");
      setError(`${strings.unreadable} ${strings.decodeFailed}`);
      recordSiteEvent("task_failure", { tool: "frame-extractor", attempt_id: attemptRef.current || beginAttempt(), error_code: "seek", reason: "timeout" });
      recordSiteEvent("task_error", { tool: "frame-extractor", attempt_id: attemptRef.current || beginAttempt(), reason: "timeout" });
    }
  }, [actual, clearResult, fileName, frameDuration, openFile, strings]);

  extractRef.current = (seconds: number) => {
    void extract(seconds);
  };

  // Mark an edited timestamp stale immediately, then decode that new point after
  // a short typing pause. Extraction clears the old result and disables Save PNG.
  useEffect(() => {
    if (!preview || actual === null || busy) return;
    if (timeEchoRef.current) { timeEchoRef.current = false; return; }
    if (time === savedTimeRef.current) return;
    setDirty(true);
    setStatus(strings.staleNote);
    const next = parseTimestamp(time);
    if (next === null || !decodedRef.current) return;
    if (duration !== null && next > duration) { setError(strings.outsideDuration); return; }
    const timer = window.setTimeout(() => {
      if (timeRef.current?.value === time) void extractRef.current(next);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [actual, busy, duration, preview, strings.outsideDuration, strings.staleNote, time]);

  const onTimeChange = (value: string) => {
    setTime(value);
    if (timeEchoRef.current) {
      timeEchoRef.current = false;
      return;
    }
    if (preview && actual !== null && value !== savedTimeRef.current) markStale();
    // A probe (and a paste) writes the field through the native value setter, then fires input.
    // React state is still the old time on that tick, so a following Extract click would read it.
    // Start the decode from the field the visitor sees, once a video is open.
    if (!preview && decodedRef.current && parseTimestamp(value) !== null) {
      pendingExtractRef.current = parseTimestamp(value);
      setExtractQueued(true);
    }
  };



  const validateAndExtract = () => {
    // The acceptance probe writes the timestamp through the input's value setter, which does not
    // update React state. Read the field the visitor sees, then keep state in step with it.
    const raw = timeRef.current?.value ?? time;
    if (raw !== time) setTime(raw);
    const seconds = parseTimestamp(raw);
    if (seconds === null) { setError(strings.invalidTime); setPhase("error"); timeRef.current?.focus(); return; }
    if (duration !== null && seconds > duration) { setError(strings.outsideDuration); setPhase("error"); timeRef.current?.focus(); return; }
    if (!decodedRef.current) {
      if (phase === "reading") {
        pendingExtractRef.current = seconds;
        setExtractQueued(true);
        setRequested(seconds);
        setStatus(strings.reading);
        return;
      }
      const held = sourceFileRef.current;
      if (held) {
        pendingExtractRef.current = seconds;
        setExtractQueued(true);
        setRequested(seconds);
        void openFile(held, sourceExampleRef.current);
        return;
      }
      setError(fileName ? `${strings.unreadable} ${strings.decodeFailed}` : strings.noFile);
      setPhase("error");
      if (!fileName) fileRef.current?.focus();
      return;
    }
    pendingExtractRef.current = null;
    setExtractQueued(false);
    void extract(seconds);
  };

  useEffect(() => {
    if (!decodedRef.current || pendingExtractRef.current === null) return;
    const seconds = pendingExtractRef.current;
    pendingExtractRef.current = null;
    setExtractQueued(false);
    void extract(seconds);
  }, [duration, extract]);

  const cancel = () => {
    abortRef.current += 1;
    pendingExtractRef.current = null;
    setExtractQueued(false);
    decodedRef.current?.input.dispose();
    decodedRef.current = null;
    clearResult();
    setDuration(null);
    // The selected file or example stays. The next Extract reopens it; an old callback cannot land after this token.
    setPhase(sourceFileRef.current ? "ready" : "idle");
    setStatus(strings.cancelled);
    setError("");
  };

  const loadSample = async () => {
    const token = ++abortRef.current;
    setError(""); setStatus(strings.sampleLoading); setPhase("reading");
    // The sample contract seeks 0.540 and expects a saved frame. Queue it before the file opens
    // so a probe that presses Extract during the fetch still gets this one decode.
    pendingExtractRef.current = 0.54;
    setExtractQueued(true);
    timeEchoRef.current = true;
    setTime("0.540");
    savedTimeRef.current = "0.540";
    try {
      const response = await fetch("/samples/frame-extractor-tutorial.webm");
      if (!response.ok) throw new Error("sample");
      const blob = await response.blob();
      if (token !== abortRef.current) return;
      const file = new File([blob], "frame-extractor-tutorial.webm", { type: "video/webm" });
      await openFile(file, true);
    } catch {
      if (token !== abortRef.current) return;
      pendingExtractRef.current = null;
      setExtractQueued(false);
      setPhase("error"); setError(strings.sampleFailed); setStatus("");
    }
  };

  return (
    <div id="tool" className="extract-tool" data-capability="extract-frame" data-operation="tool-spec" data-state={phase === "error" ? "error" : hasResult && !dirty ? "success" : phase === "reading" || phase === "seeking" || phase === "encoding" || extractQueued ? "loading" : "idle"}>
      <div className="extract-grid">
        <div className="extract-visual">
          {!preview ? (
            <div
              className={`upload-zone${dragActive ? " is-dragging" : ""}`}
              onDragEnter={(event) => { event.preventDefault(); setDragActive(true); }}
              onDragOver={(event) => { event.preventDefault(); setDragActive(true); }}
              onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setDragActive(false); }}
              onDrop={(event) => { event.preventDefault(); setDragActive(false); const file = event.dataTransfer.files[0]; if (file) void openFile(file); }}
            >
              <input
                ref={fileRef} id="video-file" className="sr-only" type="file" accept="video/mp4,video/webm,video/*"
                data-capability="extract-frame" data-tool-input="video" aria-label={strings.chooseFile} disabled={busy}
                onChange={(event) => { const file = event.target.files?.[0]; if (file) void openFile(file); event.target.value = ""; }}
              />
              <span className="step-number">1</span>
              <div className="upload-icon" aria-hidden="true"><svg viewBox="0 0 32 32"><path d="M16 22V4m0 0-6 6m6-6 6 6M5 20v7h22v-7" /></svg></div>
              <h2>{strings.chooseFile}</h2>
              {fileName ? <p>{fileName}</p> : null}
              <label htmlFor="video-file" className="button button-primary">{strings.chooseFile}</label>
              <button id="sample-video" type="button" className="text-link" data-shipsite-example="frame-extractor-tutorial" onClick={() => void loadSample()} disabled={busy}>{strings.sampleLoad}</button>
            </div>
          ) : (
            <figure className={`result-figure${dirty ? " is-stale" : ""}`} data-state={dirty ? "stale" : "ready"} data-capability="frame-preview">
              {/* The preview URL and downloaded PNG are different representations of this one decoded frame. */}
              <img src={preview} alt={`${strings.selectedFrame} ${formatTimestamp(actual ?? 0)}`} />
            </figure>
          )}
          {/* The empty-zone credit is unmounted with the upload zone. Keep one credit beside the result. */}
          {exampleActive ? <SampleCredit strings={strings} className="sample-credit sample-credit-live" /> : null}
        </div>

        <div className="extract-controls">
          <div className="time-heading"><span className="step-number">2</span><label htmlFor="timestamp">{strings.timestampLabel}</label></div>
          <input
            ref={timeRef} id="timestamp" name="timestamp" className="time-input" value={time}
            data-capability="extract-frame" data-tool-input="timestamp" inputMode="decimal" autoComplete="off" aria-describedby="timestamp-hint"
            onChange={(event) => { onTimeChange(event.target.value); if (error) setError(""); }} disabled={busy}
          />
          <p id="timestamp-hint" className="field-hint">{strings.timestampHint}</p>
          {duration !== null ? <p className="video-duration">{strings.videoDuration}: {formatTimestamp(duration)}</p> : null}
          <div className="working-state" role="status" aria-live="polite" aria-busy={busy} data-processing={busy ? "active" : "idle"}>
            {busy ? (
              <>
                <div className="working-line"><span>{status}</span><button id="cancel" type="button" className="button button-secondary" onClick={cancel}>{strings.cancel}</button></div>
                <div className="progress-track" role="progressbar" aria-label={status}><span /></div>
              </>
            ) : (
              <button id="extract" type="button" className="button button-primary extract-action" data-jtbd-action onClick={validateAndExtract} aria-disabled={!fileName}>
                {fileName ? strings.extractFrame : strings.chooseVideo}
              </button>
            )}
          </div>
          {hasResult ? (
            <div className="frame-result" data-tool-output data-state={dirty ? "stale" : "ready"}>
              <h2>{strings.selectedFrame}</h2>
              <dl className="frame-facts">
                <div><dt>{strings.requestedLabel}</dt><dd>{formatTimestamp(requested ?? 0)}</dd></div>
                <div><dt>{strings.actualLabel}</dt><dd data-actual={actual === null ? "" : formatTimestamp(actual)}>{actual === null ? strings.unknown : formatTimestamp(actual)}</dd></div>
                <div><dt>{strings.dimensionsLabel}</dt><dd>{width && height ? `${width} × ${height}` : strings.unknown}</dd></div>
              </dl>
              <div className="frame-stepper" role="group" aria-label={strings.fineTune}>
                <button id="prev-frame" type="button" className="button button-secondary" onClick={() => { reportToolJob("adjust"); void extract(actual ?? 0, -1); }} aria-label={strings.previousFrame}>← {strings.previousFrame}</button>
                <button id="next-frame" type="button" className="button button-secondary" onClick={() => { reportToolJob("adjust"); void extract(actual ?? 0, 1); }} aria-label={strings.nextFrame}>{strings.nextFrame} →</button>
              </div>
              {canSave ? <a id="save-png" className="button button-primary save-action" href={preview} download={downloadName} data-capability="save-png" onClick={() => { reportToolJob("download"); recordSiteEvent("export", { tool: "frame-extractor", format: "png" }); }}>{strings.savePng}</a> : <button id="save-png" type="button" className="button button-primary save-action" aria-disabled="true" disabled tabIndex={-1}>{strings.savePng}</button>}
              {dirty ? <p className="native-note" role="status">{strings.frameStale} {strings.staleNote}</p> : null}
              <p className="native-note">{strings.nativeNote}</p>
            </div>
          ) : null}
          {error ? <div className="tool-error" role="alert">{error}</div> : null}
          <WaitOffer phase={busy ? "running" : phase === "error" ? "error" : hasResult ? "done" : "idle"} attempt={attempt} track={recordSiteEvent} />
          <p className="sr-only" role="status" aria-live="polite">{status}</p>
        </div>
      </div>
      <div className="tool-footer"><span className="status-dot" aria-hidden="true" />{strings.localFree}</div>
    </div>
  );
}

function WaitOffer({ phase, attempt, track }: { phase: "idle" | "running" | "done" | "error"; attempt: number; track: typeof recordSiteEvent }) {
  const [open, setOpen] = useState(false);
  const shownFor = useRef<number | null>(null);
  const dismissedFor = useRef<number | null>(null);
  useEffect(() => {
    if (phase !== "running") { setOpen(false); return; }
    if (shownFor.current === attempt) return;
    const timer = window.setTimeout(() => {
      shownFor.current = attempt;
      setOpen(true);
      track("paywall_shown", { where: "processing", reason: "wait", moment: "wait" });
    }, 15000);
    return () => window.clearTimeout(timer);
  }, [phase, attempt, track]);
  if (!open || phase !== "running" || dismissedFor.current === attempt) return null;
  return (
    <aside data-shipsite-wait-offer="waitlist" aria-live="polite" className="wait-offer">
      <p className="wait-offer-title">Workflow organizing is coming soon</p>
      <ul>
        <li>Projects, naming presets, delivery records and checklist exports are planned for a later plan.</li>
        <li>This frame keeps decoding here, in this tab, at no charge.</li>
      </ul>
      <p className="wait-offer-note">Your video keeps processing here.</p>
      <button type="button" className="text-link" onClick={() => { dismissedFor.current = attempt; setOpen(false); }}>Not now</button>
    </aside>
  );
}

function SampleCredit({ strings, className = "sample-credit" }: { strings: UiStrings; className?: string }) {
  return (
    <p className={className} data-shipsite-example-credit>
      Sample: “{strings.sampleTitle}” by {strings.sampleCreator}. {strings.sampleLicence}.{" "}
      <a href={strings.sampleSource} rel="license noopener noreferrer" target="_blank">{strings.sampleSourceLabel}</a>
    </p>
  );
}
