# External-agent file workflow — first implementation

Status: local implementation in `1.5.9-agent.3`, verified with automated and isolated desktop tests. No publication or push authorized for this update.

This implements the creator-approved first workflow. It supersedes the older shared-marker concept for this UI. Existing external CLI tools remain available, but this file handoff deliberately accepts **media deletion proposals only**. Subtitle punctuation and text polishing are deferred in [PLAN.md](PLAN.md).

## Creator workflow

1. Open a completed project. Choose **Instructions for agent** in timeline tools, or the **AI** panel beside Transcript, Markers and Caption style.
2. Select a source-time range, then choose Add instruction from the context menu or timeline tools. Drag existing instruction headers to move them and edge handles to resize. Empty clicks seek, never create instructions. Without a selection, the command creates a point note at the context-click location or playhead. The panel offers precise start/end fields; the general brief covers the whole video without a Full video button.
3. Add custom comments and optionally **Protect from changes**. Protection requires a nonzero region. Instructions are separate from human markers and deletion marks; annotation mode dims and blocks those timeline controls. Disabling the mode does not change edits.
4. Set the general brief and scope: **Only regions with instructions** (default) or **Entire project**. In limited scope, only ranges with nonempty comments authorize cuts. Point notes provide context but do not authorize surrounding footage. Protection wins over comments; region comments override the general brief. Preserve uncertain/conflicting footage.
5. Choose **Export to AI…** in the top project menu. The AI panel contains the export settings and **Export AI package…** action.
6. Give the resulting `.rescript-ai` JSON file to the external agent. No built-in model/provider, API, chat, or account is required by this workflow.
7. In Project Manager choose **Import AI project…**, select the returned file and open the newly created independent draft. Missing source media uses the normal relink flow.
8. Review ✨ regions through the AI panel. Pending and accepted marks affect the cut preview when skipping marked ranges, and affect exports. Accept records review; Reject disables that proposal's marks. Reaccept is supported. Source media and transcript text remain intact. Export to Resolve through the existing export flow.

## Package and validation

A single JSON package includes format/version, package ID, source snapshot/hash, entry-point instructions, a readable utterance transcript, a `proposals` array and `responseNotes`. The snapshot contains source-time word IDs, groups, existing edits, human markers and separate agent instructions. Media bytes are not embedded. Paths alone do not give a remote agent access to video; absence of speech must not be treated as proof of inactivity.

The agent changes only proposals and responseNotes. Each proposal has a unique ID, `type: "mark"`, original source start/end, a reason, optional details and evidence references. It cannot restore manual cuts or rewrite words through this format. Empty proposals are valid when nothing can safely be cut.

Export stores an authoritative snapshot in the application's local `agent-exports` cache. Import checks the returned snapshot against that copy and applies operations to that exact exported version, never to a possibly changed current project. A new project ID is generated on every successful import. Later edits to either project do not propagate to the other; only source media may be shared.

**Current portability limit:** import the result on the computer/profile that exported the package. A missing local export snapshot is reported rather than trusting a modified returned snapshot. Cross-computer transfer of the trusted original is future work.

Validation is atomic: malformed/duplicate proposals, unsupported actions, invalid source ranges, out-of-scope marks and protected intersections fail before creating a project. Existing locked human marker ranges are also respected for compatibility.

## Review and edit representation

Each agent cut stores proposal provenance and pending/accepted/rejected state independently of human marks. Playback/export uses the union of active marks. Rejecting a proposal cannot remove overlapping human cuts or deleted-word marks. Human additions do not merge away agent provenance. Rejected proposals remain available for review. Normal manual restoration can reject or trim an agent mark; subsequent explicit acceptance applies to its remaining stored ranges.

Agent ranges use exact boundaries when composing the final cut union. The ordinary near-adjacent merge tolerance must not silently remove a short protected gap between proposals. Source text, timing and phrase groups are unchanged by handoff import.

Instructions and review changes participate in Undo/Redo and autosave. AI mode and current selection are transient UI state.

## Verification

