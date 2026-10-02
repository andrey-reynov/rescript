# Current update — external-agent file workflow

Implementation and verification details: [Agent-File-Workflow.md](Agent-File-Workflow.md). Local build only; no publication. First handoff accepts reversible media deletion proposals, not transcript rewriting.

# Plan 3 — implemented: compact markers and fixed text height

Status: **implemented in 1.5.9-agent.2**, on the integration branch only. Full behavior and acceptance criteria: [Plan-3-Compact-Markers.md](Plan-3-Compact-Markers.md).

- [x] Move point/region markers into the seconds/minutes ruler and remove the dedicated marker lane.
- [x] Keep right-click Add marker; add a region marker from a selected time range through its context menu.
- [x] Keep overlaps in one row, use translucent spans, and show compact extent/count clusters when zoomed out without merging saved annotations.
- [x] Use one marker object that converts between a point and a region when start/end coincide or separate; preserve metadata and define locked-region conversion behavior.
- [x] Replace adjustable text-block height with a fixed, approximately 1.5× minimum height (proposed 42 px). Remove vertical resizing and ignore old height preferences.
- Optional region colors are deferred; timing, media edits and exports remain independent of these UI changes.

# Plan 1 — completed in 1.5.7

Implemented behavior and validation: [Plan-1-Editing-Update.md](Plan-1-Editing-Update.md).

Editing-tool fixes, markers and the [phrase timing/playhead revision](Phrase-Timing-and-Playhead.md) are complete. See [Editing-Tools-and-Markers.md](Editing-Tools-and-Markers.md) for controls and validation. Earlier work is recorded in [Timeline-Selection-and-Snapping.md](Timeline-Selection-and-Snapping.md) and [Completed-Plan-Items.md](Completed-Plan-Items.md).

## Fix — preserve groups after text editing

- [x] Editing a grouped phrase must retain it as one group in both the timeline and transcript, rather than splitting it into separate word blocks. Preserve group identity and update membership when replacement text changes the word count. Keep the edited phrase's current time range and evenly distribute replacement words within it; do not restore old word sizes. Verify single-word and multi-word replacements, Undo/Redo, and save/reopen. Only an explicit Ungroup action should ungroup the phrase.

## Feature — remove text without cutting media

- [x] Add an explicit Remove from transcript action for selected words or phrases (for example, a filler word). Omit the selected text from the transcript and transcript/subtitle exports while keeping its original audio and video playing normally. This must not create a deletion/skip region, shorten the timeline, or alter media exports. Keep this action distinct from the Mark for deletion action and Hide deleted words view setting. Preserve source timing and provenance internally, keep surrounding text synchronized and existing groups intact, and support Undo/Redo and save/reopen. Acceptance: removing a filler word removes only its written text; playback and exported video still contain the filler, with unchanged duration and surrounding caption timing.

## Feature — selection-only filler and gap cleanup

- [x] Add context-menu cleanup tools for text selected in either the Transcript area or the timeline text lane. Offer Filler words and Transcript gaps as separate cleanup targets, with a choice to remove them from the transcript or mark their source ranges for deletion. Preserve and synchronize the selection between both views when opening the context menu.
- [x] Apply cleanup only within the current selection, never implicitly to the full video. Restrict filler matching to selected words and gap processing to the selected source-time intervals. Do not include unselected intervals between disjoint selections, expand marks beyond selection boundaries, or modify neighboring clips. Disable these actions without a valid selection and show a clear no-matches state when appropriate.
- [x] Actual removal of filler text means Remove from transcript (not merely hiding or marking it): remove the written filler while retaining its audio/video, consistent with the text-only removal feature above. Mark for deletion instead retains the project/source content and excludes the matching media ranges from the edited export. Do not erase original source files.
- [x] Keep transcript-gap cleanup distinct from silence detection: a gap in word/block coverage is not proof of acoustic silence. Preserve the earlier Remove gaps behavior of extending text blocks only; media exclusion requires Mark for deletion. For an empty gap, Close text gaps extends text only; Mark for deletion explicitly excludes its media range.
- [x] Acceptance: the same selection in either view produces the same cleanup result; only matching selected fillers/gaps change, unrelated selected text and all unselected content remain intact, grouping and synchronization are retained, and the operation supports Undo/Redo and save/reopen.

## UI — tool groups and scrollable menus

- [x] Organize timeline tools into labeled groups with dividers (for example: editing, text/phrases, playback/navigation, and analysis). Keep related actions together and preserve icons, shortcut hints, checkmarks, favorites and disabled states. Final group names and placement can be refined during planning.
- [x] Enable vertical scrolling for all meatballs menus and option-rich dropdowns when their contents exceed the available height. Bound menu height to the viewport, keep every option reachable with wheel/trackpad and keyboard, and scroll the focused option into view. Scrolling inside an open menu must not scroll or zoom the underlying timeline/page. Preserve outside-click dismissal and existing long-label hover behavior. Verify long lists, small windows and nested menus.

## UI and behavior — clip options and deletion terminology

- [x] Rename the clip meatballs menu heading from Clip name to Clip options. Retain renaming and add Mark for deletion, targeting the clip's full source-time range.
- [x] Use Mark for deletion consistently for reversible media exclusions in toolbars, menus and tooltips. Marked ranges remain in the project and original source; they are omitted from the edited video/audio export and optionally skipped during playback. Use Unmark for deletion for restoring a marked range. Keep Remove from transcript explicitly separate: it removes written text and captions without cutting the corresponding media. Neither action deletes the original source file.
- [x] Verify marking/unmarking a clip, Undo/Redo, save/reopen and export synchronization. Changing labels must preserve existing shortcuts, favorites and saved deletion marks.

