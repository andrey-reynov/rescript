# Plan 2 — live captions, styling and Resolve handoff

Status: planning only. Scheduled for the update after Plan 1 in [PLAN.md](PLAN.md). Do not implement until authorized.

## Product workflow

Preview generated subtitles over the video, synchronized to the edited timeline. Let users choose text color, font/size, outline, shadow, background padding, and margins from the video edges. Distinguish screen-safe margins from padding inside a caption background. Preview coordinates must scale with the source frame, not the window size. Captions should appear only during their assigned intervals.

Keep caption text, phrase membership, source timing, edited timing and style separate. Editing captions must not silently cut media. Phrase regrouping, deletion edits and selected text timing changes must update exported cues predictably. Use final frame-rounded edit timing; test captions spanning cuts, fractional frame rates, empty captions, Russian text, and extended source handles.

## Preview captions and safe zones

- Generate preview captions from the timed text blocks/phrase groups above the timeline. Keep individual word editing available in the transcript; grouped phrases drive the displayed cues. Playback, seeking, text corrections, grouping and retiming must update the preview consistently.
- Words removed from the transcript must not appear in captions even though their audio remains. Account for marked media ranges and edited export timing without reintroducing removed text.
- In the preview's top-right meatballs menu, add a checkmark toggle for safe-zone guides. Display left/right vertical lines and top/bottom horizontal lines over the video frame. Allow dragging each guide and precise margin adjustment.
- Support four independent margins, plus separate Horizontal sync (left/right) and Vertical sync (top/bottom) toggles. Moving one margin in a linked pair updates the opposite margin to match. Persist margins and linking preferences in the project. Hiding guides does not disable caption margins; guides never appear in exports.
- Keep captions anchored at the bottom of the safe zone. Wrap text to the available width; additional lines grow upward. Recalculate wrapping and placement immediately after changes to text, font family, size, bold, italic, spacing or margins, while maintaining the bottom anchor. Keep rendered text and effects within the safe area. If content cannot fit vertically at the requested settings, show a clear overflow indication rather than silently clipping or changing timings.
- Express positions relative to the actual video frame, not preview letterboxing or panel dimensions. Resizing the preview must preserve the resulting composition. Screen margins are distinct from any padding around a caption background.

## Caption style editor

- Add Caption style... to the preview options. Open the editor in the panel currently used for Transcript/Markers, with a clear way to return to those views; preserve their state.
- Provide font family and size, Bold, Italic, Underline and Strikethrough (BIUS), text color, outline controls, and shadow controls where the rendering/export path supports them. Update the video preview live, including layout reflow.
- Reuse the documented dropdown, button and scrollable-menu styles. Persist caption style in the project and support Undo/Redo for style and margin edits.
- Keep caption styling separate from transcript content and media edits. Explain destination-specific unsupported styling in export rather than promising identical editable transfer.

## Export target

Prioritize DaVinci Resolve. Desired action: Export timeline > Include subtitles. Preserve the existing editable video/audio cuts and source relinking. Prefer editable caption/title items, with styling preserved where Resolve actually supports it. Do not claim native subtitle tracks and editable text titles are equivalent: expose the chosen representation clearly.

A timeline XML plus an SRT sidecar is a compatibility path, not proof of styled or one-step import. SRT cannot be relied on to carry exact font, shadow, outline or screen margins. FCPXML can describe styled titles, but the actual Resolve import must be tested; format support alone is insufficient. Do not describe subtitle XML and timeline XML as interchangeable.

If Resolve requires a preset, script or separate caption import, present a short export dialog explaining the exact required steps and what styling transfers. Do not provide a speculative workaround before validating it in Resolve. Check whether a supported styled subtitle format or destination-specific title export can preserve more styling before settling for manual recreation.

Burn-in is a separate rendered-video option. It preserves appearance but does not leave editable text. Keep the original media untouched. Missing fonts require an explicit substitution notice, not silent visual mismatch.

## Acceptance gates

- Styled preview matches burned-in export at different preview sizes and source aspect ratios; captions appear only for their assigned blocks and intervals.
- Verify independent margins, both linked pairs, guide visibility and persistence. Guides must never be rendered into exported video.
- Verify long captions grow upward from the bottom anchor and reflow after font, size and BIUS changes; test overflow, Russian text and removed filler words.
- Caption style opens in the Transcript/Markers panel and returning preserves the prior view. Style and margin changes survive save/reopen and support Undo/Redo.
- Resolve imports the cuts, linked audio, source references and synchronized captions.
- Verify color, outline, shadow, background padding and screen margins individually.
- Confirm captions can still be edited; verify behavior after NLE trimming and moving clips.
- Plain SRT fallback uses the same edited timing and clearly states style limitations.
- If a helper is required, its export instructions must be tested end to end.

Reference: [Resolve subtitle support](https://www.blackmagicdesign.com/products/davinciresolve/edit), [FCPXML styled text](https://developer.apple.com/documentation/professional-video-applications/text-style). These establish available primitives, not verified transfer of our future styles.
