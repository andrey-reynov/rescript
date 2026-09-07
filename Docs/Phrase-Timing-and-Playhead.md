# Phrase timing and playhead — 1.5.6

This revision supersedes the corresponding earlier gesture/timing rules.

- Plain click on timeline text or a grouped phrase selects it and seeks to its start. Playback does not start automatically; Space plays from that position. Shift ranges and marquee selection retain their selection-only behavior.
- Grouping redistributes words into equal contiguous slots across the selected phrase interval. Original alignment is retained as provenance and in Undo history, not as resize constraints. This timing is approximate, not measured speech alignment.
- Drag either phrase edge to resize its complete interval; all members redistribute together. The minimum applies to the whole phrase (20 ms), not to each original word. Retained clip/source bounds still apply. Ungroup distributes the words evenly over the current interval. Undo restores the previous grouping and exact timing; one drag is one undo step.
- Center playhead in the timeline menu switches between centered following and padded edge following. Center mode keeps it at the viewport midpoint where scroll limits permit. Edge mode keeps the viewport stable until the playhead reaches its padded bounds, then follows with up to 96 px padding (20% on narrow views). Following applies on seeks and playback updates; manual panning does not permanently disable it. Edge dragging temporarily suspends following. The preference is saved locally. At the start, scrolling clamps to the available timeline. Empty trailing scroll space keeps the final playhead position visible with padding or centered; it is not part of the media or exported duration.
- Show detected regions is inside the Experimental Silence detection modal. Its separate timeline-menu command was removed. The existing saved visibility preference is retained.
- The Transcript/Markers selector uses the shared regular-button style with a chevron and still opens the shared keyboard-accessible dropdown. Other value selectors retain their existing style.

## Verification

Tests cover irregular-to-even grouping, shrinking below former internal word boundaries, evenly spaced ungrouping, exact Undo/Redo, one-step drag history and both follow calculations. The older correction-undo test now compares against the state immediately before correction, since grouping intentionally changes timing.

Isolated Electron runtime checks confirmed word/phrase click seeking, shrinking a three-word phrase to 0.14991 seconds and ungrouping into three equal ~0.04997-second slots. Center mode placed the playhead at ~532.95 px in a 1066 px viewport; edge mode left ~95.37 px of right padding. The panel selector opened and switched views with regular-button styling. Overlay visibility was absent from the timeline menu and present in the silence modal.

Renderer and Electron type checks passed. Lint has zero errors and the two known image/TanStack Virtual warnings. Test media was used in an isolated profile and its project fixture restored. Subtitle styling/export remains future work in Subtitle-Styling-and-Resolve.md.

Final validation: all 51 test files passed without skips. Windows x64/ARM64 installer 1.5.6 rebuilt successfully. End-of-video runtime positions were 533.5 px (center) and 971.1 px (edge) in a 1067 px viewport. Corrected the lockfile version metadata for regexp.prototype.flags to match its existing 1.5.4 resolved archive; no dependency upgrade.
