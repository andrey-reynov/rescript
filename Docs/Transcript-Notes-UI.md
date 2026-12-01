# Transcript and Notes workspace

This update implements the approved compact transcript/notes presentation. It does
not introduce an AI provider, API connection, or automatic sending to an agent.

## Shared navigation and headings

The two main tabs are **Transcript** and **Notes**. Caption style remains a separate
dropdown. Add note appears on the right of the tabs only while Notes is open.
Legacy marker/agent navigation opens Notes; existing transcript selection and
scroll state remain mounted when switching tabs.

`EntryHeading` gives clips and notes the same number, title, source time and actions
layout. The source-time dropdown selects **below title** or **on the right**. This
is a local interface preference (`rescript:timing-layout`), shared by both tabs;
it is never an editorial project change and does not create an undo step. Narrow
panes wrap the right-hand time below the title to avoid colliding with actions.

## Transcript presentation

- Phrase groups use a thin bottom bracket with shallow upward end ticks. There is
  no gray phrase background or agent badge for grouping alone. A corrected word
  remains inside its phrase bracket. Wrapping repeats the bracket on each line;
  virtual row boundaries may also continue a long group on the next row.
- Individual words retain their IDs, source timestamps, selection, seeking,
  double-click correction, and existing range/group controls. Presentation does
  not merge transcript words or alter their timings.
- Red marks mean media exclusions, whether manual or agent-authored. Only agent
  exclusions show a small sparkle, outside the highlighted text at its upper-right.
- Green marks identify agent text corrections; audio remains unchanged. Yellow
  marks identify uncertainty/review intervals and do not cut video. Accessible
  labels and the decision dialog describe the meaning without relying on color.
- Colored ranges share geometry and normal foreground text. The sparkle opens
  the shared decision dialog; feedback and undo remain separate operations.
- An empty source interval is a full-panel-width **No speech** band, with source
  time and the same chronological sequence numbering as surrounding clip rows.
  A cut is red; an explicit uncertain review interval is yellow and retained.
  Unannotated silence never becomes an automatic deletion.

Speaker and continuous views remain available. Deletion visibility, editing,
import, speaker assignment, and bounded transcript virtualization are retained.
Review-only display boundaries do not become clip splits or edit history.

## Validation

`tests/transcript-decisions-test.ts` checks half-open source intervals, overlapping
cut/review precedence, rejected-cut filtering, silence review rows, and unchanged
source words and clip identities. Shared component lint and TypeScript checks
cover the UI integration. Native playback/Resolve acceptance remains separate.
