# Site memory

<!-- site-memory/1 -->

What this site's agents (the engineer, its repairs, the designer and the maker) decided and learned, so a mistake fixed once stays fixed.
Every build, repair and design run reads it first. It is your file: edit, add or delete any line, and add sections of your own.
One line per entry: `- date · what — why: reason (from where)`.
An owner decision that relays your words reads `- date · intent — owner's words: "…" — examples, not rules: … — why: …`: your words kept verbatim, the intent in one sentence, and what you named only as an example.

## Owner decisions
_(none yet)_

## Never do
_(none yet)_

## Product decisions
- 2026-12-05 · The pricing volume check judges a typical month against Workflow caps only (200 records, 20 exports, 10 projects, 10 presets). A month inside those caps is covered by Workflow, not by Free: Free saves the still and inclu — why: The first verdict said “This month fits Free,” which told a visitor their delivery volume needed no subscription. The job is “is my volume worth subscribing,” and Free has no organizing quota. (from run_12e5d981-967)
- 2026-12-05 · Yearly Workflow savings is 17% everywhere: $29.90 against twelve $2.99 months is 16.67%, which the card and the plans section both round to 17%. Do not put 16.7% back. Workflow stays Coming soon until the owner connects  — why: Post-launch review found the card saying Save 17% and the section saying Save 16.7%. Checkout was left closed because this launch cannot open /api/pay. (from run_d50cca92-d8b)
- 2026-12-04 · Maker chose build: After “Load a tutorial recording” replaces the empty upload zone, a visible data-shipsite-example-credit element remains on the page (Chromium and WebKit) with — why: All four blockers are the same built-page defect. D13 and the platform real-use step require a persistent data-shipsite-example-credit after the example runs. QA confirmed the credit exists only in the empty upload zone and is removed when (from run_5bbb732d-286-infra-qa)
- 2026-12-04 · Maker chose build: Two frontend defects, one checklist. 1. Home tool: timestamp-edit re-extraction must complete (D19 launch blocker). On /, after a successful extraction (the cre — why: The plan already decided this behavior: done-criteria D19 requires marking the old preview stale on a timestamp edit AND completing a new preview+PNG from the same decoded frame, and the PRD requires the result zone to show the new requeste (from run_48535034-dce-infra-qa)
- 2026-12-04 · While the Google keys are not configured, /api/auth/google/start and /api/auth/google/callback answer a script call (Accept: application/json) with HTTP 409 {"error":"google_auth_not_configured"} and a browser navigation — why: QA's sign-in-readiness:not-ready-script check measures the 409 deterministically; the contradicting 503 sample in backend-contract.md already misled one build into the wrong shape. (from run_48535034-dce-infra-qa)
- 2026-12-03 · Maker chose build: The home tool must do the promised frame job, and the two platform blockers that are code defects must be fixed without waiting on the owner’s keys. 1. GET /api — why: Every blocker is a built-page or route defect against a plan that already decided the product. The PRD requires local seek, adjacent-frame step, separate requested and actual times, same-frame preview and PNG, a result zone with size and fi (from run_9d3243f1-a3d-infra-qa)
- 2026-12-03 · The sample is the credited Wikimedia tutorial recording (CC0), not a site-made clip. Mark the control data-shipsite-example and the credit data-shipsite-example-credit with title, creator, and source link. — why: QA found id sample-video only, zero data-shipsite-example, and a plain “Pexels · Pixabay License” line; the sample README said the site’s own copyright. (from run_9d3243f1-a3d-infra-qa)
- 2026-12-03 · Changing the requested timestamp must immediately mark the old preview stale and disable Save PNG until a new extract of that same decoded frame finishes. Preview and download always come from that one frame. — why: QA set 00:01:23.450 after a successful extract and Save PNG still downloaded the previous blob while status stayed ready. The design memory already required this. (from run_9d3243f1-a3d-infra-qa)
- 2026-12-03 · This site launches free first: do not build /account/ or a Sign in control until Google sign-in is connected. A “subscription management in your account” link must not point at /account/; say management comes when sign-i — why: QA blocked on a 404 to /account/ and a wrong auth config shape. The free-first plan already says /account/ is not built or linked, and the missing GOOGLE and PAYMENT keys are the owner’s, not a reason to drop sign-in from the product. (from run_9d3243f1-a3d-infra-qa)
- 2026-12-03 · 修改请求时间就撤销旧图的保存资格；预览与下载必须取自同一已解码画面。 — why: 竞品实测出现过预览仍停在旧位置而下载已取新时刻的情况；就绪读数本身不能证明图片正确。 (from run_f30f8098-8ab-design)

## Open issues
_(none yet)_

## Lessons
- 2026-12-05 · The home frame tool must not open a speed-up or email card, or fire paywall_shown, from a wait timer. Plans sell delivery organization, not acceleration. Keep status, progress, Cancel, and aria-busy on the persistent wor — why: Fourteen-day records showed two paid impressions from the 15s wait timer with nothing to buy. A ?slow=1 hold is only for proof; visitors are not slowed. (from run_eeb34bbe-bc8)
- 2026-12-04 · The idle Choose video button’s grey fill comes from recipe-styles.ts (button.button-primary[aria-disabled=true] was #576b75), not globals.css. Keep that disabled rule on var(--accent) with #153548 text. — why: A globals.css accent rule lost to the recipe stylesheet, so the 390px button stayed 1.67:1. (from run_55bccb5f-885)
- 2026-12-04 · Sample attribution follows the selected source (exampleActive set before the first await; credit only when exampleActive or no file yet), not whether a preview exists. A local file hides the tutorial credit immediately,  — why: The old `!preview || exampleActive` gate showed the Commons credit after a visitor chose flower.webm but had not extracted a frame, and again when extraction at 0 reported no frame. (from run_8ae785fa-f17)
- 2026-12-04 · data-shipsite-example-credit must stay in the DOM after Load a tutorial recording replaces the empty upload zone. Do not put the credit only inside the idle drop zone. The credit must name the work title, creator, CC0 li — why: QA and the platform real-use step both counted zero credit elements once extraction reached success. The idle line “recorded from this site” is the wrong attribution if the sample is the credited Wikimedia CC0 recording. (from run_5bbb732d-286-infra-qa)
- 2026-12-04 · D19 has two halves and both must ship together: on a timestamp edit, mark the old result stale AND run the new extraction to completion. The 2026-12-03 repair shipped only the first half; QA's replay (load credited examp — why: page.home.job blocked two QA rounds; the second block was caused by the half-fix, and the rebuild must be verified against QA's replay, not assumed. (from run_48535034-dce-infra-qa)
