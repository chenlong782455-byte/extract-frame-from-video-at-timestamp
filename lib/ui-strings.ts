// The words the site's own code writes, in every language the site serves.
//
// Page copy lives in content/*.json. Everything else a visitor reads comes
// from here: a tool's labels, buttons, placeholders, progress and result
// states, error messages and their fixes, aria-labels, the header's and the
// footer's own words. A component never writes a sentence inline.
//
// How a page uses it: the page (a server component) knows its language
// (the resolved locale's code, or siteConfig.language) and passes
// `uiStringsFor(language)` to its "use client" tool as a prop; the tool
// renders `t.someKey`. This module imports nothing, so a client component
// that does import it ships only these strings, never lib/site-config.json.

/** Every string the site's own code uses, in the primary language. */
const primary = {
  toolZoneTitle: "Drop a video here — it never leaves your device",
  toolZoneHint: "MP4, MOV or WebM your browser can play",
  chooseFile: "Choose video file",
  trySample: "Try a sample video",
  changeVideo: "Change video",
  chooseAnother: "Choose another video",
  openVideoLabel: "Open a video",
  pickHint: "No file chosen yet — click the upload area (or drop a video on it) and pick an MP4, MOV or WebM.",
  readingTitle: "Reading your video…",
  readingHint: "Reading duration and resolution from the file, on this device.",
  readingProgress: "Reading video",
  timestampLabel: "Timestamp (h:mm:ss.mmm or seconds)",
  timestampHint: "Accepts seconds or HH:MM:SS.milliseconds",
  requestedTime: "Requested time",
  actualFrameTime: "Actual frame time",
  frameSize: "Frame size",
  frameSizeUnknown: "not reported",
  previousFrame: "◀ 1 frame",
  nextFrame: "1 frame ▶",
  seekFrame: "Extract frame",
  scrubLabel: "Scrub through the video",
  resultPlaceholder: "Your frame lands here, at its native size",
  actualEmpty: "waits for a video",
  readoutEmpty: "—",
  frameReady: "Frame extracted — actual frame time {time}.",
  savePng: "Save frame as PNG",
  savePngWorking: "Saving…",
  errorTitle: "This file could not be decoded.",
  errorHint: "The codec inside decides, not the extension. Try a playable MP4 or WebM copy, or use the command-line guide.",
  errorGuideLinkText: "the FFmpeg guide",
  decodeFallbackStatus: "Your video could not be decoded, so the sample video is being used instead.",
  timestampInvalid: "Enter a valid timestamp, like 1:23.500 or 83.5",
  timestampOutside: "That time is past the end of this video (it runs {duration}).",
  sampleCredit: "Sample: “{title}” by {creator}, {license}.",
  prevFrameLabel: "Step one frame back",
  nextFrameLabel: "Step one frame forward",
  savePngLabel: "Save the current frame as a PNG",
  previewLabel: "The decoded frame at its native size",
  lyricZoneTitle: "Drop a song here",
  lyricZoneHint: "An MP3, WAV or M4A your browser can play — it never uploads",
  lyricChooseSong: "Choose song file",
  lyricOpenSongLabel: "Open a song file",
  lyricReading: "Reading {name}…",
  lyricDecodeError: "This audio could not be decoded in your browser. Try an MP3 or WAV copy.",
  lyricEncodeError: "Your browser couldn't encode the video. Try Chrome or Edge, or a shorter song.",
  lyricsLabel: "Lyrics — one line per row",
  lyricsPlaceholder: "First lyric line\nSecond lyric line\nThird lyric line",
  lyricsCount: "{count} line(s) — each line gets its own screen",
  lyricMissing: "Paste your lyrics, one line per row.",
  lyricNoSong: "Choose a song file first.",
  lyricMake: "Make lyric video",
  lyricMakeNotReady: "Add a song and lyrics",
  lyricRendering: "Rendering…",
  lyricRenderingTitle: "Building your lyric video…",
  lyricPreparing: "Preparing encoders…",
  lyricAudioStage: "Adding the song's audio…",
  lyricFrameStage: "Rendering lyric frames {done} / {total}",
  lyricProgressLabel: "Rendering progress",
  lyricResultTitle: "Your lyric video is ready",
  lyricResultNote: "{count} lyric lines over {duration} of audio, 1280 × 720 MP4, no watermark.",
  lyricMoreLines: "{count} more lines are in the video.",
  lyricDownloadMp4: "Render & download lyric video",
  lyricSaving: "Preparing download…",
  lyricChangeSong: "Start over with another song",
  lyricSectionTitle: "Also here: make a lyric video",
  lyricSectionLede:
    "The same audio job, one more step: drop a song and your lyrics, time each line if you like, and render a watermark-free MP4 with every line on its own screen.",
  lyricTimingTitle: "Time each line",
  lyricTimingHint:
    "Play the song and tap at the moment each line begins, or type the time in beside the line. A line left blank keeps its even share of the song.",
  lyricPlay: "Play song",
  lyricPause: "Pause",
  lyricPlayLabel: "Play the song to time the lines",
  lyricPauseLabel: "Pause the song",
  lyricTap: "Tap next line",
  lyricTapLabel: "Set the next untimed line's start to the song's current time",
  lyricClockLabel: "Song position",
  lyricClearTimes: "Clear typed times",
  lyricTimeForLine: "Start time for line {n}",
  lyricBadTime: "Use a time like 1:23.5 or 83.5",
  lyricRerender: "Re-render with these times",
  lyricTimesLabel: "Start time for each line (optional)",
  lyricTimesPlaceholder: "0\n1:12.5\n2:30",
  lyricTimesHint: "Leave a row blank and that line keeps its even share of the song.",
  seekNotReady: "Load a video first",
  saveJpg: "Save as JPG",
  saveJpgLabel: "Save the current frame as a JPG",
  moreOptions: "More options",
  batchModeLabel: "Batch mode",
  batchModeInterval: "Fixed interval",
  batchModeCount: "Fixed count",
  batchModeList: "Pasted timestamps",
  batchIntervalLabel: "Interval (seconds, 0.1 or more)",
  batchCountLabel: "Number of frames (2–500)",
  batchListLabel: "Timestamps, one per line",
  batchListPlaceholder: "1.5\n12\n30.25",
  batchWorking: "Extracting frames…",
  batchFrameStage: "Frame {done} of {total}",
  batchDone: "{count} frames in the ZIP — your download has started",
  batchNoteInterval: "{count} frames, {steps} steps of {interval} s across {duration} s",
  batchNoteCount: "{count} frames, one every {step} s",
  batchNoteList: "{count} frames from your list",
  batchError: "The batch stopped early: this video could not be read at every timestamp. Try fewer frames or another copy of the file.",
  batchNeedVideo: "Choose a video file first.",
  batchBadInterval: "Use an interval of 0.1 seconds or more.",
  batchBadCount: "Use a number between 2 and 500.",
  batchBadList: "Each line needs a time like 1:23.5 or 83.5.",
  batchJpgNote: "Each frame saves as a JPG at the video's own size.",
  batchProgressLabel: "Batch export progress",
  batchZip: "Download ZIP",
  batchModeSingle: "Single frame",
  batchStart: "Extract & download ZIP",
  heroLabel: "Frame extractor",
  loadedVideoLabel: "The video you opened, ready to seek",
} satisfies Record<string, string>;

