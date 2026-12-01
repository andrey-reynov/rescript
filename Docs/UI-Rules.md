# UI rules

## Caption controls (Plan 2)

Use the shared Preview options action menu and regular buttons for caption styling. Keep safe-zone guide visibility separate from caption visibility. Font controls belong in the Transcript/Markers panel, with a return action that restores the prior view. Margin fields use frame percentages; font/effect sizes use 1080p-relative units. Export must identify editable Text titles versus SRT fallback and explain styling losses before the user exports.

## Selection dropdowns

Use `components/Dropdown.tsx` for value selection, not native select elements or a new custom popup. The closed control and popup fill the available container width. Keep the caption above the control; use the shared rounded border, spacing, colors, hover/focus, and disabled states. Options can include icons, small descriptions, and right-aligned metadata or real shortcut badges. Keyboard navigation, Escape, and focus return must work.

Use `ModelPicker` for transcription models. Group **Downloaded** models first, then a divider and **Not downloaded** models. Use caption styling for group headings. Show size only for missing models; retain Experimental metadata and language descriptions. Never add per-row Downloaded/Not downloaded labels. Determine availability from the cache; selecting or opening a menu must not download a model. Unsupported transcription languages remain disabled.

## Buttons

Use `components/Button.tsx` for custom actions:

- **Regular** (default): the original Split/Delete/Restore style. Compact, transparent, rounded corners, small icon and label, subtle hover background, subdued disabled state. Use this for routine actions and both Cancel and Transcribe in the retranscription modal.
- **Accent**: the original Export style. Filled, pill-shaped, high contrast. Reserve for a prominent primary action; do not make every custom action accent.
- **Icon**: the Settings style. A square, transparent button with rounded corners and a subtle hover background. Use for meatballs menus. Always provide a localized accessible label and tooltip.

Reuse `Shortcut` for shortcut badges. Display only real existing shortcuts; never invent a shortcut as decoration. Icons supplement text rather than replacing accessible names.

## Action menus and favorites

Use `ActionMenu` for commands, separate from value-selection Dropdowns. Every command has an icon and label; show its shortcut when one exists. Preserve the original action, selection, disabled rules, and error handling. Support arrow keys, Home/End, Escape, and outside dismissal.

The timeline meatballs sits after favorite tools and before the zoom divider. Split, Delete, Restore, and Retranscribe are menu commands. Split, Delete, and Restore are favorites by default. Hover or keyboard-focus a command icon to reveal its star; clicking toggles its favorite without executing the command. Favorites appear above the timeline and persist locally across sessions. A disabled command can still be pinned. Unpinning hides only the shortcut button, never the menu command.

The top meatballs replaces Export. Move Save, Open, Save As, project location, Close Project, Export, and processing pause/resume into it. Keep Undo/Redo and Settings in place; remove the divider after Undo/Redo. Top actions have no favorites yet. Leave room for readable process status instead of truncating it to a narrow fixed width.

Localize new labels. Check light/dark themes, pointer and keyboard use, narrow windows, selection preservation, and persistent favorites. Use these shared components for future custom controls instead of copying classes.


## Clip headers and menu alignment

Clip view uses a fixed sequence number, dot separator, editable display name (Clip N by default), and a Settings-style meatballs with Rename clip. Show an input only during renaming. Unchanged drafts do not create history; Escape cancels. Keep the existing explicit-boundary Join action.

Keep menu group headings outside hoverable action rows. In timeline menus, non-favoritable actions reserve the same icon slot as favoritable actions so icons, text, and row height align. Selected deletion boundaries use the same thin handle, outline, and hover treatment, colored red instead of indigo as retained clip boundaries; deletion stripes still identify excluded content.

## Timeline selection and shortcuts

Follow [Timeline-Selection-and-Snapping.md](Timeline-Selection-and-Snapping.md). Grouped transcript words share a subtle underline/background while retaining individual word access with Ctrl. Use the shared action registry for configurable shortcut badges; fixed standard commands remain unchanged. Keep deletion handles red and retained clip handles indigo. The text-lane separator supports pointer and keyboard resizing.

## Editing tools update (1.5.5)

Command menus use content width, bounded at 24rem or 90% of the viewport, with a small minimum width. Long single-line labels reveal their clipped tail on hover or keyboard focus; keep a full-text tooltip and respect reduced motion. Value-selection dropdowns retain their full-width controls. Outside dismissal must use capture-phase pointer handling so timeline selection cannot swallow it.

The timeline top edge resizes the text lane: drag upward to enlarge it, downward to reduce it. Keep the divider subtle until hovered/focused. Grouped text shows the same edge controls as words. Ctrl+G defaults to the contextual Group/Ungroup command; custom bindings remain configurable. Remove text gaps extends selected text only, never creates media cuts.

Use the panel tabs to switch between Transcript, Markers and AI; keep Caption style in its separate dropdown. Marker rows show number, source time, editable name and description, and a regular action menu. The timeline shows a compact marker glyph with a name tooltip. Markers are source-time bookmarks, independent of transcript word IDs and speaker labels.

