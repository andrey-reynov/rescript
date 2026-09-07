# Plan 2 — live captions, styling and Resolve handoff

Status: implemented locally in 1.5.8 after Plan 1. Authorized by “Do plan 2”.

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


## Implemented controls

Open **Preview options** (top-right meatballs) for **Show captions**, **Safe-zone guides**, and **Caption style...**. The style editor opens in the Transcript/Markers panel; **Back to panel** restores its previous view. Phrase groups drive captions; ungrouped words remain individual cues. Transcript-only removed text never returns in captions. Media deletion marks suppress caption intervals, regardless of whether skip playback is enabled.

Font size, outline, shadow and background padding use 1080p-relative units. Safe margins use percentages of the actual video frame. Drag a guide or enter its exact percentage; Horizontal sync links left/right, Vertical sync links top/bottom. Arrow keys adjust a focused guide by 0.5%. Guides remain draggable at zero margins. Captions wrap upward from the bottom margin. A visible warning identifies overflow; burn-in and styled title export stop until it is resolved. Hiding guides does not change margins. Project settings persist and participate in Undo/Redo; a guide drag is one undo step.

## Export and Resolve instructions

- **Video > Burn in captions** uses the same canvas renderer as preview. Choose the export frame rate to round media edits and cues together. Font substitution is explicitly reported. The video includes all text effects, but never includes guides. The original source is unchanged. Caption rendering uses bounded thread counts to stay within the WASM engine’s fixed memory budget.
- **Subtitles** exports grouped captions as SRT, VTT or JSON at final edited times. Overlapping cues combine rather than hide one speaker’s text.
- **Timeline > Include subtitles** adds editable **Text titles** to FCPXML for Resolve’s stereo/multichannel linked-source export and Final Cut export. Video-only Resolve timelines can also use this path. Original source paths, channel mapping, clip cuts and full-source handles are preserved.
- Resolve’s discrete/mono XML routing, Premiere XML, AAF and audio-only timelines retain their established media representation and receive an **SRT sidecar**. This avoids altering audio routing to force title support. This is explained in the export dialog.
- In Resolve use **File > Import > Timeline** and select the `.fcpxml`. Add/relink the original source in the Media Pool if offline. Captions arrive as editable Text items on V2, not a native subtitle track. Do not also import the SRT unless replacing these titles: that would duplicate captions.
- For the sidecar path, import the media timeline first, then **File > Import > Subtitle** and place the SRT at the edited timeline start. SRT carries timing/text, not exact style or safe margins.

Verified Resolve title transfer: Russian/English text, explicit line breaks, font family/size, bold/italic, color, outline and positioned layout. **Underline, strikethrough and caption backgrounds are not claimed to transfer.** Shadow offsets and font metrics differ between engines. The export dialog calls out these limits. Install the same font in the finishing editor; choose burn-in when appearance must match exactly. Final Cut output uses the same interchange structure but has not been tested in Final Cut; Resolve is the acceptance target.

## Implementation and validation

`lib/captions.ts` projects timeline groups into source cues, subtracts media marks, and maps them to frame-rounded edited intervals. Caption settings remain separate from speech timestamps, groups and source media. An interval sweep combines overlapping speech; binary searches avoid scanning the full caption/cut list for each interval. `lib/caption-render.ts` shares wrapping and drawing between preview and PNG overlays. `lib/caption-burn.ts` writes a single image sequence with reused images for repeated text. `lib/caption-titles.ts` adds connected titles to existing asset clips, splitting titles at edit boundaries without replacing media metadata.

Validation on 2026-09-07: all 53 test files passed; browser/Electron type checks and production build passed. Desktop interaction checks covered grouped Russian captions, omitted filler text, safe-zone synchronization, saved style, Undo and actual video-frame bounds. A real MP4 burn-in was rendered and inspected. The production-exported FCPXML was imported in **DaVinci Resolve Studio 21.0.4.5** into an isolated test project: V1 retained two source clips, V2 contained two editable titles at frames 60–180 and 240–300, A1 remained stereo and linked, video/audio ranges matched, and the second source clip retained 420 frames of left handle. Resolve round-trip XML retained Unicode text, font size and title positions. No original user project was changed.

Reference: [Apple’s FCPXML title/text-style structure](https://developer.apple.com/library/archive/documentation/Miscellaneous/Conceptual/LegacyDTDsFinalCutPro/FCPXMLDTDv1.7/FCPXMLDTDv1.7.html). Compatibility claims above are based on actual Resolve imports, not DTD support alone.


Final 1.5.8 checks also passed: actual guide dragging and paired margins, one-step drag Undo, reopen, all BIUS controls, background styling, overflow warning/recovery and an 800×600 viewport. The final 29.97 fps MP4 used 30000/1001 fps with 1,211 frames; video duration was 40.407033 s and audio 40.407000 s. Pixel checks at frames 59/60, 179/180, 239/240 and 299/300 confirmed caption entry/exit at the expected boundaries. Local Windows x64/ARM64 installer built successfully; no GitHub push or release was performed for this update.
