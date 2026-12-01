# Timeline-version processing

Each transcription job belongs to a stable timeline version. Prepared PCM and waveform remain shared by the project, while manifests and transcription checkpoints live in `project.rescript.cache/versions/<version-id>/`.

The worker captures its version when launched. Reads, partial publication, completion, pause, retries and range retranscription use that owner explicitly; a later selection change cannot redirect a result into another timeline. The editor observes both project and version identity and ignores responses from the previous selection.

Pause processing before switching or cloning a version. Cloning a version copies its available paused checkpoints, not the PCM. Save As copies checkpoint sets for all preserved versions. A new complete draft can retranscribe against prepared shared audio without needing a previous transcription job of its own.

Legacy `project.rescript.job.json` manifests remain readable only for the migrated `original` version, and their existing checkpoint directory remains reusable. Writing a legacy job persists a version-scoped manifest. Deleted version IDs reject further writes; no fallback to the current version is allowed.

## Verification

- `tests/timeline-version-jobs-test.ts`: isolated checkpoints, independent clone completion, Save As of all versions, legacy ownership, shared audio and deleted-owner rejection.
- `tests/job-service-lifecycle-test.ts`: a worker publishes into its original version after selection changes, plus deleted-project and worker-failure recovery.
- Existing preparation, range transcription and prepared-media reuse tests cover bounded audio handling and restart behavior.

## Importing unfinished versions

Project-version import previews capture paused donor checkpoints in memory alongside editorial data. The donor does not need to be registered in the current library and is never modified. Completed batches are written under the new version ID before the import finishes; if checkpoint installation fails, the newly added versions are removed and the previous selection is restored.

An explicitly unfinished donor with missing or damaged checkpoint files is unavailable in the preview with instructions to reopen and resume the source project. Active donor processing must be paused first. Completed versions do not need donor job files. Target-side version changes and imports also reject running/preparing jobs in any sibling version, including a nonselected owner.
