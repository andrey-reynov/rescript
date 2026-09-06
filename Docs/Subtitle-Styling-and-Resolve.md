# Future: styled subtitles and Resolve handoff

Status: design only. The user explicitly deferred implementation on 2026-09-06.

## Product workflow

Preview generated subtitles over the video, synchronized to the edited timeline. Let users choose text color, font/size, outline, shadow, background padding, and margins from the video edges. Distinguish screen-safe margins from padding inside a caption background. Preview coordinates must scale with the source frame, not the window size. Captions should appear only during their assigned intervals.

Keep caption text, phrase membership, source timing, edited timing and style separate. Editing captions must not silently cut media. Phrase regrouping, deletion edits and selected text timing changes must update exported cues predictably. Use final frame-rounded edit timing; test captions spanning cuts, fractional frame rates, empty captions, Russian text, and extended source handles.

## Export target

Prioritize DaVinci Resolve. Desired action: Export timeline > Include subtitles. Preserve the existing editable video/audio cuts and source relinking. Prefer editable caption/title items, with styling preserved where Resolve actually supports it. Do not claim native subtitle tracks and editable text titles are equivalent: expose the chosen representation clearly.

A timeline XML plus an SRT sidecar is a compatibility path, not proof of styled or one-step import. SRT cannot be relied on to carry exact font, shadow, outline or screen margins. FCPXML can describe styled titles, but the actual Resolve import must be tested; format support alone is insufficient. Do not describe subtitle XML and timeline XML as interchangeable.

If Resolve requires a preset, script or separate caption import, present a short export dialog explaining the exact required steps and what styling transfers. Do not provide a speculative workaround before validating it in Resolve. Check whether a supported styled subtitle format or destination-specific title export can preserve more styling before settling for manual recreation.

Burn-in is a separate rendered-video option. It preserves appearance but does not leave editable text. Keep the original media untouched. Missing fonts require an explicit substitution notice, not silent visual mismatch.

## Acceptance gates

- Styled preview matches export at different preview sizes and source aspect ratios.
- Resolve imports the cuts, linked audio, source references and synchronized captions.
- Verify color, outline, shadow, background padding and screen margins individually.
- Confirm captions can still be edited; verify behavior after NLE trimming and moving clips.
- Plain SRT fallback uses the same edited timing and clearly states style limitations.
- If a helper is required, its export instructions must be tested end to end.

Reference: [Resolve subtitle support](https://www.blackmagicdesign.com/products/davinciresolve/edit), [FCPXML styled text](https://developer.apple.com/documentation/professional-video-applications/text-style). These establish available primitives, not verified transfer of our future styles.
