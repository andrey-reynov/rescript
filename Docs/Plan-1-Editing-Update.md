# Plan 1 — editing update (1.5.7)

## Transcript and media edits

Remove from transcript removes selected written words from every transcript view, timeline text lane, search and transcript/subtitle exports. The words remain audible in playback and exported media. Source timing and provenance remain in the project, separate from visible text, so existing media marks are unchanged. Undo/Redo restores or reapplies removal; autosave and project reopening preserve it.

Mark for deletion excludes source ranges from the edited media export. Unmark for deletion restores them. The project and original source retain the content. Skip marked ranges controls playback independently. Clip options contains Rename clip and Mark for deletion; the latter targets the entire clip, including portions with no text.

The transcript and timeline text context menus share selection-only cleanup groups. Filler cleanup offers Remove fillers from transcript and Mark fillers for deletion. Transcript-gap cleanup offers Close text gaps (extend adjacent selected text blocks only) and Mark gaps for deletion (exclude those source gaps from media export). Counts show the matching selection; no-match actions are disabled. Neither implicitly scans or edits the full video. Existing global tools remain global and are labeled separately.

Gaps must be between consecutive selected visible words in one retained clip. They do not bridge unselected words, explicit clip splits, existing media cuts, or the source coverage of text-only removed words. Transcript gaps are not acoustic-silence measurements.

## Groups and timing

Correcting a grouped phrase retains its identity and updates membership for replacement words. Words are evenly distributed over the phrase's current time range, including when a phrase becomes a single word. Replacing text across multiple groups joins the affected phrase into one group using the first group's identity, without duplicating replacement words. Undo restores the prior groups and timing. Source provenance for removed text remains untouched.

Drag a timeline word/group body to shift the entire interval while preserving its duration and relative word spacing. Text stays inside its retained clip and available space between neighboring text; it cannot move through media cuts or overwrite neighboring words. Both edges can snap. Edge handles still resize the interval. Each timing gesture has one Undo entry and persists with the project. These operations retime text, not source media.

## Mouse controls and menus

- Time ruler: left-button hold and drag scrubs continuously.
- Waveform: click seeks; drag selects a time range in either direction. Release selects only. The context menu or Mark for deletion toolbar action marks that range explicitly.
- Add deletion mark creates a resizable mark of up to three seconds at the context position, bounded by source duration.
- Text blocks: click selects and seeks; drag the body moves timing; drag an edge resizes. Shift-click and text-lane marquee selection remain available. A four-pixel drag threshold separates clicks and drags.
- Timeline tools have Editing, Text and phrases, Playback and navigation, and Analysis groups. Favorites retain existing identifiers and shortcuts. At narrower widths, favorite buttons show icons with full accessible labels/tooltips.
- Rich menus and dropdowns scroll vertically within the viewport. Wheel input stays inside the menu, keyboard navigation reveals the focused item, and small-window collision handling keeps the panel reachable. Group headings do not share row hover backgrounds.
- A logarithmic zoom slider replaces Zoom out / Full view / Zoom in. Its minimum fits the full source timeline; wheel zoom and the slider remain synchronized. Arrow keys and Home/End adjust the native slider.

## Validation

All 52 regression test files passed. Web/Electron typechecks and the desktop installer build passed; lint has only the two existing warnings (ProjectLibrary image and TanStack Virtual). The regression suite includes Plan 1 tests for group correction, omitted text and export invariance, selected fillers/gaps, source bounds, Undo/Redo and save payloads. Desktop runtime checks use an isolated project and real pointer/keyboard input: ruler scrubbing, waveform click/range drag, marked ranges and undo, group body dragging and undo/redo, grouped correction, selection-only filler removal/marking, whole-clip marking, and save/reopen.

Small-window testing at 640 × 400 verifies menu bounds, wheel scrolling without timeline movement, and keyboard access to the final option. Plan 2 captions remain design-only in [Subtitle-Styling-and-Resolve.md](Subtitle-Styling-and-Resolve.md).
