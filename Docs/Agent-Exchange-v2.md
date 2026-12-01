# Agent exchange v2 and decision persistence

The external-agent handoff now supports source-time `mark`, caption-only `correct`,
word-ID `group`, and non-destructive `review` proposals. See the runnable JSON
shapes in [the bundled skill contract](../skills/rescript-edit/references/handoff-v2.md).
There is no embedded AI service or provider API.

`exportAgentPackage` exports version 2 from the current saved project snapshot.
Import continues to accept version 1 cut-only packages and rejects version changes,
snapshot/hash edits, invalid ranges, stale before text, duplicate decision IDs,
protected edits and unauthorized neutralization atomically. The original cached
snapshot remains authoritative, and every successful import creates an independent
project ID. Existing human edits, notes, captions and feedback are carried forward.

Decisions live on existing `ProjectMarker.decision` records, not in a second notes
store. Kind, status, reason/details/evidence, affected word IDs and exact caption
before/after data are durable. `Word.agentCorrectionId` links a correction to its
record; groups do not receive this badge. Review regions never enter manual cuts.
Existing manual-cut agent provenance is retained for legacy imports.

A correction changes text while retaining word IDs, source timestamps, audio and
phrase membership. Undo/reapply checks the expected current text, timestamps and
correction provenance before writing, so a later manual edit cannot be overwritten.
An `editLocked` decision must be explicitly unlocked first. It is an annotation
lock, separate from a region's `locked` KEEP protection. Legacy protected hints
remain valid. Human notes and legacy hints both supply context in annotated scope;
agent notes do not grant themselves editorial permission.

`decisionFeedback` is a project-level ledger keyed by decision ID. It is saved in
project payloads and included in subsequent exports but intentionally excluded from
edit-history snapshots. Thumbs/comments therefore survive decision undo, Ctrl+Z and
redo, and never apply/reject cuts. Legacy marker feedback migrates into this ledger
when the project opens, without modifying an immutable exported snapshot.

The existing native CLI remains available with revision/fingerprint checks and
independent draft publication. Its correction/mark decisions now carry review
provenance; `review` adds a non-cutting region. Use one editorial decision per batch.
The CLI inspect output includes the current general instructions and feedback.

Verification: `agent-proposals-v2-test.ts` covers grouping and preserved word timing,
protected review versus prohibited edits, atomic stale-result rejection, explicit
neutralization consent, stale correction undo, actual store undo/redo independent
of feedback, and disk save/load plus repeated v2 export/import. Legacy handoff,
CLI-editing, project-file, and agent-project suites remain required regression checks.
