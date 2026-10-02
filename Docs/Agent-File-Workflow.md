# External-agent file workflow — first implementation

Status: local implementation in `1.5.9-agent.3`, verified with automated and isolated desktop tests. No publication or push authorized for this update.

This implements the creator-approved first workflow. It supersedes the older shared-marker concept for this UI. Existing external CLI tools remain available, but this file handoff deliberately accepts **media deletion proposals only**. Subtitle punctuation and text polishing are deferred in [PLAN.md](PLAN.md).

## Creator workflow

1. Open a completed project. Choose **Instructions for agent** in timeline tools, or the **AI** panel beside Transcript, Markers and Caption style.
2. Draw source-time instruction ranges; drag their headers to move them and their edge handles to resize. Empty clicks create point notes. The panel also offers Full video and precise start/end fields. Instructions for selected text use the selected words' full interval.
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
