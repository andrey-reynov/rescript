# Export workflow

The editor header has a visible accent **Export** button immediately to the right of
the project actions menu and Settings. It opens the existing export dialog for video,
audio, transcript, subtitles and NLE timelines. It remains available during an export
so its progress can be revisited. Export to AI remains in the project actions menu.

Timeline-export documentation details requested by the creator will be added later;
this change does not alter NLE serialization or audio mapping.

## Direct video export and burned-in captions

Burn in captions renders the edited source ranges and draws captions into the output
video pixels using the current caption style and safe zone. A completed render exposes
a Download button; starting the render does not immediately save a finished file.

Media export owns its running state independently of background audio/transcription
updates. Completion, progress or reconnect errors from those jobs cannot hide the
export progress or enable a second render. The media-export button also has an
immediate in-flight guard against duplicate clicks.

Progress stays at the top of the scrollable export dialog and reports the actual
phase: reading the source, loading the media engine, preparing media, preparing caption
images, rendering video/audio, and finalizing the output file. Percentages describe the
current phase, not an estimated share of the entire job. Phases without a measurable
fraction use an indeterminate indicator and elapsed time rather than a fabricated
percentage. Encoding can take substantial time, particularly with large source files,
large frames or many cuts. The existing FFmpeg inactivity watchdog and visible failure
message remain in place; progress feedback is not a guarantee that arbitrarily long
or high-resolution exports fit the browser/WASM memory limit.

Regression coverage exercises the real export orchestration with a controlled FFmpeg
boundary: successful video/audio stages, caption preparation and encoding percentages,
output finalization, encoder and caption failures, and temporary caption cleanup. A
separate hook regression checks that background completion/running/error updates leave
an active export's state intact. Actual caption pixels and final video playback are
checked separately in the desktop integration test.

Desktop integration check: a three-second edited sample exported successfully with
Burn in captions enabled. The UI showed source-byte progress, engine/media preparation,
caption-image progress, encoding progress and indeterminate finalization. The resulting
MP4 was probed as H.264 1280×720 with AAC audio and 3.000-second duration; an extracted
frame at 1.5 seconds visibly contained the burned-in test caption. This verifies the
short-sample codec path, not long-VOD performance or memory capacity.

The same short-sample export also passed in the packaged Windows x64 application
(version 1.5.9-agent.7), including the visible header button and all export stages.
The complete regression run passed all 61 test files; changed-file lint and TypeScript
checks passed. The installer still requires normal user installation acceptance.