- Automated contract tests: safe rejection over human cuts, exact protected gaps, atomic protection/scope failures, invalid actions and ranges, provenance retention, independent import and changed-snapshot rejection.
- Existing regression suite, renderer/Electron type checks and lint.
- Isolated desktop sample: export entry point, mode toggle, region drawing, autosave, nested ranges, review controls, Undo/Redo and reopen.
- Deterministic fixtures test transport and behavior; editorial quality with a real external agent remains a creator test after delivery.

### Recorded local results

- 58 test files passed, no skipped suites; renderer and Electron type checks passed. Lint: no errors, two existing warnings (project-card image and transcript virtualization).
- Real desktop UI/IPC export and import used deterministic file-dialog destinations and a test-only proposal, not an external editorial agent. The imported draft had a different project ID, an active sparkle-marked cut, and unchanged source words. Reject and Accept persisted correctly; the source project received no agent cut.
- Drawing a region inside a Full video instruction worked. Undo removed only the new instruction, Redo restored it, and protection persisted. Human edits and markers were unchanged.
- Live rendering found and fixed duplicate input keys; AI-panel review controls no longer inherit the transcript's bottom fade.

- Final packaged desktop smoke test passed (`app://localhost/`): Import AI project is present, imported draft reopens with three saved instructions and an accepted ✨ cut, export/import bridge is available, and review controls are unobscured. Proposal review Undo/Redo and reopen were also verified in the development build.
- Local Windows installer: `dist/Rescript-Agent-Setup.exe` (x64 and ARM64), application package version `1.5.9-agent.3`. No publish, merge or push performed.


## Navigation correction — 1.5.9-agent.4

Normal and AI modes share timeline navigation. A short left click seeks. Dragging empty waveform selects; dragging inside an existing selection moves it without changing duration, and edge dragging resizes. A short click inside retains the selection while seeking. The selection remains bright and usable across mode switches. Dragging the time ruler or playhead handle seeks. Right click opens context without seeking.

Add marker and Add instruction are explicit commands in both timeline context and toolbar menus. They consume the selected source range; no selection means a point at the context location or playhead. Creating an instruction opens the AI panel and focuses its comment. Human marker and AI hint clicks seek to their start; dragging annotations is not a click. AI mode retains protection against editing existing human markers/cuts.

Manual scrolling suspends automatic playhead following, including during playback. Go to playhead reveals the current time and resumes following. The Full video shortcut was removed; existing full-video instructions are retained on load.

Verification: renderer types and changed-file lint passed; focused annotation/timeline tests passed. Desktop pointer tests verified seek versus range gestures, selection movement/resizing, right-click invariance, selection retention across modes, direct playhead dragging, explicit creation with comment focus, persisted source ranges, AI comment seeking, and unchanged scroll position across playback ticks after a manual pan.

Additional verification for this correction: Add marker consumed an AI-mode selection and saved its start/end; left-clicking that human region sought to its start, while right-click left playback time unchanged. The final packaged app reopened four saved AI instructions, allowed ruler scrubbing in AI mode without creating new instructions, and had no Full video button. Local installer rebuilt for 1.5.9-agent.4; no publication.


## Visual context export — 1.5.9-agent.5

Export to AI opens the Agent panel. Include visual context enables a folder package:
`START_HERE.md`, `project.rescript-ai`, `media-index.json`, `frames/*.jpg` and
`overviews/*.jpg`. The source recording is referenced, not copied. Text-only export
remains available by clearing Include visual context. The folder can be archived
manually for transport; there is no built-in cloud upload or AI service.

Choose 1/2/5/10-second sampling, 720p (fits within 1280×720 without upscaling) or
original resolution, and eligible footage or the entire recording. Eligible coverage
excludes active deletion marks and protected regions; optionally include one context
frame per minute of protected footage, excluding existing cuts. Whole-recording
coverage changes image inclusion only, never editing permissions. Frames outside
annotated editing scope can provide context but do not authorize cuts there.

Estimate export size samples up to twelve actual JPEGs spread across the selected
footage. Its displayed range is an estimate, not a disk-space guarantee; metadata and
overview allowance are included. Export folder prompts for a parent directory and
creates a uniquely named child. Overview sheets contain up to twelve labelled images,
normally sampled every ten seconds; protected previews are labelled explicitly.
All timestamps refer to the original source. Seeking samples the frame covering that
timestamp, subject to the source frame rate (not a newly synthesized exact-time frame).

