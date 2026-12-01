# Plan 3 — compact ruler markers and fixed text-block height

Status: **implemented in 1.5.9-agent.2 on feature/agent-integration**. Recorded 2026-09-08. This revises the dedicated, stacked marker lane introduced in the agent-integration preview. Keep implementation on the separate integration branch unless the creator requests otherwise.

## Markers return to the time ruler

- [x] Remove the dedicated marker lane and its reserved vertical space. Display point diamonds and region indicators in the existing seconds/minutes ruler, above the text blocks.
- [x] Keep right-click → Add marker for a point at the clicked source time.
- [x] Create a region by selecting a time range, then opening its context menu and choosing **Add region marker** (proposed label). Creating the selection alone must not create a marker or mark footage for deletion.
- [x] Represent regions as thin horizontal spans on the same ruler as point diamonds. Preserve access to names, descriptions, timing, protections, agent decisions and feedback. Annotations remain independent of media cuts and word timing.
- [x] Preserve ordinary ruler click/drag seeking, waveform range selection and text-block editing. Clicking a marker opens its details; marker interaction must not accidentally initiate scrubbing or a media edit.

## One row, overlap and zoom

- [x] Never stack markers into additional rows or increase timeline height because markers overlap or zoom out. Remove marker-lane vertical scrolling.
- [x] Render overlapping region spans in the same row with translucent color. Start with approximately **25% opacity** as a visual proposal; overlapping portions should remain distinguishable without obscuring time labels or the playhead.
- [x] When zoomed out enough that individual markers cannot be distinguished, show a compact combined extent and the **number of represented markers**. Interpret the combined extent as the earliest start through the latest end of that visual cluster, not a new saved region.
- [x] Grouping is visual only: retain every marker's ID, exact source times, description, protection and feedback. Zooming back in reveals the individual annotations. Provide a way to select every member of a cluster/overlap, such as a small list opened from its count or context menu; do not leave covered markers unreachable.
- Deferred optional refinement: individual marker colors. This update uses translucent amber; color editing was not required for the layout change.

## One marker object: point or region

- [x] Treat point and region as two representations of the same marker, not separate annotation types that require deletion/recreation.
- [x] A positive duration appears as a region; when its end is moved to equal its start, it becomes a point diamond. Expanding the end again converts that same point into a region. Provide end-time editing or an equivalent explicit expansion control for a point.
- [x] Preserve identity, name, description, authorship, decision details, feedback and history through both conversions. Keep existing saved point and region markers compatible.
- [x] Determine point/region state from source times, never from on-screen pixel width or zoom. A short region must not become a point merely because it looks tiny when zoomed out. Define any time-rounding tolerance consistently with the editor's timestamp precision.
- [x] Support Undo/Redo and save/reopen for conversion and timing edits. Bound times to the source and prevent inverted ranges.
- [x] Require an explicit unlock before collapsing a locked region. Rejected timing edits leave the existing span/protection intact, and the details panel explains why. After unlocking, point/region conversion is reversible like other marker edits.

## Fixed text-block height

- [x] Remove vertical resizing of the text-block lane, including its draggable separator and keyboard resize controls. Use a fixed height for word blocks and phrase groups.
- [x] Make it approximately **1.5× the current minimum**. Before this update, the code had a 28 px minimum and a 36 px default; use **42 px as the proposed fixed lane height** (28 × 1.5), subject to visual review. This interprets the request as 50% taller than the minimum, rather than 50% taller than the default.
- [x] Ignore/migrate old saved adjustable `laneHeight` preferences so they cannot override the fixed height. Keep horizontal timeline zoom and scrolling working normally.
- [x] Remove the dedicated marker lane's extra height from overall timeline geometry. Keep text, waveform, selection overlays and hit areas aligned after the layout change; annotation density must not consume extra height.

## Acceptance criteria

1. Point and region markers occupy the time ruler; no dedicated marker lane, stacked rows or marker-specific vertical scrolling remains.
2. Right-click adds a point. A selected time range can become a region through its context menu, without changing audio/video or transcript timing.
3. Overlaps remain on one row. Zoomed-out clusters show extent/count, preserve all saved annotations and allow access to each member.
4. Collapsing/expanding a marker converts point ↔ region while preserving metadata; Undo/Redo and save/reopen retain the result. The agreed locked-region policy is enforced.
5. The text lane has the proposed fixed height, cannot be resized by pointer or keyboard, and ignores old height preferences. Labels, handles and text remain usable.
6. Ruler scrubbing, waveform selection, deletion marking, word/phrase editing and horizontal navigation still behave correctly. Marker/layout changes do not alter exports or media duration.

This update supersedes the original preview’s dedicated/stacked marker lane and adjustable text height. Agent integration behavior and stored source edits remain unchanged.


## Verification

- Five focused tests cover point/region conversion, preserved metadata, lock protection, overlap extents, zoom clusters, and ignoring legacy/custom height values.
- All 57 regression test files passed without skips.
- Real app checks: waveform selection → Add region marker saves an annotation without changing words/cuts/splits; no dedicated marker lane or height-resize control remains.
- End-time editing collapsed a region to a point and expanded it again, preserving ID and source edits. Matching the displayed rounded start value correctly uses the precise source start for conversion.
- Overlapping regions displayed a count of two and exposed both original annotations in a menu. Empty ruler dragging still moved the playhead.
- Fixed text lane: 42 px. Body/edge timing edits remain available; optional color editing is deferred.

- Packaged 1.5.9-agent.2 verification: conversion Undo/Redo and save/reopen passed; the packaged app has no dedicated marker lane or height-resize control. Production build, both type checks and lint passed (only the two pre-existing lint warnings).