Silence detection is marked Experimental in its dialog and timeline menu. Show detected regions is a checkmark toggle in the timeline menu and the same saved preference as the dialog checkbox. Hiding overlays retains analysis and media edits; the command can be assigned a custom shortcut.

## Current 1.5.6 revision

Follow [Phrase-Timing-and-Playhead.md](Phrase-Timing-and-Playhead.md) for current timeline seeking, evenly redistributed group timing, full-phrase resizing, playhead following, silence-toggle placement and the button-style panel selector. It supersedes conflicting older behavior in this document.


## Plan 1 revision (1.5.7)

Follow [Plan-1-Editing-Update.md](Plan-1-Editing-Update.md) for the current gestures, zoom slider, grouped tools and scrollable menus. Use Mark for deletion / Unmark for deletion for reversible media exclusions and Remove from transcript for text-only removal. Clip meatballs are titled Clip options. Shared menus bound their height, reveal keyboard focus, and contain wheel scrolling; allow collision positioning on both axes. Favorite labels collapse to icons on narrower windows while keeping full accessible labels and tooltips.

## Agent navigation correction (1.5.9-agent.4)

Normal and agent modes share left-click seeking, ruler/playhead scrubbing, movable/resizable temporary range selection and horizontal navigation. Mode changes preserve temporary selection. Right-click opens context without seeking. Add marker and Add instruction explicitly turn the selection into an annotation; creating an instruction focuses its comment. Clicking an existing annotation seeks to its start, while dragging it does not. Manual scrolling suspends follow until Go to playhead. Keep the playhead and temporary selection at full contrast; do not place an input-blocking dimming layer over the timeline. Full Video was removed in favor of the general brief.


## Transcript workspace tabs

Transcript, Markers and AI are direct tabs in the existing panel header. Clicking a
tab switches immediately; Left/Right and Home/End move focus and activate tabs.
Only the remembered main tab participates in the Tab key sequence. Active tabs have
a visible underline and selected state; labels remain localized.

Caption style stays in the shared selection dropdown, outside the three-tab list.
Opening it retains the previous main tab so Back to panel restores that view;
clicking any main tab also closes caption styling. Existing marker/agent navigation
events retain their behavior. This is navigation preparation only: no new selection,
playhead or data synchronization is introduced between the three views.

Keep the header outside content scrollers. Allow controls to wrap on narrow panes
rather than overlap or clip; panels must not reserve a fixed-height overlay gap.
Transcript content stays mounted while switching views so its scroll position and
selection survive navigation.

## Compact marker list and shared panel scrolling

The Markers tab shows the marker number followed directly by its title (no dot),
with the source time/range immediately underneath and plain description text aligned
with the title. Keep fields hidden until **Edit marker…** in the marker menu. Editing
uses explicit Save/Cancel; Escape cancels. Start/end edits retain the existing point,
region and protection rules, and report invalid bounds without discarding the draft.
The menu also retains Go to marker, lock/unlock for regions and Delete marker.

Place **Add marker** at the right of the shared tabs header, where Transcript has
its tools. Show it only while Markers is active and Caption style is closed. It adds
a point at the current playhead. Keep decision details, annotation history and agent
feedback accessible inline; a separate decision modal is not part of this update.

Use `PanelScrollArea` for Markers, AI and Caption style. It shares the transcript's
`ScrollIndicator` rail, thumb, hover/scroll animation and pointer dragging, while
native wheel and keyboard scrolling continue to work. Non-transcript panels show
scroll percentage, not fabricated media time. Only `TranscriptScrollIndicator`
subscribes to words and supplies measured source-time anchors. Rail geometry follows
the actual scroller and wrapped header; empty/short content does not show a rail.

Validation: TypeScript and changed-file ESLint (no errors; existing TanStack Virtual
warning), marker boundary regression tests, and isolated desktop checks for edit
Save/Cancel, protected-region validation, shared header placement, a 300px-wide pane,
rail click scrolling and AI/Caption style scroll feedback.


## Transcript / Notes update (1.5.9-agent.8)

[Transcript and Notes](Transcript-Notes-UI.md) and [external agent review](Notes-and-Agent-Review.md)
supersede older panel-selector guidance above. Use two primary tabs, Transcript and
Notes, with Caption style kept separate. Both source-time heading layouts are a
local interface preference. Phrase groups use a shallow underline bracket, not a
background tint. Agent cut/correction/review highlights share geometry and use red,
green and yellow respectively; their small decision action sits outside the range.
No color legend or agent badge is added to ordinary grouping.

Notes actions appear on row hover or focus with a 150 ms fade; keep touch actions
available and honor reduced motion. Add note belongs at the right of the shared
header, outside the list. Reuse the shared scroll indicator in all workspace panels.

The main header has a visible accent Export button after Settings and Review with
agent. Direct export and agent handoff are distinct dialogs. Processing has its own
progress and Pause/Resume controls, separate from the save-state label. See
[Export workflow](Export-Workflow.md) and [prepared media reuse](Prepared-Media-Reuse.md).
