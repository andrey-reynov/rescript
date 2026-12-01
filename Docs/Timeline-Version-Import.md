# Timeline version import and agent exchange

Agent export sends only the selected timeline's full editorial snapshot. Other versions are not included. The `.rescript-ai` operation contract remains version 2; `snapshot.data.agentExportSource` records the source project, timeline version, and version revision inside the immutable, locally cached snapshot. Existing version 1 and version 2 exchanges still import.

## Import choices

Import first validates the returned package without creating a project. The creator then chooses **Add version to project** or **Create separate project**. Compatible destinations must have the same source fingerprint, size, media kind, and duration. The original source project is suggested first. A version is constructed from the export snapshot, so edits made since export are never overwritten or implicitly merged.

The main process retains validated preview data under an opaque token. Commit never accepts source paths, an edited snapshot, or arbitrary editorial data from the renderer. The most recent eight pending previews are retained; successful commit consumes its token. A result already present in the selected destination requires explicit confirmation to add another copy. This check compares package identity and result content, rather than blocking a revised response to the same export.

**Add versions from projects…** accepts multiple `.rescript` files. The preview lists every available version, identifies incompatible or damaged files, and imports only explicitly selected compatible entries. Import does not register, alter, move, or delete donor files. Imported editorial state is independent of its donor; the destination project retains its common source media and cache.

## Desktop interfaces

`projects.listVersions`, `createVersion`, `renameVersion`, `deleteVersion`, and `selectVersion` manage versions. `save` and `read` accept an optional version ID. `previewAIImport` / `commitAIImport` implement the two-card workflow; `previewProjectVersions` / `commitProjectVersions` implement multi-file import. Preview records and import option types live in `types/project-api.ts`.

Save As copies all versions and the active selection to a new project identity. Export and subsequent agent review use the selected version. New timeline versions do not imply a new copy of PCM, waveform, or original media. No OpenAI connection is introduced by this update.

## Verification

`tests/project-version-imports-test.ts` covers read-only preview, snapshot isolation from newer human edits, selected-version-only export, repeated-result confirmation, multi-project compatibility, independent donor preservation, separate-project import, and immutable snapshot rejection. Existing agent proposal and exchange regression tests remain applicable.

Switching versions closes transcript selection tools and cancels pending word alignment. Alignment requests carry the originating version ID, and imported transcript text is discarded if its originating version or text changed while the file was being read. This prevents shared word IDs from applying an old operation to a new edit.
