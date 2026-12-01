# Agent-assisted editing workflow — working concept

Status: **concept for discussion, not a final design, implementation specification, scheduled roadmap item or authorization to build it.**

Recorded: 2026-09-07. This document captures the ideas discussed with the creator, including possible later extensions. Tool names, UI labels, defaults and architecture below are illustrative. Validate them against real recordings before committing to a design.

## Current implementation direction (2026-10-02)

The creator-approved first file workflow is described in [Agent-File-Workflow.md](Agent-File-Workflow.md). It uses a separate AI instruction layer, comment plus protection controls, explicit editing scope, and validated deletion proposals imported into an independent draft. This supersedes shared-marker and text-rewriting suggestions below for the first release. The broader document remains a concept, not a commitment to implement every extension.

## Purpose

Let an external agent, such as ChatGPT, Codex, Claude or another compatible assistant, work with a structured ReScript project to produce an editable first draft. The creator supplies the recording, editorial direction and optional annotations; the agent performs much of the searching, selection, rough cutting and caption cleanup. The creator reviews the draft in ReScript and hands finishing to Resolve or another NLE.

The intended result is a coherent, reviewable rough cut, not an automatically published final video. ReScript should remain focused on transcript-driven structural editing and useful NLE handoff, rather than becoming a complete Resolve replacement.

The practical goal is to reduce the time spent watching and manipulating a four-hour-plus VOD to reach a useful draft. Reliability, missed highlights and time needed to correct the draft matter more than simply producing a short export.

## External assistant integration, not built-in AI

The intended integration is a skill-style instruction package that teaches an external assistant how to use ReScript. The creator works with their chosen assistant; ReScript provides the editable project, annotations, evidence access and validated editing operations. ReScript does not host the editorial assistant or require a built-in AI chat, model provider or autonomous editing service. Existing transcription models are a separate application capability.

The instruction package should explain the project model, available operations, editorial workflow, protections, independent draft creation, review notes, feedback and continuation. Include examples and recovery guidance. Keep the core instructions provider-neutral, with optional adapters or packaging for assistants that use different skill/tool formats.

Instructions need a supported way to read and change projects; a skill alone does not grant filesystem or tool access. A documented CLI, MCP adapter or another supported interface can provide those operations, depending on the external assistant's environment. The exact interface and packaging remain conceptual. Access limitations should be explicit, rather than assuming every ChatGPT, Claude or other assistant session can use local tools.

References below to “the agent” or “an agent run” mean that external assistant using the instructions and available ReScript tools. The marker and review UI remains useful without an assistant connected.

## Why structured editing

ReScript already has useful building blocks: source-media references, timed words, phrase groups, deletion marks, clip names, markers, caption styling and saved project revisions. These provide a foundation, but they are not yet a complete agent editing API.

An agent could read compact project data and submit editing operations instead of controlling the desktop, seeking manually and clicking timeline tools. Original media can remain local. Transcription, frame extraction and rendering still require local processing; text and selected excerpts sent to an external agent would leave the local environment according to the chosen integration. Lower interaction overhead is a motivation, not a guaranteed cost or speed claim.

Edits remain reversible. Marking footage for deletion must retain the source and extendable handles. Removing a filler word from the written transcript is separate from cutting its audio/video. The creator can restore marked footage and correct the agent's decisions in the ordinary editor.

## Three complementary sources of context

| Source | What it contributes | Limits |
| --- | --- | --- |
| Audio and timed transcript | Commentary, intention, dialogue, reactions, explanations and relevant sound cues | Transcription can be wrong; speech may describe a plan that never happens. A transcript does not capture every sound. |
| Timestamped video frames | Evidence of locations, menus, encounters, visual outcomes, cutscenes and activity during silence | Sparse frames can miss fast events and cannot reliably explain every action or motion. |
| Creator input | Main idea, story, preferred pacing, importance, exceptions, protected regions and explanations of events | Annotation should be optional and focused; labeling an entire VOD would defeat the goal. |

The agent should combine these sources rather than treat any one as authoritative evidence of everything that happened.

Commentated gameplay is the initial target. The creator frequently announces actions, providing a useful guide to where the agent should inspect. Podcasts may permit more transcript-led editing, while still requiring conversational context and meaningful pauses. Gameplay without commentary needs stronger visual/audio inspection or creator annotations; transcript-based editing alone is insufficient. Source material could eventually include multiple clips as well as a single VOD, but multi-source assembly is a later consideration.

