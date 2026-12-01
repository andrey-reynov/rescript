# Automated functional checks

After `npm ci`, run `npm run test:versions` (also `npm test`) for the desktop
timeline-version regression suite. It uses synthetic temporary projects; no speech
model, private VOD, OpenAI connection, or existing user library is needed.

## Coverage

- Original plus two imported drafts, independent edits, returned agent decisions,
  restart, version deletion and unchanged shared PCM/waveform.
- Legacy backup/migration, rename, Save As, recovery, last-version protection.
- Compatible source checks, immutable export snapshots, duplicate import approval,
  preserved donor files and import of paused checkpoints.
- Actual editor-store switching: playback pause, canceled switches, retained media,
  playhead position, independent Undo history and failed save handling.
- Deferred autosave ownership and worker/IPC publication after selection changes.
- Selected-version-only agent exports and separate visual-export resume state.

`npm run test:all` discovers every `tests/*-test.ts` regression. It additionally
requires `ffmpeg`/`ffprobe` on PATH and Python with `pyaaf2==1.7.1`:

```sh
python -m pip install pyaaf2==1.7.1
npm run test:all
```

Set `PYTHON` to the desired interpreter if `python3` is unavailable. Test media is
generated in temporary folders; the VAD audio fixture is tracked in the repository.
The runner fails on errors, timeouts, missing tests and skipped checks. JSON reports
are written to ignored `test-results/versions.json` or `test-results/all.json`.

GitHub CI runs the full regression suite, lint, typechecks and builds on Linux, and
the version suite on Windows. Reports are attached to the workflow run. Checks run
on main/development, feature/bugfix/test branches and pull requests to main.

These are functional and IPC/store integration tests, not screenshot-driven native
UI automation. The short packaged-app UI checks recorded in the release document
remain separate; real long-VOD playback and installer upgrade testing are manual.