## Timeline — moving text and selecting time ranges

- [x] Drag the body of a word block or phrase group above the waveform to move its entire timing range while preserving duration, group identity and relative word timing. Edge handles continue to resize start/end independently. Update the transcript and timeline together, respect source bounds and existing snapping settings, and save the drag as one undoable change. This retimes text; it does not move or cut source audio/video. Verify individual words and grouped phrases, Undo/Redo and save/reopen.
- [x] Limit continuous left-button drag seeking to the time ruler (timestamps above the waveform and text blocks). Holding and moving there makes the playhead follow the cursor. A plain waveform click still seeks; dragging on the waveform selects a time range instead of scrubbing. Use a movement threshold to distinguish clicks from drags and avoid accidental seeking when moving text blocks. Preserve existing Shift range selection and text-lane selection gestures.
- [x] Offer Mark selected range for deletion for a waveform time selection. Support dragging in either direction and show selection feedback; releasing the mouse only selects, and marking requires the explicit action. Keep a separate Add deletion mark action that creates the existing approximately three-second, resizable mark at the clicked position (or playhead when invoked from the toolbar), bounded by the source duration. A marked range offers Unmark for deletion. Keep selection, marking and playback skipping as distinct operations.
- [x] Verify the gesture distinction: ruler drag seeks continuously, waveform click seeks, waveform drag selects, text-body drag retimes, and text-edge drag resizes. Check marking/unmarking selected ranges, persistence, Undo/Redo and unchanged media duration when only text timing is moved.


## Low priority — timeline zoom slider

- [x] Replace the Zoom out, Full view and Zoom in buttons with a timeline zoom slider. Its range must include fitting the entire timeline and the existing close-up zoom levels. Support pointer dragging and keyboard adjustment, keep existing wheel zoom available, and keep the slider synchronized with the current zoom. This changes the timeline view only, not media timing or edits.

# Plan 2 — implemented: live captions and styling

Status: implemented locally in 1.5.8. See the detailed document for validation and Resolve styling limits.

- [x] Display live captions from timed text blocks/groups in the video preview, synchronized with transcript edits and timeline timing.
- [x] Add a safe-zone guide toggle to the preview's top-right meatballs menu. Provide four adjustable margins, independent or linked by horizontal (left/right) and vertical (top/bottom) pairs.
- [x] Anchor captions to the bottom margin, wrap long text upward within the safe zone, and recalculate layout when text, font size, weight or other styling changes.
- [x] Add Caption style... to open a font editor in the Transcript/Markers panel: font family, size, bold, italic, underline, strikethrough, color, outline and shadow where supported.
- [x] Support optional caption burn-in for video export and editable captions/titles in timeline export where verified, with a separate caption-file fallback. Prioritize Resolve and minimize finishing work while retaining compatibility with other editors where possible.

See [Subtitle-Styling-and-Resolve.md](Subtitle-Styling-and-Resolve.md) for the full Plan 2 behavior, export constraints and acceptance criteria.


## Concept under discussion — agent-assisted editing

[Agent editing workflow concept](Agent-Editing-Workflow-Concept.md) records the proposed workflow, context sources, creator guidance, review and future ideas. It is a working concept, not a finalized design or scheduled implementation plan.


## External agent integration preview — separate branch

Implemented on `feature/agent-integration` only. See [implementation and verification](Agent-Integration-Implementation.md) for the shared marker lane, protected regions, feedback, external CLI, independent drafts and provider-neutral skill. This is the first working integration of the [concept](Agent-Editing-Workflow-Concept.md); its later style-learning and reordering ideas are not part of this build.

## Future roadmap — agent-assisted subtitle punctuation and text polish

Status: idea recorded on 2026-10-02; deferred, not part of the first file-based agent editing workflow and not authorization to implement now.

- [ ] First workflow scope: the external agent proposes reversible media deletion marks for words, utterances or time ranges. It does not rewrite the transcript or physically erase words/source media; the original text and source timings remain available for review and restoration. This scope restriction does not remove existing manual text-editing capabilities.
- [ ] Later, allow the agent to improve subtitle punctuation, capitalization and sentence formatting so captions read naturally and are polished in the source language. Preserve the speaker's intended meaning; broader literary rewriting needs a separately agreed scope.
- [ ] Treat these as reviewable text corrections, independent of media deletion marks. Preserve word/source timing associations, phrase groups and audio/video synchronization; punctuation changes must not create cuts or retime media. Keep original text recoverable.

Related working concept: [Agent-assisted editing workflow](Agent-Editing-Workflow-Concept.md). Detailed behavior and acceptance criteria will be discussed in a future update.

## Agent workflow — visual context

- [x] Folder handoff with indexed source-time JPEGs, labelled overview sheets, and provider-neutral START_HERE instructions.
- [x] Frame frequency/resolution/coverage, optional protected previews, sampled size estimate, progress and resumable preparation.
- [x] Existing independent draft import and strict protection retained.
- [ ] Later: audio/video excerpts and environmental sound evidence.
- [ ] Later: subtitle punctuation and text polish, separately from media-cut proposals.

See [Agent File Workflow](Agent-File-Workflow.md#visual-context-export--159-agent5) for behavior and limitations.