## Editorial brief and instruction layers

A model needs editorial guidance as well as tools. Avoid relying on one enormous, unstructured system prompt. The proposed layers are:

1. **Project brief:** purpose, main idea or story, audience, language, optional target duration and any particular deliverable requirements.
2. **Style profile:** pacing, humor, how much setup to preserve, treatment of silence, repetition, chronological order and freedom to rearrange material.
3. **Local instructions:** annotations for specific moments, source ranges or, potentially later, chapters.
4. **Application-enforced constraints:** protected ranges, locked edits, valid source bounds, synchronized media and safe revision handling.

Distinguish enforceable requirements from preferences. “Keep this in full” is a requirement. “Try to include this funny exchange” is a preference. If instructions conflict, explain the conflict instead of silently breaking a protection.

Example brief:

> Make an approximately 15–20 minute video about completing this challenge. Keep funny failures and the final success. Shorten repetitive preparation. Preserve enough setup to understand each attempt and keep chronological order.

## Editing styles and ordering

The initial concept uses chronological order because ReScript currently does not support reordering source segments. The agent can shorten and mark material for deletion within that limitation.

Possible later styles include:

- **Chronological story:** follow a specified goal, challenge or narrative through setup, attempts and outcome.
- **Mixed highlights:** rearrange independent moments for pacing and variety. Avoid placing every exciting moment in the first half or clustering all clips from the same map together unnecessarily.
- **Montage or other styles:** potentially allow more aggressive rearrangement when explicitly requested.
- **Regional or chapter styles:** apply a different approach to selected parts of the project while retaining an overall brief.

These styles are conceptual extensions, not implemented features. Even in a rearrangeable edit, preserve internal event coherence and avoid implying a false sequence of cause and effect.

Related regions could be linked explicitly: “this is the joke's setup; the payoff happens 20 minutes later.” Bringing those parts together may only require cutting intervening footage; actually moving a clip remains future work.

## Shared marker lane: instructions, bookmarks and agent notes

The agreed conceptual direction is one shared marker system for the creator and the agent. It must be useful for ordinary manual editing even when no agent is connected. Existing point markers would be extended with region markers; a separate agent-only notes lane is no longer the preferred direction.

### Placement and interaction

Place the marker lane between the time ruler and the timed text blocks above the waveform. It follows the same horizontal time scale and scrolling/zoom as the timeline, with a subtle light-blue background.

```text
Time ruler       0:10             0:20              0:30
Marker lane      ◆ Note          ╭─ Locked region ─╮
Text blocks      [Words…]        │ [Phrase…]       │
Waveform         …               │ …               │
```

Click and drag inside this lane to create a region. The proposed appearance is yellow with slightly rounded top corners. Its filled area stays inside the marker lane; only its start/end boundary lines extend down through the text and waveform areas. These lines indicate annotation boundaries, not media cuts.

Markers use source timestamps and can snap to words or other relevant timeline boundaries. Moving or resizing a marker changes its annotation range only: it must not move words, trim media, create deletion marks or otherwise change the edit. Annotations should survive caption corrections, retranscription and draft changes.

- **Point marker:** a bookmark or instruction attached to a single moment.
- **Region marker:** a named, described source-time range, including ranges without speech.

Clicking either opens its details. Regions also expose their start, end, duration and protection control. Names and descriptions provide instructions or context for both a human editor and the agent. The creator should only need to annotate a few important moments; the agent still searches independently.

For overlapping regions, the current proposal is compact stacked rows within the marker lane. Show downward boundary lines for the selected region to avoid clutter. Exact lane height, selection and overlap behavior still need a mockup and validation.

### Region protection

A region can be locked or unlocked by the creator. **Lock means preserve the current edit in that range**, including existing deletion marks and timing; it does not restore footage already marked for deletion. The agent must also preserve the locked region's boundaries and instructions. The human remains able to unlock and edit it.

“Keep in full” is a separate possible later instruction: include the complete source range. Do not silently treat it as equivalent to locking an existing edit. ReScript should enforce protections, rather than relying only on the agent's judgment. Conflicting instructions or edits crossing a protected boundary require explicit handling.

Possible additional region intents remain conceptual:

| Intent | Proposed meaning |
| --- | --- |
| Keep in full | Include the complete source range; distinct from locking the current edit. |
| Condense | Shorten while preserving important action and context. |
| Context only | Use to understand the recording; inclusion is not required. |
| Prefer inclusion | A soft preference to retain a moment when it fits the brief. |
| Custom instruction | Free text such as “keep the approach and the kill, shorten most of the waiting.” |

## Independent draft projects

Starting an agent edit creates an independent project copy and leaves the original unchanged. An illustrative name is `Project name — Draft 01`; the exact suffix is undecided. This is a separate editable project, not merely a revision inside the original project.

The projects can reference the same original source media without duplicating a large VOD. Their edits, annotations and saves remain independent: changing one project must not update the other. Keep any origin information as provenance, not as a live synchronization link.

To continue, the creator chooses the draft to work on. The agent reads that draft's latest edits, markers and feedback. Requesting an alternative draft creates another independent copy. Normal snapshots and revision checks still apply within each project.

## Proposed algorithm

```mermaid
flowchart TD
    A[Import and save recording] --> B[Prepare timed transcript and source index]
    U[Creator brief, style and annotations] --> C[Build recording overview]
    B --> C
    F[Sparse timestamped frames] --> C
    C --> D[Find candidate sequences and relationships]
    D --> E{Enough evidence?}
    E -->|No, budget remains| G[Request nearby frames or audio]
    G --> E
    E -->|Still uncertain or budget exhausted| I[Preserve sequence and add review note]
    E -->|Yes| H[Propose retained ranges and deletion marks]
    I --> H
    H --> J[Assemble coherent draft toward optional duration target]
    J --> K[Clean selected transcript and group captions]
    K --> L[Validate protections, sync and revision]
    L --> M[Save separate draft with decisions and notes]
    M --> N[Creator reviews in ReScript]
    N -->|Feedback and requested revisions| H
    N -->|Ready for finishing| O[Export to Resolve or another NLE]
```

### 1. Prepare the project

Import media, transcribe and save locally. Index source timestamps, existing groups, cuts, annotations and media references. Provide frames on demand or from a cache. The exact preparation strategy remains open; extracting every possible frame before editing should not be a prerequisite.

### 2. Understand the recording

Build an overview of topics, introduction, preparation, attempts, matches, outcomes, downtime and closing remarks. These labels are hypotheses, not final editing decisions. Connect commentary to likely events and inspect visual/audio evidence when needed.

### 3. Identify complete sequences

Consider setup, action and outcome together. Commentary can precede, accompany or follow an event:

| Commentary | Editing implication |
| --- | --- |
| “I'm going to try jumping across this.” | Retain the setup and enough subsequent footage to see the attempt. |
| “There's someone behind that door.” | Consider retaining the explanation and encounter that follows. |
| “How did I miss that?” | Inspect and potentially retain footage before the reaction. |
| “Anyway, that didn't work.” | Connect the outcome with enough earlier context to understand the failure. |

Silence is not a deletion instruction. A quiet interval may contain the entire payoff, a tense wait, a fight, a cutscene or an important visual action. Conversely, continuous speech does not automatically make a passage worth retaining.

Straightforward introductory commentary may need mostly transcript-led edits. Gameplay encounters should receive additional inspection when the visual action determines their value. Preserve cutscene dialogue or other necessary context rather than assuming that absence of creator speech means inactivity.

### 4. Inspect selectively

Use a sparse overview first, then request evidence around candidates, unexplained speech gaps, reactions and uncertain boundaries. An illustrative request is “show 42:10–42:40 at one frame per second with the surrounding transcript.” A quick event might justify a follow-up at four frames per second for a much shorter interval.

Four hours at 1 FPS produces 14,400 frames. Making those frames available locally is different from sending them all to a model. Generate/cache frames from the original media file and retrieve only what is needed. Timestamped contact sheets or image sequences are possible presentation options.

Sampling rate and image resolution should be adjustable. One FPS is a useful candidate setting, not a guarantee that the agent can identify the outcome of a fast action. Request denser frames, relevant audio or a short video excerpt where the integration supports it. A static frame should not be treated as proof of motion, intention or a complete event.

### 5. Judge relevance and assemble a draft

For each sequence consider relevance to the brief, setup/payoff, novelty versus repetition, visual/audio evidence, relationships to other sequences and uncertainty. Preserve surrounding footage where it is needed for comprehension. Produce retained ranges and reversible deletion marks; keep the initial draft chronological.

### 6. Clean captions separately

