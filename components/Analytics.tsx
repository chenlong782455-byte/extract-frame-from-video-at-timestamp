"use client";

// The owner's measurement, in one place. Renders nothing: on the production
// build only (NEXT_PUBLIC_BUILD_ENV=production, never on a preview) its effect
// appends each analytics tag from lib/site-config.json analyticsTags to the
// document head, each vendor only when its key is there. Tag ids live in the
// config, so a later id change needs no code change here.
import { useEffect } from "react";
import { loadAnalyticsTags } from "../lib/site-events";

export function Analytics() {
  useEffect(() => {
    loadAnalyticsTags();
  }, []);
  return null;
}
