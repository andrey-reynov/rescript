# 1.5.9-agent.8 — Transcript, Notes and external review

This local Windows build combines the previously reviewed Export/progress and timeline
performance changes with the approved Transcript / Notes workflow. Branch:
`feature/transcript-notes-update`. No GitHub publication is part of this build.

## Included work

- Transcript and Notes tabs; Caption style stays separate. Shared scroll rail and
  two persistent source-time heading layouts. Add note lives in the header.
- Phrase brackets retain word selection and source timing. Red media cuts, green
  caption corrections, yellow retained review regions, external decision sparkles,
  and numbered full-width no-speech rows. Text-only removal is not labelled silence.
- Unified creator notes, project brief, legacy instructions, hover/focus actions,
  annotation edit locking distinct from protected media, and minimal review dialogs.
- External file handoff v2: grouping, caption correction, uncertainty and cuts;
  independent draft import, exact before-text checks, feedback across saves and
  repeated handoffs, provenance-aware undo, and explicit neutralization consent.
- Visible Export, staged Burn-in progress, isolated export state, and dense timeline
  rendering optimization from earlier local commits.
- Validated prepared-media reuse across independent projects and distinct processing
  progress/Pause/Resume controls.

Related GitHub issues: #9 (prepared media and status), #10 (Export/Burn-in), #11
(grouping workflow, using the later approved specification), #12 (design, superseded
where necessary by the final two-tab concept). Issues are not closed by this local
build. The separate Polynote-style CI/CD proposal is not implemented here.

## Verification

- Final regression run: 65 test files passed, zero failures or skips, including
  pyaaf2 round-trip validation. Renderer and Electron TypeScript passed.
- Focused ESLint passed; the existing TanStack Virtual compiler advisory remains.
- Isolated Electron checks covered Notes editing, locks, feedback surviving Undo,
  both export entry points, phrase selection, all decision colors, modal seeking,
  both timing modes, and 280/300px panels without horizontal overflow.
- Packaged Windows x64 application reports 1.5.9-agent.8 and passed Transcript,
  Notes and agent-export dialog smoke checks.
- Packaged Burn-in produced a 37.600-second H.264 1280x720 MP4 with AAC audio.
  The output frame was visually checked for the grouped Russian caption; editor
  brackets and decision colors were absent. All rendering stages were visible.
- Installer contains Windows x64 and ARM64 payloads; runtime checks used x64.

Long real VOD playback, installation over the user's existing installation, and
ARM64 execution have not been exercised. Dense-timeline synthetic measurements are
recorded separately in Timeline-Performance.md and are not whole-app FPS claims.

Installer: `dist/Rescript-Agent-Setup.exe` (280452635 bytes).
SHA-256: `57baf34cbeb96058cb265989fbed46f238b9c2ac81d5ef71b214c46820ae05fd`.