Correct clear transcription mistakes and group phrases for the selected material. Verify uncertain words, names or slang against audio where possible; otherwise retain or flag the wording instead of inventing it. Transcript-only removal of fillers must remain separate from cutting media.

Categorization, rough cutting and caption cleanup form one overall workflow but should be independently rerunnable: “redo captions, keep my cuts” or “shorten preparation, preserve these clips.”

### 7. Validate and save

Validate source bounds, synchronization, protected regions, locked edits, expected project revision and exportable timing. Save the independent draft project with the brief, changes, decision summaries and unresolved questions, using its own revision history. Do not overwrite newer manual work. Preserve source handles and the ability to inspect or restore marked footage.

## Duration and inspection budgets

Target duration is optional and normally advisory. Do not pad five minutes of strong content to reach a requested 20 minutes. Do not destroy necessary setup or outcomes solely to force 35 minutes of worthwhile material into 20. Explain substantial deviations and offer optional cuts with estimated time savings.

A stricter duration could be an explicit future option, but should not silently override protected material. What to do when constraints cannot all be met needs a clear conflict report.

Inspection should have a bounded effort budget so the agent does not investigate indefinitely. The controls might involve frames, excerpts, time or tool usage; their exact units are undecided. If evidence remains insufficient, preserve the candidate sequence and mark it for manual review.

Use qualitative confidence/uncertainty initially rather than unsupported precise probabilities. Evidence and reasoning should determine when to inspect more, retain extra context or flag a decision. Numerical confidence scores would need evaluation against actual editing results before becoming meaningful.

## Agent notes and review

The creator reviews the normal, playable ReScript project. Marked-for-deletion footage remains available, so reviewing includes playing retained material, inspecting exclusions and adjusting boundaries.

Agent notes use the shared point/region marker lane described above. The agent can create notes and revise its own commentary or region timing within the permitted scope. Keep creator-authored instructions intact and identify who created each annotation. Notes remain separate from spoken captions, media edits and normal exports. Optional temporary preview notes and a review queue remain possible later additions.

Suggested note types:

- **Review:** “The encounter's ending is unclear; this full sequence was retained.”
- **Boundary suggestion:** “Consider cutting before this point” or “extend earlier to include the setup.”
- **Optional cut:** “Removing this repetition would save 45 seconds.”
- **Finishing suggestion:** “Consider a zoom or animation on this reaction” or “add an explanation here.”
- **Related moment / arrangement suggestion:** “The payoff is in this other clip” or, for later reorder workflows, “place clip 25 here.”
- **Caption uncertainty:** “This may be a player name; original wording retained.”

References should use stable clip/region identities and source timestamps, even if displayed clip numbers change. Suggestions for zooms, animation, rearrangement or other finishing do not imply those effects will be executed automatically.

### Decision summaries and feedback

Agent-generated notes show a short or medium-length human-readable summary of the decision and what needs review. For example:

> Kept the complete encounter. Commentary stops but action continues; please check the ending.
>
> Thumbs up · Thumbs down · Add feedback · More details

Thumbs-up/down and a creator comment attach to the decision, allowing the creator to explain what worked or should change. Thumbs down records feedback; it does not silently undo an edit. Thumbs up records approval; it does not automatically lock the region. Locking remains an explicit action.

“More details” is collapsed by default but readable by the creator. Store structured decision details: evidence inspected, source timestamps, uncertainty, operations applied and useful instructions for continuation. This is an inspectable working record, not a requirement to expose or persist the model's private internal chain-of-thought.

Retain stable decision identities, authorship and feedback when a decision is revised. A later agent run should see the earlier decision, the creator's response and subsequent changes without overwriting creator comments. A numerical score remains an optional future extension; the current direction is thumbs and comments.

## Style references and learning from feedback

The first version can use a written style description. Possible later references include descriptions, links, the creator's previous videos and annotated example projects. Where supported and permitted, an agent could research references or inspect example material; a link alone does not guarantee access to its audiovisual content.

One proposed reference workflow is to transcribe and annotate roughly five to ten example videos: identify strong/weak moments, groups, ranges, pacing and reasons why edits work. Distill these into a reusable, creator-editable style profile. Five to ten is an exploratory idea, not an established requirement or guarantee.

Retained reference material could emphasize transcripts, ranges, markers and explanations instead of requiring the original videos indefinitely. However, transcripts cannot fully describe visual cuts, zooms, transitions, reaction timing or sound design. Preserve explicit descriptions and, where useful and permitted, selected visual/audio examples for those aspects.

