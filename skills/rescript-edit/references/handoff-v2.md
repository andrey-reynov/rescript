# File handoff v2

For an exported `.rescript-ai` or agent folder, edit **only** `proposals` and
`responseNotes`. Return the complete file with its original snapshot, package ID,
version and hash. Never create a native project by manually rewriting its snapshot.

Read the current brief, all creator notes and legacy hints, hard protections,
existing manual edits, previous decisions and `snapshot.data.decisionFeedback`.
Notes describe approximate context. An explicitly selected `annotated` scope still
limits edits to the union of commented creator regions; `whole` permits the general
brief elsewhere. KEEP protection wins. An annotation's `editLocked` flag locks the
note itself, not its video range. Agent review notes do not authorize new cuts.

Use original source seconds and existing word IDs. Every proposal needs a unique
`id`, `type`, non-empty `reason`, and optional `details`/`evidence` string arrays.
Examples below are structural examples, not timings or text to reuse blindly:

```json
[
  {"id":"cut-1","type":"mark","start":20,"end":22,"reason":"Repeated setup","evidence":["word:42"]},
  {"id":"caption-1","type":"correct","changes":[{"wordId":42,"before":"hello","after":"Hello,"},{"wordId":43,"before":"world","after":"world."}],"intent":"punctuation","reason":"Sentence punctuation"},
  {"id":"phrase-1","type":"group","wordIds":[42,43],"reason":"One readable subtitle phrase"},
  {"id":"review-1","type":"review","start":30,"end":35,"reason":"Uncertain silent action; retain for review","evidence":["frames/frame-000030.jpg"]}
]
```

- `mark` adds a reversible media exclusion, preserving original source handles.
- `correct` replaces written text only. Each `before` must exactly match the current
  exported word. IDs, audio, timings, deletion state and phrase membership remain.
  Empty replacement is rejected; this is not a transcript-removal shortcut.
- `group` groups consecutive retained words within one clip. It does not alter
  text, timing or audio, and does not add an AI badge to the phrase.
- `review` creates a yellow uncertainty note, including inside protected footage.
  It never cuts media or implies permission to edit that footage.

Correction intent is `spelling`, `punctuation` or `neutralization`. Neutral wording
is forbidden unless the creator has saved `allowNeutralization: true` in their
instructions. Preserve meaning, style and uncertainty; do not disguise semantic
rewriting as spelling. A model's claim of permission does not change this flag.

Validation is atomic: one invalid proposal rejects the result, without partially
applying the other proposals. Snapshot edits and duplicate/replayed decision IDs
are rejected. Import creates a new independent project, never overwriting the
source or a later manually edited original.

The creator can undo a decision and separately leave thumbs/comments. Feedback
alone never changes text, cuts or locks. Correction undo refuses to overwrite later
manual edits. On continuation, export the latest manually reviewed project and read
its new snapshot/feedback rather than recycling an earlier response. Evidence
should describe inspected media and useful context, not private chain-of-thought.
