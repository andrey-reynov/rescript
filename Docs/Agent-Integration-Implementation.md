# External agent integration — implementation checklist

Branch: `feature/agent-integration`. Keep all integration changes on this branch; do not merge or push them to development or main.

Design reference: [working concept](Agent-Editing-Workflow-Concept.md). This implementation enables external assistants using documented tools and a skill. It does not embed an editorial model or chat provider.

## Required work

- [x] Create the dedicated branch while retaining existing local caption work.
- [x] Shared point/region marker lane between ruler and text; drag creation, snapping, independent annotation bounds, selection lines and overlap handling.
- [x] Marker details: name, description, timing, human-controlled region locks, authorship, agent summaries, expandable evidence/details, thumbs and comments retained through saves/revisions.
- [x] Independent draft projects sharing source references, preserving original projects and unknown project fields.
- [x] Validated external operations: read/search timed transcript, read instructions/feedback, inspect timestamped frames/audio, apply chronological marks/restores and caption corrections/groups, save reviewable drafts and export for NLE finishing.
- [x] Protection checks, source bounds, revision/conflict checks, atomic batches, durable decision records and resumable continuation.
- [x] Provider-neutral skill instructions, operation reference and a runnable external tool entry point. No provider credentials or model download required.
- [x] Meaningful tests for locks, sync, transcript-only removal, independent copies, stale revisions, failures and persistence.
- [x] UI verification, full appropriate checks, real sample project roundtrip and integration build.

## Completion evidence

Record verified commands/results and material limits here. Do not claim the whole workflow complete based on unit tests alone. Test an external tool producing a draft that opens correctly in ReScript, retains creator edits/feedback, and exports a usable finishing timeline. Future style learning, reference research and source reordering remain conceptual extensions.


## Verified so far (2026-09-07)

- 56 regression test files passed with no skips; ten focused agent transaction/file/export tests cover locking, grouping, transcript-only changes, immutable originals, stale input and feedback history.
- Shared lane drag created and autosaved a region without changing words, cuts or split points; selected marker opened details. Overlapping markers occupy separate rows and only the selected marker extends boundary lines.
- Bundled CLI inspected a saved sample, validated edits, generated a separate draft, extracted a PNG frame and WAV excerpt, and exported a finishing timeline plus SRT text.
- The draft opened in ReScript with its protected region and phrase group. Thumbs-down feedback survived save/reopen without modifying the media edit.
- Resolve validation: four source-linked, synchronized video/stereo-audio segments, including source offsets/handles at frames 690 and 852. Source-layout probing fixes export for older projects missing audio metadata.
- Skill validator passed. Renderer/Electron type checking and production build passed. Lint has zero errors and the two existing image/TanStack warnings.

## Usage and limits

See [the external assistant skill](../skills/rescript-edit/SKILL.md) and its [tool reference](../skills/rescript-edit/references/tools.md). Installed builds place the executable script and skill under `resources/agent/`. The CLI needs Node 20+; evidence/export use local FFmpeg/FFprobe. No provider account or model installation is required by the integration.

All agent writes currently create independent draft files; continuation reads the selected saved draft and creates the next copy. ReScript can open these through Open project. There is no background agent service, provider chat or automatic upload. A cloud assistant needs a configured local execution connection; the skill itself cannot grant that access.

The CLI export supplies a timeline and SRT fallback; use ReScript's existing export UI for styled titles. Multi-stream audio routing remains outside this update and reports the existing unsupported-layout error. Inspect audio stream 0 for evidence; selectable multi-track analysis remains future work.


## Preview build and final verification

Version `1.5.9-agent.1`; Windows x64/ARM64 installer: `dist/Rescript-Agent-Setup.exe` (280,310,472 bytes).

SHA-256: `A31ED30E8908C1651ACD20668E4827C2D23BCE4C1C327B5B201EF9F45736CCEE`.

Verified the packaged app opens the independent draft and retains its saved feedback. Region lock checkmarks toggle and persist. The installed resources contain the runnable agent script and skill; the packaged CLI help command succeeds. The build includes the previously completed caption work that was uncommitted when this branch was created.

Final regression run: all 56 `tests/*-test.ts` files passed, with FFmpeg/FFprobe on PATH and the existing Python/AAF test dependencies configured. Also ran both TypeScript checks, ESLint, the skill validator, local frame/audio extraction, app save/reopen checks, and a real Resolve import of the generated stereo timeline. Source-frame-rate mismatch and output overwrite attempts are rejected by the export regression test.

No built-in editorial AI or provider service was added. No integration changes were merged or published to another branch. The broader concept's style learning, reference libraries, reordering and multi-track features remain future work.


## Marker UI revision — 1.5.9-agent.2

[Plan 3](Plan-3-Compact-Markers.md) replaces the initial dedicated lane with compact ruler markers, overlap counts and point/region conversion. It fixes the text lane at 42 px. Earlier lane screenshots/notes above describe the first preview, not the current UI.
