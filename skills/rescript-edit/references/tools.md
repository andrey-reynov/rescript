# Local tool reference

Run from a checkout with dependencies installed:

```text
node --import tsx scripts/rescript-agent.ts COMMAND ...
```

Installed builds provide `resources/agent/rescript-agent.cjs` and the skill in `resources/agent/skills/rescript-edit`. In a checkout, use the bundled `electron-dist/rescript-agent.cjs` with Node 20 or later:

```text
node /path/to/rescript-agent.cjs COMMAND ...
```

All paths are explicit. Quote paths containing spaces using the host shell's quoting rules. Output is JSON with `ok` and `result`; failures use stderr and a nonzero exit. All ranges are original source seconds, not shortened playback time.

| Command | Arguments / result |
| --- | --- |
| `inspect` | `PROJECT` → identity, revision, SHA-256 fingerprint, markers, general instructions, decisionFeedback, groups and existing cuts. |
| `transcript` | `PROJECT START END [SEARCH]` → timed word IDs and edit flags, up to 1000 words; narrow the range if truncated. |
| `frame` | `PROJECT SECONDS OUTPUT.png` → one timestamped frame, max 1280 pixels wide. |
| `audio` | `PROJECT START END OUTPUT.wav` → up to 60 seconds from source audio stream 0, mono 16 kHz evidence. This does not remix project media. |
| `validate` | `PROJECT BATCH.json` → validate the whole batch without saving. |
| `draft` | `PROJECT DESTINATION EXPECTED_SHA256 [BATCH.json]` → new independent project, optionally with the validated batch. Destination must not exist. |
| `export` | `PROJECT OUTPUT FRAME_RATE` → Resolve timeline and SRT text in the `subtitles` result. Save that text as a sidecar when requested. The returned filename uses `.fcpxml` or `.xml` to match the actual format. Frame rate must match the source; use the app for styled title export. |

Frame/audio/export commands verify the source fingerprint and require FFmpeg on PATH, or `RESCRIPT_FFMPEG` pointing to its executable. Export also uses FFprobe from the same folder, PATH, or `RESCRIPT_FFPROBE`, to preserve the actual source layout and check frame rate. Evidence stays local. Each invocation requests only the selected evidence; the caller controls inspection budget. Cloud assistants need a separately configured local tool connection.

## Batch format

```json
{
  "expectedRevision": 3,
  "decision": {
    "id": "attempt-2-preparation-v1",
    "summary": "Shortened repeated preparation; kept the encounter",
    "details": "The inspected frames show continued action after commentary stops. Review the ending.",
    "evidence": ["source:42.0-56.0", "frame:48.0", "audio:46.0-52.0"]
  },
  "operations": [
    {"type": "mark", "start": 30, "end": 40},
    {"type": "hide-text", "wordIds": [12]},
    {"type": "note", "marker": {"id": "review-ending", "time": 50, "end": 56, "name": "Review ending", "description": "Action is unclear; kept in full."}}
  ]
}
```

Other operations:

```json
[
  {"type": "restore", "start": 30, "end": 40},
  {"type": "correct", "wordId": 21, "before": "original", "text": "Corrected.", "intent": "punctuation"},
  {"type": "show-text", "wordIds": [12]},
  {"type": "review", "start": 50, "end": 56},
  {"type": "group", "id": "phrase-1", "wordIds": [21, 22]},
  {"type": "revise-note", "id": "review-ending", "time": 50, "end": 58, "name": "Ending reviewed", "description": "Updated after creator feedback."}
]
```

Maximum 1000 operations per batch. Group IDs and marker IDs must be new; word IDs must exist. A failed operation rejects the complete batch. Agents can revise only their own unlocked annotations. A decision marker stores each batch summary/details/evidence. Corrections also retain exact before/after words and source times; the creator can undo them only while their current text/timing still matches. Use one editorial decision per batch for clear review. Review regions never add cuts; group-only batches never attach word AI badges. Both legacy protected hints and KEEP markers block edits. Annotation edit locks block revising notes. Its feedback and annotation history persist in the project.

Draft publication never overwrites an existing file and requires a filesystem supporting hard links. Revision 1 and a new project ID identify the independent output. Open the output in ReScript to register it in the project manager. No command updates the source project in place; close/save manual edits before inspection and choose the newest saved draft for continuation.

Point and region markers share one object: equal start/end is normalized to a point. Human region locks must be explicitly removed before collapsing a protected span. The UI displays markers on the time ruler, with single-row overlap counts; zoom clusters do not change saved source intervals.
