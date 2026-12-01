# Timeline versions

Desktop projects can contain multiple independent editorial versions of one source.
Choose a version beside Undo/Redo in the top bar. The same menu creates, renames,
deletes or imports versions. A new version copies the selected edit; `Original` is
an editable name, not a protected master.

## What belongs to a version

Transcript text/timing, cuts, phrase groups, clip names, speakers, notes, brief,
agent decisions and feedback, caption styling and transcription state are independent.
Media references, prepared PCM and waveform remain shared. Switching versions keeps
the media element and waveform loaded, pauses playback, retains source-time playhead
position and timeline viewport, and clears selections/tools. A marked moment stays
visible until playback starts. Undo/Redo is isolated per version for the open session;
reopening a project starts fresh undo history.

Switching waits for autosave. A failed save keeps the outgoing version open. Running
transcription must be paused before changing versions; checkpoints belong to their
original version. The app blocks editing during the short switching transaction.

## Import

`Import AI project…` offers **Add version to project** or **Create separate project**.
The original project is suggested when available. Alternatives must match the source
fingerprint, size, media kind and duration, never only its filename. Agent edits use
the trusted export snapshot, leaving later creator edits untouched. Reimporting the
same result requires explicit confirmation. Agent files retain the existing trusted
local-snapshot requirement.

`Add versions from projects…` accepts multiple existing `.rescript` files. Select the
compatible versions in the preview; incompatible entries show a reason. Imported
edits are independent copies. Donor projects are never deleted or changed.

Video/NLE/agent export uses the selected version. Agent exports contain only that
version; visual-export checkpoints are bound to its identity. Save As copies the
whole project with all versions. The project manager still shows one project card.

## Persistence and recovery

Old format-v1 projects are not rewritten merely by reading them. The first mutation
creates an exact `.before-versions-v1` backup and saves format v2. Recovery snapshots
contain all versions and the selected version. Do not reopen v2 with an older build;
use the backup if a return to the older application is necessary.

Deleting a version requires confirmation and cannot delete the final version or
shared media/cache. Existing recovery snapshots may retain deleted editorial data
until normal snapshot retention removes them; this is not immediate cache cleanup.

See [storage](Timeline-Versions-Storage.md), [imports](Timeline-Version-Import.md)
and [processing](Timeline-Version-Processing.md) for implementation details.

OpenAI API integration is a separate future concept (GitHub issue #13); this update
does not transmit media to OpenAI.
