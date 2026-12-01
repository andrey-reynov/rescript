# Prepared media reuse and processing status

Opening a project validates its source and prepared audio/waveform before deciding
whether background preparation is required. A completed job manifest alone is not
proof that the media cache still exists.

When a project (including an imported agent draft) has no usable local preparation,
the application looks for a compatible registered project. Matching source fingerprints,
PCM sample counts/file lengths, and waveform structure are required. A local
`prepared-source.json` stores the donor project ID; no arbitrary path from an agent
package is followed. The draft reads the prepared media without copying large PCM
files. Its transcript, cuts, feedback, revisions and job checkpoints remain independent.

The reference survives restarting the application. Missing donors or invalid caches
fall back to preparation; source changes require relinking. Keep the donor project's
cache if you want related drafts to continue opening without preparation. This is
read-only cache reuse, not a global cache garbage collector or a permanent media archive.

The editor shows save state separately from processing. Preparation has a labelled
progress bar (indeterminate when the worker cannot measure the phase) and Pause/Resume.
A paused project no longer appears to be doing invisible work. Reading media and audio
preparation report their actual measured fractions; waveform peaks are generated
alongside each prepared audio batch.

Validation covers independent drafts, no duplicate PCM file, restart, alignment audio,
corrupt waveform/PCM, changed source, and the existing checkpoint/preparation suites.
Full long-recording responsiveness remains a separate runtime acceptance check.
