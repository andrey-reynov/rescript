# 1.5.9-agent.9 — Timeline versions

Local Windows build on `feature/project-timeline-versions`. No push, merge or GitHub
release publication is part of this update.

## Included

- Top-bar timeline version selector beside Undo/Redo; clone, rename, delete and
  multi-project import. Editorial state and session undo history are independent.
- AI import offers adding a version to a compatible project or creating a separate
  project. Late agent results branch from their export snapshot, preserving later edits.
- Shared media, PCM and waveform; version switches pause actual playback and retain
  source position and viewport without rebuilding prepared media.
- Project format v2, v1 first-mutation backup, all-version autosave/recovery/Save As.
- Version-owned transcription/checkpoints, paused donor checkpoint import, late-result
  protection and cancellation of stale alignment/transcript UI work.
- Active-version-only file/visual/CLI export with independent visual-export resume.

Usage: [Timeline versions](Timeline-Versions.md). OpenAI API remains future work.

## Verification

- All **70 test files passed**, zero failures and zero skips, including optional AAF
  round-trip validation. Renderer and Electron TypeScript checks passed.
- Scoped ESLint passed without errors; existing image/TanStack advisories remain.
- Isolated development app: create/switch, import two distinct older projects,
  inspect their independent text/cuts, actual playback pause, and AI two-card import.
- Packaged x64 app: reopened persisted agent version, switched edits, deleted one
  copy, verified no alerts and unchanged PCM/waveform modification times.
- Synthetic storage benchmark: 4 hours, 30,000 words, 3 versions; median read 42 ms,
  select 283 ms, save 228 ms; 11.4 MiB project file. Source/audio/waveform remained
  single copies. This does not measure video decoding or renderer frame rate.

Real long-VOD GUI responsiveness, ARM64 execution and installation over the user's
existing installation remain unverified. User projects were not changed during tests.

Installer: `dist/Rescript-Agent-Setup.exe`, Windows x64 + ARM64, **280354184 bytes**.
SHA-256: `70eb659cd5a7c88af8c1ea53cac723d4dd741c414eb646f051a87e3ff0829d84`.
