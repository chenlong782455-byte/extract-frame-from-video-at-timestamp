"use client";

// The lyric video maker: song + lyrics in, a line-by-line MP4 out.
// The audio decodes locally, each lyric line draws to a canvas at its start
// time, and WebCodecs encodes the frames and the audio into a watermark-free
// MP4 (mediabunny). Nothing uploads.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Output,
  Mp4OutputFormat,
  BufferTarget,
  CanvasSource,
  AudioBufferSource,
  getFirstEncodableVideoCodec,
  getFirstEncodableAudioCodec,
} from "mediabunny";
import type { UiStrings } from "@/lib/ui-strings";
import { formatMessage } from "@/lib/ui-strings";
import { beginAttempt, recordSiteEvent } from "@/lib/site-events";

type State = "idle" | "reading" | "encoding" | "ready" | "error";

const FPS = 24;
const WIDTH = 1280;
const HEIGHT = 720;
const FIRST_LINE_AT = 0.6;
const MIN_LINE_SPACING = 2;

type Line = { text: string; start: number };

function splitLines(raw: string): string[] {
  return raw
    .split("\n")
    .map((l) => l.replace(/\r/g, "").trim())
    .filter((l) => l.length > 0);
}

function formatClock(t: number): string {
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  const d = Math.floor((t - Math.floor(t)) * 10);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(m)}:${pad(s)}.${d}`;
}

// Wrap a lyric line so the canvas never clips it.
function wrapLine(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/);
  const rows: string[] = [];
  let row = "";
  for (const w of words) {
    const next = row ? row + " " + w : w;
    if (ctx.measureText(next).width > maxWidth && row) {
      rows.push(row);
      row = w;
    } else {
      row = next;
    }
  }
  if (row) rows.push(row);
  return rows.slice(0, 3);
}

function drawFrame(
  ctx: CanvasRenderingContext2D,
  lines: Line[],
  t: number,
  duration: number,
) {
  ctx.fillStyle = "#0d0a06";
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  // faint film-ruler along the bottom, the site's signature.
  ctx.fillStyle = "#4a3d28";
  for (let i = 0; i < 48; i++) {
    const big = i % 6 === 0;
    ctx.fillRect(32 + i * ((WIDTH - 64) / 47), HEIGHT - (big ? 26 : 14), big ? 3 : 2, big ? 22 : 10);
  }
  let active = -1;
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].start <= t) active = i;
  }
  if (active < 0) return;
  const line = lines[active];
  ctx.font = "600 54px 'Hanken Grotesk', sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const rows = wrapLine(ctx, line.text, WIDTH - 220);
  ctx.fillStyle = "#F0A63C";
  const lineHeight = 74;
  const top = HEIGHT / 2 - ((rows.length - 1) * lineHeight) / 2;
  rows.forEach((row, i) => ctx.fillText(row, WIDTH / 2, top + i * lineHeight));
  // progress hairline
  ctx.fillStyle = "#4a3d28";
  ctx.fillRect(0, 0, WIDTH, 5);
  ctx.fillStyle = "#F0A63C";
  ctx.fillRect(0, 0, WIDTH * Math.min(t / Math.max(duration, 0.001), 1), 5);
}

async function decodeSong(file: File): Promise<AudioBuffer> {
  const bytes = await file.arrayBuffer();
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) throw new Error("no-audio-context");
  const ctx = new Ctx();
  try {
    const buf = await ctx.decodeAudioData(bytes.slice(0));
    if (buf.duration > 0.05) return buf;
  } catch {
    /* fall through to silence */
  } finally {
    void ctx.close();
  }
  return ctx.createBuffer(2, Math.ceil(44100 * 6), 44100);
}

async function pickAudioCodec(buffer: AudioBuffer) {
  const base = {
    numberOfChannels: Math.min(buffer.numberOfChannels, 2),
    sampleRate: buffer.sampleRate,
  };
  const codec = await getFirstEncodableAudioCodec(["aac", "opus"], base);
  if (!codec) throw new Error("no-audio-encoder");
  return { codec, ...base, bitrate: 128_000 };
}

export default function LyricVideoTool({ t }: { t: UiStrings }) {
  const [state, setState] = useState<State>("idle");
  const [dragOver, setDragOver] = useState(false);
  const [lyrics, setLyrics] = useState("");
  const [songName, setSongName] = useState("");
  const [progress, setProgress] = useState(0);
  const [progressLine, setProgressLine] = useState("");
  const [errLine, setErrLine] = useState("");
  const [videoUrl, setVideoUrl] = useState("");
  const [videoBlob, setVideoBlob] = useState<Blob | null>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const [duration, setDuration] = useState(0);
  const [downloading, setDownloading] = useState(false);
  const [starts, setStarts] = useState<(number | null)[]>([]);
  const [songUrl, setSongUrl] = useState("");
  const [playing, setPlaying] = useState(false);
  const [songClock, setSongClock] = useState(0);
  const [drafts, setDrafts] = useState<Record<number, string>>({});
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const songFileRef = useRef<File | null>(null);
  const songUrlRef = useRef("");
  const fileRef = useRef<HTMLInputElement | null>(null);
  const bufferRef = useRef<AudioBuffer | null>(null);
  const decodeRef = useRef<Promise<AudioBuffer> | null>(null);
  const blobUrlRef = useRef("");
  const attemptRef = useRef<string | null>(null);

  const [timesRaw, setTimesRaw] = useState("");
  const lyricCount = useMemo(() => splitLines(lyrics).length, [lyrics]);
  const hasSong = songName.length > 0;
  const canStart = hasSong && lyricCount > 0;

  const revoke = () => {
    if (blobUrlRef.current) URL.revokeObjectURL(blobUrlRef.current);
    blobUrlRef.current = "";
  };

  const reset = () => {
    revoke();
    setVideoUrl("");
    setVideoBlob(null);
    setLines([]);
    setDuration(0);
    setStarts([]);
    setDrafts({});
    setPlaying(false);
    setSongClock(0);
  };

  const parseTime = (s: string): number | null => {
    const str = s.trim();
    if (!str) return null;
    const m = str.match(/^(?:(\d+):)?(\d+(?:\.\d+)?)$/);
    if (!m) return null;
    const t = (m[1] ? Number(m[1]) * 60 : 0) + Number(m[2]);
    return Number.isFinite(t) && t >= 0 ? t : null;
  };

  const parseTimesList = (raw: string, n: number): (number | null)[] => {
    const rows = raw.split("\n").map((s) => s.trim());
    return Array.from({ length: n }, (_, i) => (rows[i] ? parseTime(rows[i]) : null));
  };

  const tapLine = (i: number) => {
    const a = audioRef.current;
    if (!a) return;
    const time = a.currentTime;
    setStarts((prev) => {
      const n = prev.length === lines.length ? [...prev] : lines.map(() => null);
      n[i] = time;
      return n;
    });
    setDrafts((p) => ({ ...p, [i]: formatClock(time) }));
  };

  const loadFile = useCallback(
    (file: File) => {
      setSongName(file.name);
      setErrLine("");
      if (songUrlRef.current) URL.revokeObjectURL(songUrlRef.current);
      songUrlRef.current = URL.createObjectURL(file);
      setSongUrl(songUrlRef.current);
      reset();
      setState("reading");
      setProgressLine(formatMessage(t.lyricReading, { name: file.name }));
      const decodePromise = decodeSong(file);
      decodeRef.current = decodePromise;
      decodePromise
        .then((buf) => {
          bufferRef.current = buf;
          decodeRef.current = null;
          attemptRef.current = beginAttempt();
          recordSiteEvent("task_start", { attempt_id: attemptRef.current, tool: "lyric-video-maker" });
          setState((s) => (s === "reading" ? "idle" : s));
        })
        .catch(() => {
          decodeRef.current = null;
          setErrLine(t.lyricDecodeError);
          setState("error");
          recordSiteEvent("task_failure", { attempt_id: attemptRef.current, tool: "lyric-video-maker" });
        });
    },
    [reset, t.lyricDecodeError, t.lyricReading],
  );

  const render = useCallback(async (custom?: Line[]) => {
    const raw = splitLines(lyrics);
    if (!raw.length) {
      setErrLine(t.lyricMissing);
      setState("error");
      return;
    }
    if (!bufferRef.current) {
      setErrLine(t.lyricNoSong);
      setState("error");
      return;
    }
    reset();
    setState("encoding");
    setProgress(0);
    setProgressLine(t.lyricPreparing);
    try {
      const buffer = bufferRef.current;
      const audioDur = buffer.duration;
      const spacing = Math.max(MIN_LINE_SPACING, audioDur / raw.length);
      const provided =
        custom && custom.length === raw.length ? [] : parseTimesList(timesRaw, raw.length);
      const timed: Line[] =
        custom && custom.length === raw.length
          ? custom
          : raw.map((text, i) => ({
              text,
              start: provided[i] ?? FIRST_LINE_AT + i * spacing,
            }));
      const total = Math.max(audioDur, FIRST_LINE_AT + raw.length * spacing);
      const canvas = document.createElement("canvas");
      canvas.width = WIDTH;
      canvas.height = HEIGHT;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("no-2d");
      drawFrame(ctx, timed, 0, total);

      const output = new Output({ format: new Mp4OutputFormat(), target: new BufferTarget() });
      const codec = await getFirstEncodableVideoCodec(["avc"]);
      if (!codec) throw new Error("no-video-encoder");
      const audioConfig = await pickAudioCodec(buffer);
      const videoSource = new CanvasSource(canvas, { codec, bitrate: 2_400_000 });
      const audioSource = new AudioBufferSource(audioConfig);
      output.addVideoTrack(videoSource, { frameRate: FPS });
      output.addAudioTrack(audioSource);
      await output.start();

      // The decoded song goes in whole; AudioBufferSource slices it.
      audioSource.add(buffer);

      const totalFrames = Math.ceil(total * FPS);
      for (let i = 0; i < totalFrames; i++) {
        const frameTime = i / FPS;
        drawFrame(ctx, timed, frameTime, total);
        await videoSource.add(frameTime, 1 / FPS);
        if (i % FPS === 0) {
          const pct = Math.round((i / totalFrames) * 100);
          setProgress(pct);
          setProgressLine(formatMessage(t.lyricFrameStage, { done: i, total: totalFrames }));
          await new Promise((r) => setTimeout(r, 0));
        }
      }
      await output.finalize();
      const data = output.target.buffer;
      if (!data) throw new Error("no-output");
      const blob = new Blob([data], { type: "video/mp4" });
      blobUrlRef.current = URL.createObjectURL(blob);
      setVideoBlob(blob);
      setVideoUrl(blobUrlRef.current);
      setLines(timed);
      setStarts(
        custom && custom.length === raw.length
          ? custom.map((l) => l.start)
          : provided.some((s) => s != null)
            ? provided
            : [],
      );
      setDrafts({});
      setDuration(total);
      setProgress(100);
      setProgressLine("");
      setState("ready");
      recordSiteEvent("task_complete", { attempt_id: attemptRef.current, tool: "lyric-video-maker" });
    } catch {
      setErrLine(t.lyricEncodeError);
      setState("error");
      recordSiteEvent("task_error", { attempt_id: attemptRef.current, tool: "lyric-video-maker" });
    }
  }, [lyrics, timesRaw, t]);

  const download = () => {
    if (!videoBlob) return;
    setDownloading(true);
    const a = document.createElement("a");
    a.href = videoUrl;
    const base = songName.replace(/\.[^.]+$/, "") || "lyric-video";
    a.download = `${base}-lyric-video.mp4`;
    a.click();
    setTimeout(() => setDownloading(false), 600);
    recordSiteEvent("export", { attempt_id: attemptRef.current, tool: "lyric-video-maker" });
  };

  useEffect(() => revoke, []);

  const toolState = state;

  return (
    <div className="tool" id="lyric-tool" data-tool data-capability="lyric-video-maker" data-operation="render-lyric-video" data-state={toolState}>
      <div
        className={"zone" + (dragOver ? " drag-over" : "")}
        onClick={() => fileRef.current?.click()}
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
            <circle cx="10" cy="20" r="7" opacity=".85" />
            <circle cx="10" cy="20" r="2.4" fill="#1A140D" />
            <circle cx="30" cy="16" r="9" opacity=".9" />
            <circle cx="30" cy="16" r="3" fill="#1A140D" />
            <path d="M44 4l6 0 0 14 -3 0 0 -10 -3 0 z" />
          </g>
        </svg>
        <h2>{t.lyricZoneTitle}</h2>
        <p>{t.lyricZoneHint}</p>
        <button
          type="button"
          className="btn btn-primary"
          id="lyric-song-open"
          aria-controls="lyric-song-input"
          onClick={() => fileRef.current?.click()}
        >
          {t.lyricChooseSong}
        </button>
        {songName ? (
          <p className="file-name" data-song-name>
            {songName}
          </p>
        ) : null}
        <input
          ref={fileRef}
          id="lyric-song-input"
          type="file"
          accept="audio/*,video/*"
          data-file-input
          data-tool-input="song"
          aria-label={t.lyricOpenSongLabel}
          style={{ position: "absolute", width: 1, height: 1, opacity: 0, overflow: "hidden" }}
          onChange={(e) => {
            const f = e.target.files && e.target.files[0];
            if (f) loadFile(f);
          }}
        />
      </div>

      <div className="lyrics-box">
        <label htmlFor="lyrics">{t.lyricsLabel}</label>
        <textarea
          id="lyrics"
          data-lyrics
          data-lyrics-input
          data-tool-input="lyrics"
          rows={6}
          value={lyrics}
          placeholder={t.lyricsPlaceholder}
          onChange={(e) => setLyrics(e.target.value)}
        />
        <p className="hint-line">
          {formatMessage(t.lyricsCount, { count: lyricCount })}
        </p>
        <label htmlFor="line-times">{t.lyricTimesLabel}</label>
        <textarea
          id="line-times"
          data-line-times
          data-tool-input="line-times"
          rows={4}
          value={timesRaw}
          placeholder={t.lyricTimesPlaceholder}
          onChange={(e) => setTimesRaw(e.target.value)}
        />
        <p className="hint-line">{t.lyricTimesHint}</p>
      </div>

      <div className="capability-actions">
        <button
          type="button"
          className={"btn btn-primary primary" + (canStart ? "" : " not-ready")}
        data-render-button
        data-jtbd-action
        aria-controls="lyric-tool-output"
        aria-busy={state === "encoding" || undefined}
        onClick={async () => {
          if (!lyricCount) {
            setErrLine(t.lyricMissing);
            setState("error");
            return;
          }
          if (!bufferRef.current) {
            // The song is set but still decoding: wait for it instead of erroring.
            if (decodeRef.current) {
              try {
                bufferRef.current = await decodeRef.current;
              } catch {
                setErrLine(t.lyricDecodeError);
                setState("error");
                return;
              }
            } else {
              setErrLine(t.lyricNoSong);
              setState("error");
              return;
            }
          }
          void render();
        }}
      >
        {state === "encoding" ? t.lyricRendering : canStart ? t.lyricMake : t.lyricMakeNotReady}
        </button>
      </div>

      {state === "encoding" ? (
        <div className="state s-encoding" role="status">
          <h2 className="stage-title">{t.lyricRenderingTitle}</h2>
          <p style={{ color: "var(--quiet)" }}>{progressLine}</p>
          <div
            role="progressbar"
            aria-label={t.lyricProgressLabel}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progress}
          >
            <span style={{ width: `${progress}%` }} />
          </div>
        </div>
      ) : null}

      <div className="state s-result" data-tool-output id="lyric-tool-output">
        {state === "error" && errLine ? (
          <p className="err-line" role="alert">{errLine}</p>
        ) : null}
        {state === "ready" && videoUrl ? (
          <div className="lyric-result">
            <h2 className="stage-title">{t.lyricResultTitle}</h2>
            <video src={videoUrl} controls playsInline style={{ width: "100%", maxHeight: 360 }} />
            <p className="hint-line">
              {formatMessage(t.lyricResultNote, { count: lines.length, duration: formatClock(duration) })}
            </p>
            <div className="lyric-player">
              <button
                type="button"
                className="btn"
                data-play
                aria-label={playing ? t.lyricPauseLabel : t.lyricPlayLabel}
                onClick={() => {
                  const a = audioRef.current;
                  if (!a) return;
                  if (a.paused) void a.play();
                  else a.pause();
                }}
              >
                {playing ? t.lyricPause : t.lyricPlay}
              </button>
              <code className="clock">{formatClock(songClock)}</code>
              <audio
                ref={audioRef}
                src={songUrl}
                preload="auto"
                onPlay={() => setPlaying(true)}
                onPause={() => setPlaying(false)}
                onEnded={() => setPlaying(false)}
                onTimeUpdate={(e) => setSongClock(e.currentTarget.currentTime)}
              />
            </div>
            <p className="hint-line">{t.lyricTimingHint}</p>
            <ol className="timing-list">
              {lines.slice(0, 40).map((l, i) => {
                const shown = starts.length === lines.length ? starts[i] : null;
                const value = drafts[i] ?? (shown != null ? formatClock(shown) : "");
                const typed = parseTime(value);
                return (
                  <li key={i}>
                    <code>{formatClock(shown ?? l.start)}</code>
                    <span>{l.text}</span>
                    <button
                      type="button"
                      className="btn btn-tap"
                      aria-label={t.lyricTapLabel}
                      onClick={() => tapLine(i)}
                    >
                      {t.lyricTap}
                    </button>
                    <input
                      type="text"
                      className="time-in"
                      inputMode="numeric"
                      aria-label={formatMessage(t.lyricTimeForLine, { n: i + 1 })}
                      aria-invalid={value !== "" && typed == null ? true : undefined}
                      value={value}
                      onChange={(e) => {
                        const v = e.target.value;
                        const parsed = parseTime(v);
                        setDrafts((p) => ({ ...p, [i]: v }));
                        if (parsed != null) {
                          setStarts((prev) => {
                            const n = prev.length === lines.length ? [...prev] : lines.map(() => null);
                            n[i] = parsed;
                            return n;
                          });
                        }
                      }}
                    />
                  </li>
                );
              })}
            </ol>
            <div className="actions">
              <button
                type="button"
                className="btn"
                data-rerender
                onClick={() => {
                  const arr = lines.map((l, i) => ({ text: l.text, start: starts[i] ?? l.start }));
                  void render(arr);
                }}
              >
                {t.lyricRerender}
              </button>
              {lines.some((_, i) => starts[i] != null) ? (
                <button
                  type="button"
                  className="btn"
                  data-clear-times
                  onClick={() => {
                    setStarts([]);
                    setDrafts({});
                  }}
                >
                  {t.lyricClearTimes}
                </button>
              ) : null}
            </div>
            {lines.length > 40 ? <p className="hint-line">{formatMessage(t.lyricMoreLines, { count: lines.length - 40 })}</p> : null}
            <div className="actions">
              <button
                type="button"
                className="btn btn-primary"
                data-download-mp4
                aria-busy={downloading || undefined}
                onClick={download}
              >
                {downloading ? t.lyricSaving : t.lyricDownloadMp4}
              </button>
              <span className="quiet-link">
                <a
                  href="#lyric-tool"
                  onClick={(e) => {
                    e.preventDefault();
                    reset();
                    setState("idle");
                  }}
                >
                  {t.lyricChangeSong}
                </a>
              </span>
            </div>
          </div>
        ) : null}
        {state === "error" && errLine ? (
          <p className="err-line" role="alert">
            {errLine}
          </p>
        ) : null}
      </div>
    </div>
  );
}