Preparation runs in a dedicated hidden Electron renderer using the app's video
decoder and JPEG canvas encoding, without downloading models or requiring external
FFmpeg. Background throttling is disabled and an application-suspension blocker is
held while processing. Actual operating-system suspend/hibernate cannot process
frames; checkpoints permit continuation after restart. Unsupported video codecs or
decode timeouts stop with a visible error; users can relink compatible source media.

Cancel preparation retains finished files. Resume saved export uses its immutable
export snapshot and settings. To include new project edits/settings, estimate again.
Per-image receipts are saved under the app profile's visual-exports directory;
resume verifies saved JPEG checksums and regenerates missing/corrupt assets. Existing
agent proposals in the output project file are never overwritten on resume. Keep the
output folder at its chosen location until completion. A preparation failure leaves
`media-index.json.complete` false; the agent must not treat missing images as evidence.

The agent reads brief/transcript first, reviews overview sheets for important passages
and long speech gaps, and opens detailed images only as needed (initially around ±20
seconds, expanding when necessary). Region comments are approximate context; locked
ranges and explicit editing scope remain hard constraints. Overlapping comments are
considered together. It distinguishes user descriptions, transcript and inspected
images; unclear events remain for human review. It returns only the updated
`project.rescript-ai`, changing proposals/responseNotes. Import AI project creates an
independent draft through the existing snapshot/protection validator on the exporting
computer. No JPEGs need to be returned.

This remains a draft-editing concept and first implementation, not a replacement for
Resolve or a guarantee of editorial quality. Future work: on-demand audio/video
excerpts, environmental sound evidence and subtitle punctuation/text polish.


### Verification of 1.5.9-agent.5

- All 59 regression test files passed without skipped suites. Renderer and Electron
  type checks passed. Full lint has zero errors and two pre-existing warnings.
- Five dedicated visual-export tests cover cut/protection filtering, rejected cuts,
  sparse protected previews, whole-source coverage, sample estimates, empty coverage,
  source-time indexing for eight hours, interrupted checkpoints, same-process and
  restart corruption recovery, unchanged agent response files, independent import and
  protection enforcement. The eight-hour check is an indexing test, not an eight-hour
  real-video export benchmark.
- Real development and packaged Electron workers decoded the 42.4-second sample
  recording into JPEGs and a labelled overview sheet. Its burned-in timecode matched
  source-time labels (within source-frame precision). Default coverage produced 35
  frames; whole-recording coverage every two seconds produced 22 frames.
- Packaged `app://localhost/` export was paused, the process restarted, and resumed
  while the main window was minimized. All twelve completed images retained their
  original modification times; the remaining frames and overview completed.
- Importing a synthetic response from the visual package created a new project with
  a pending agent cut at 9–10 seconds, unchanged words and an unchanged original
  project. Real user VODs were not edited. External editorial quality and physical
  system-sleep behavior were not claimed as tested.
- Provider-neutral package instructions and the updated rescript-edit skill were
  reviewed; the skill validator passed. The installable x64/ARM64 Windows package was
  built locally; runtime smoke checks ran on x64. No push, merge or publication.

## Background processing recovery — 1.5.9-agent.6

Project Manager shows the active audio/transcription job, its latest progress, and Stop processing. Stop releases the worker and preserves completed checkpoints; a stale Stop action cannot cancel a different project. Valid jobs still continue when returning to Project Manager.

The worker checks that its project file still exists approximately once per second and before starting competing work. A missing project releases the worker without recreating the deleted project. Worker IPC failures, renderer crashes and failed worker-page loads release ownership before attempting to persist an error, so missing files or failed writes cannot leave a permanent processing lock. Error handling is scoped to the owning worker.

Validation: all 60 regression test files passed; renderer/Electron type checks and changed-file lint passed. Dedicated lifecycle tests cover deletion, explicit Stop, failed status persistence, renderer crash, load failure and starting the next project. A packaged x64 UI check used an isolated worker held before decoding: the Project Manager Stop button paused it, moving the fixture project out of its path automatically cleared it, and another project started successfully. The local installer includes x64 and ARM64; the user's running app and project files were not modified. Missing library entries remain available for recovery. Shared media-cache reuse for AI imports is separate work.
