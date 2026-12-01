# Timeline performance

## Dense views

A fully zoomed-out long recording must not create one DOM chip per word. The text
lane uses a viewport-sized canvas overview when visible blocks exceed
`max(200, viewportWidth / 4)`. It paints source blocks, deletion state, filler color
and selection without combining or altering words. Hover reveals a normal chip;
zooming in restores individual chips and their existing timing controls. Tiny hover
chips do not intercept their neighbours' pointer targets.

Clicks, Shift-clicks, drag starts and context menus resolve the source word/phrase
under the pointer and use the existing selection/edit actions. Overlapping speech
uses last-painted precedence. Empty gaps remain available for marquee selection.
Transcript text remains the accessible detailed counterpart of the overview.

The lane is memoized independently of playhead updates. Cut classification uses a
sorted coverage index instead of scanning every cut for every visible word. Its
coverage and epsilon rules match `isWordCutOut`, including overlapping ranges,
explicitly deleted words and zero-duration words. Viewport overscan is 32 pixels,
not a fixed time span that grows into thousands of words at high zoom.

Deletion backgrounds use three batched paths (normal, hovered, selected), with a
repeating hatch instead of a separate clipping/stroke loop per region. Selected
rounding, red outlines and trim controls remain. Only the hovered join control
creates a split-marker DOM element; other split wrappers were empty.

## Verification

On 2026-12-01 an isolated Electron renderer compared the original word-chip map
with the new lane, using production React, the app stylesheet, 30,000 words,
3,000 cuts, a four-hour source-time span and a 1,200-pixel viewport. Three runs
produced these medians:

| Text-lane measurement | Before | After |
| --- | ---: | ---: |
| DOM nodes, including test clock | 60,001 | 2 |
| First mount | 1,299 ms | 34 ms |
| Clock-only React update | 122.4 ms | 0.1 ms |
| Selection update | 125.4 ms | 9.5 ms |

First-mount measurements include a 20 ms settle interval; update timings measure
synchronous React work. These are isolated lane results, **not whole-app FPS,
long-video decoding or a memory-leak measurement**. Source words still occupy
memory; the optimization removes DOM work and repeated cut scans.

A separate development-app smoke used a synthetic 30,000-word project in an
isolated profile: full view used the overview, click selected the expected word
and moved the playhead, a right-click opened text actions without moving the
playhead, and zoom-in returned to 126 individual chips. No user project was edited.

`tests/timeline-word-rendering-test.ts` checks indexed coverage against the existing
implementation, partial/epsilon boundaries, overlapping hit targets, empty gaps,
phrase membership and the overview threshold. The existing transcript-structure
suite, renderer TypeScript and changed-file ESLint also pass.

Full recordings still need ordinary user acceptance for continuous playback,
scrolling, large range drags and high-DPI rendering. This change does not claim to
eliminate separate transcript-layout, media-decoding or transcription costs.
