# Editing tools and markers — 1.5.5

This revision supersedes the corresponding 1.5.4 behaviors in Timeline-Selection-and-Snapping.md. Subtitle implementation is deferred by the user; see Subtitle-Styling-and-Resolve.md.

## Controls

- Snapping captures its targets at the beginning of each edge drag. Enter a target within 8 screen pixels; once attached, remain attached until more than 14 pixels away. Legal media bounds still take priority. Turning Snapping off allows free adjustment.
- Grouped phrases have start/end handles. Dragging edits the outermost member word boundary using the existing timing constraints; internal words retain their timing. Ungroup keeps the timing changes. This does not time-stretch media.
- Ctrl+G defaults to Group/Ungroup: separate selected words become a phrase; selecting that full phrase and using the same command ungroups it. It remains configurable in Settings > Shortcuts. Explicit Group and Ungroup context actions remain available.
- Remove text gaps extends each selected block's end to the next selected block's start. Grouped phrases count as one block. Only adjacent fully selected blocks within the same retained clip qualify. It does not bridge unselected words, cuts or clip boundaries, does not fill internal gaps within a group, and does not cut or shift audio/video. Changed timings retain original provenance and are marked approximate. Undo restores the operation in one step.
- Resize the text lane from the top edge of the timeline. Drag up to enlarge, down to reduce; the lane stays within 28–160 px and persists locally. The old internal gray resize divider is removed.
- Command menus fit their contents, with bounded maximum width. Overflow labels pan on hover/focus; full-text tooltips and reduced-motion behavior remain available. Outside presses dismiss menus even when the underlying timeline stops bubbling pointer events.

## Markers

Right-click a timeline position and choose Add marker, or use Add marker at the playhead from the timeline menu or Markers panel. Plain ruler clicks continue to seek. Each marker is anchored to original source time and is independent of transcript words, clips and speakers.

The timeline shows a small marker symbol; hovering shows its name. Clicking it seeks. Switch the left panel from Transcript to Markers using its dropdown. Each row shows the chronological number, time, editable name and description. Click the number/time control to jump to that moment. The row menu deletes the marker. Empty names display Marker N. Names commit on Enter/blur; descriptions commit on blur. Marker changes participate in undo/redo and project autosave, snapshots and Save As through the shared project payload. Replacing a transcript retains markers. New media starts with none.

Markers are bookmarks in this update; subtitle export and NLE marker export are not part of this milestone.

## Verification (2026-09-06)

- All 50 repository test files passed without skips. Added regressions cover grouping toggle, phrase bounds, ungroup timing preservation, text-only gaps, cut/clip/unselected boundaries, snapping hold/release, marker history and save payload. The final marker-retention change passed its focused test.
- Renderer and Electron type checks passed. Full lint has zero errors and the two pre-existing warnings for the ProjectLibrary image and TanStack Virtual compiler compatibility. Final touched-file checks and localization tests also passed.
- Isolated Electron pointer tests opened and dismissed the actual context menu, grouped/ungrouped with Ctrl+G, resized a grouped edge and confirmed that ungrouping preserved the new position.
- Top-edge pointer resizing changed text-lane height from 56 to 76 px. Marker name, description and timeline tooltip survived reopening the test project.
- Runtime gap removal brought words 140 and 141 to their next-word starts while manual cuts and deleted flags stayed unchanged.
- During one actual deletion-edge drag, pointer offsets of 0, +9, -9 and +13 pixels all retained the snap at 6.545 seconds.
- A 200 px test viewport constrained the command menu to 180 px. The long label had 35 px overflow and its hover transform moved about 31.6 px, exposing its tail.
- Production UI/Electron builds and the Windows x64/ARM64 installer completed successfully as version 1.5.5. Runtime tests used an isolated profile; its edited fixture was restored afterward. User media and installed projects were not changed.

## Current 1.5.6 revision

Follow [Phrase-Timing-and-Playhead.md](Phrase-Timing-and-Playhead.md) for current timeline seeking, evenly redistributed group timing, full-phrase resizing, playhead following, silence-toggle placement and the button-style panel selector. It supersedes conflicting older behavior in this document.