export type UiStringKey = keyof typeof primary;
export type UiStrings = Record<UiStringKey, string>;

/** Each secondary language, keyed by its locale code ("es", "pt"). Written
 * for that market, not translated word for word: its examples, units and
 * genres are the ones its visitors know. A key left out shows the primary
 * text, which QA reports on that locale's pages. */
const translations: Record<string, Partial<UiStrings>> = {
};

/** The strings of one language, the primary text filling any key it lacks. */
export function uiStringsFor(language: string): UiStrings {
  const code = (language || "").trim().toLowerCase();
  const own = translations[code] ?? translations[code.split("-")[0]] ?? {};
  return { ...primary, ...own } as UiStrings;
}

/** Fill "{name}" slots: formatMessage(t.toolErrorTooLarge, { limit: "50 MB" }). */
export function formatMessage(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (slot, name: string) => (name in values ? String(values[name]) : slot));
}

/** A number as this language writes it (1,234.5 or 1.234,5). */
export function formatNumber(value: number, language: string, options?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(language || "en", options).format(value);
}

/** A price in its own currency, as this language writes it (R$ 29,90, 9,99 €). */
export function formatPrice(amount: number, currency: string, language: string): string {
  return new Intl.NumberFormat(language || "en", { style: "currency", currency }).format(amount);
}
