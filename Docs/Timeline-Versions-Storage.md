# Timeline version storage

Desktop project format 2 keeps one source-media reference and multiple independent timeline versions. `data` remains an active-version projection for existing consumers; `versions` is authoritative and `activeVersionId` identifies the selected version. Version IDs are scoped to their project.

Each version owns a complete editorial snapshot, including words and timestamps, exclusions, phrases, speakers, notes, brief, caption settings, agent provenance and feedback, and transcription state. Versions do not share mutable editorial objects. Source audio, PCM and waveform caches remain project-level resources. Deleting a version does not delete media or caches.

Opening a format-1 project does not rewrite it. It exposes a stable `original` version in memory. The first editing or version-management save writes format 2 and preserves the exact original file beside it as `.before-versions-v1`. Recovery snapshots cover the whole project, not just its selected timeline. The existing last-20-snapshots policy means deleting a version may not immediately release all historical editorial data.

`ProjectFiles.read`, `save` and `update` accept an explicit version ID. Background work and queued editor saves must always supply that ID. A write to an inactive version leaves the current selection unchanged; writing to a deleted version fails. Version selection is persisted only through `selectVersion`, not by reading a version projection.

`createVersion` copies the selected snapshot; `renameVersion` changes its display name; `deleteVersion` prevents deleting the last version and selects the preceding entry when deleting the active one. `addVersions` checks source fingerprint, size and duration before committing all provided entries. It copies content into the destination project and does not retain a dependency on donor project files. `clone` implements Save As for every version, using a new project identity while retaining version IDs within that new project.

Writes are serialized and atomic at the project-file boundary. Each mutation preserves a recovery snapshot first. The summary file and library are derived metadata, and existing repair paths reconstruct stale summaries from the authoritative project file.

Validation: `tests/project-versions-test.ts` covers legacy read/migration, state isolation, late saves, restart, source mismatch, independent Save As, deletion, and recovery. `tests/project-files-test.ts` covers the original project persistence and relinking behavior.

The local agent CLI accepts both project formats. Inspect, transcript, validation, evidence and timeline export operate on the saved active version. A CLI-created independent draft includes only that selected timeline and records its source project/version/revision. Select and save another version in the application before requesting a different CLI view.

Agent visual exports use per-version job pointers and freeze the initiating version's snapshot before sampling frames. Opening Review with agent on another version cannot resume or reveal the previous version's job. Text-only export also carries the initiating version ID through IPC. Older saved visual jobs remain available for the migrated Original version only.
