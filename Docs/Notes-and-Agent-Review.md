# Notes and external agent review

## Notes workspace

Transcript and Notes share a source-time heading and the interface preference for
time below the title or on its right. Notes replaces separate Markers/AI panels.
Existing project markers and legacy agent hints appear together chronologically;
legacy records are adapted for display, not duplicated into a second collection.
The project brief is editable at the top. New annotations use the note/marker model.

Each row shows sequence, title, source time/range and plain description. Hover or
keyboard focus reveals actions in this order: decision sparkles (only when a real
agent decision exists), annotation editing lock, and the menu. The fade is 150 ms;
reduced motion disables the animation and touch controls remain visible.

The editing lock protects the annotation's name, text, timing and deletion. It is
separate from **KEEP**, which protects underlying video against agent cuts. KEEP
is available for regions in the note menu. Neither lock is inferred from the other.
Edit note uses explicit Save/Cancel and Escape; source bounds and protected-point
conversion use existing validation. Annotation history remains accessible.

The outer Notes header owns Add note. Legacy show-ai/show-markers entry points and
addAgentHint/selectAgentItem callers route to Notes and shared decision review.
Notes are context; their rough bounds do not silently become editing restrictions.
Explicit export scope remains visible and preserves an existing project's choice.

## Decision review

A shared native dialog opens from note or transcript sparkles. It presents the
operation, source range and short reason. Text corrections show Before/After while
retaining original audio. More details reveals evidence, annotation history and
previous feedback. Review-only decisions never imply video deletion.

Thumbs up/down and optional comments save feedback for the next export. They do
not accept, reject or undo edits. Undo this decision is a separate command using
the backend's provenance-aware operation; conflicts with subsequent manual edits
are reported instead of silently overwritten. Feedback is retained independently
of undo history. Legacy cut proposal IDs remain reviewable.

## File handoff

The visible **Review with agent…** control beside Export and the project-menu item
open the same dedicated export dialog. No embedded model or remote API runs here.
The dialog exports the current montage, notes, project brief, decision provenance
and feedback through the existing desktop file handoff. Save is flushed first.

Frame coverage and editing scope are separate controls. Optional visual context
retains size estimation, pause/resume and folder reveal. A resumed visual export
uses its saved snapshot; estimate again to include current changes. Text-only
export writes a fresh AI package. Give the exported file/folder to an external
agent and import its returned project to inspect the proposed result.

Validation for this update: renderer TypeScript and scoped ESLint passed. In an
isolated Electron project, both legacy hints and new notes were visible; Add note
opened editing, Save persisted the title, and the 300px panel had no horizontal
overflow. The correction dialog displayed Before/After, saved feedback and retained
that feedback after undoing the correction. KEEP remained enabled when annotation
editing was locked. Both the top control and project menu opened the same export
dialog. These UI checks did not contact an external agent or publish files.

Generated mark/correct/group decision records remain in project metadata for review,
but do not create duplicate Notes rows. Their decisions open from transcript edit
indicators; review-only requests and actual legacy annotations remain in Notes.