Use owned or appropriately permitted reference material for early experiments. Acquiring third-party reference videos, including any downloading workflow, needs separate decisions about access, permissions and platform terms. This concept does not authorize downloads or make a blanket legal claim about them.

Finished examples show what a creator kept, but not necessarily what was excluded. The creator's own source recordings paired with reviewed edits could offer particularly useful examples of those decisions.

If no external references exist, the creator's accepted drafts, rejected decisions and corrections can gradually form a reference set. This would initially update a readable preference profile or retrieved examples, not retrain the underlying model or guarantee automatic improvement.

Distinguish **fix this edit** from **remember this preference**. A single correction should not automatically become a permanent rule. Preferences should have a visible scope—this region, this project, this style or future projects—and be inspectable, editable and reversible. Newer explicit instructions take precedence over inferred taste.

## Agent interface and continuation

Proposed implementation direction, still subject to design: expose a local command-line interface backed by the same validated editing logic as the app. A later MCP adapter could offer equivalent operations to compatible agents. An HTTP API is another possible transport, not a decided requirement. Integration depends on what the chosen agent environment can access.

Illustrative operations:

| Operation | Purpose |
| --- | --- |
| Read/search project transcript | Retrieve timed text, groups, names and surrounding context. |
| Read brief and annotations | Retrieve style, instructions, locks and related regions. |
| Inspect range / get frame | Retrieve timestamped visual context from original media. |
| Get nearby audio | Verify wording, reactions or sound cues. |
| Propose/apply edit operations | Mark/unmark footage, correct/remove written text and group/name clips. |
| Add agent note | Record uncertainty, rationale or a finishing suggestion. |
| Validate/save draft | Apply changes against an expected revision and preserve history. |
| Export timeline | Hand the reviewed draft to the finishing editor. |

Prefer validated editing commands over unrestricted rewriting of project internals. A proposed-edit preview, batched application, revision checks and a change log would make results concrete and reviewable. Exact schemas, authorization boundaries, job handling and transaction behavior remain open.

For “save a project and tell the agent to continue,” persist the brief, style version, source identities, protections, decisions, review notes and feedback. A later run should read the chosen independent draft's current revision and requested scope, respect approval feedback, enforce explicit locks and avoid replaying stale edits. Approval and locking remain distinct; feedback alone does not authorize an automatic revision. The app should remain the authority for project validity and protections.

## Suggested first experiment

Use one representative commentated recording, a short written brief, optional duration guidance and a few creator markers. Keep edits chronological. Allow targeted frame/audio inspection, create a separate rough-cut draft, correct clear caption errors and leave uncertainty notes. The shared marker-lane interaction should be discussed and mocked up before implementation. If region markers are not yet available for an experiment, a simple source-range instruction representation can test the editing concept first.

Review whether the draft preserves the story, misses valuable moments, removes necessary context, miscorrects words or creates excessive review work. Compare review/correction time against manual editing. Measure inspection effort and cost rather than assuming structured access will always be cheaper.

Only then expand rules, style profiles, regional annotations, reference libraries or reordering. The concept should evolve from observed failures on real VODs rather than accumulating speculative rules before the first trial.

## Open design questions

- Agent access mechanism, supported environments and what evidence may leave the local machine.
- Stable identities across retranscription, correction, splitting and eventual multi-source/reordered timelines.
- Detailed enforcement at locked boundaries, conflicting instructions, and overlapping region layout/selection.
- Frame sampling, resolution, cache limits, audio selection and inspection-budget units.
- Criteria for sequence boundaries, worthwhile content and adequately supported decisions.
- Source-to-draft mapping for notes, suggested insertions and later arrangement changes.
- Marker detail-panel layout, feedback history, and how local corrections become scoped preferences only when intended.
- Reference acquisition, representation and evaluation of whether profiles improve drafts.
- Reliability for long projects: checkpoints, resume, interrupted runs and concurrent manual edits.
- Which measured results justify proceeding beyond the first experiment.

All of the above remains a **working concept**. It records a direction and possible mechanisms, not a promise of autonomous editorial quality or a finalized implementation plan.


## Visual evidence implementation

The first visual package is described in [Agent File Workflow](Agent-File-Workflow.md#visual-context-export--159-agent5). The broader editorial workflow remains a concept to refine through creator review. Sparse image access adds visual context; sound-event recognition and subtitle rewriting remain future work.
