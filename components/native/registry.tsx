import type { ComponentType } from "react";

import type { Route, SiteConfig } from "../../lib/site-config";

import type { PageContent } from "../../lib/content";

import HomePage from "./HomePage";
import AboutPage from "./AboutPage";
import ContactPage from "./ContactPage";
import CookiesPage from "./CookiesPage";
import FfmpegExtractFramePage from "./FfmpegExtractFramePage";
import LyricVideoMakerPage from "./LyricVideoMakerPage";
import PricingPage from "./PricingPage";
import PrivacyPage from "./PrivacyPage";
import FourKVideoFrameExtractorPage from "./FourKVideoFrameExtractorPage";
import ExtractFramesGuidePage from "./ExtractFramesGuidePage";
import VideoScreenshotPage from "./VideoScreenshotPage";
import VideoToPngPage from "./VideoToPngPage";
import RefundPage from "./RefundPage";
import TermsPage from "./TermsPage";

// AUTO-COMPOSED by the per-route native authoring pass — entries are
// merged per route from each accepted patch; hand edits are overwritten.
// An unregistered route renders the deterministic composition.

export type NativeRouteProps = {
  route: Route;
  content: PageContent;
  config: SiteConfig;
};

export const nativeRoutes: Record<string, ComponentType<NativeRouteProps>> = {
  "/": HomePage,
  "/about/": AboutPage,
  "/contact/": ContactPage,
  "/cookies/": CookiesPage,
  "/4k-video-frame-extractor/": FourKVideoFrameExtractorPage,
  "/ffmpeg-extract-frame/": FfmpegExtractFramePage,
  "/how-to-extract-frames-from-video/": ExtractFramesGuidePage,
  "/video-screenshot/": VideoScreenshotPage,
  "/video-to-png/": VideoToPngPage,
  "/lyric-video-maker/": LyricVideoMakerPage,
  "/pricing/": PricingPage,
  "/privacy/": PrivacyPage,
  "/refund/": RefundPage,
  "/terms/": TermsPage,
};

