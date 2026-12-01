"use client";
import {collectDecisionFeedback,reviewAgentDecisionData} from './agent-proposals';
import type {DecisionFeedback,DecisionFeedbackLedger} from './types';
import {emptyAgentInstructions,validateAgentInstructions,type AgentInstructions} from './agent-handoff';
import {updateMarkerBounds} from './compact-markers';
import {selectedTextGaps} from './selection-cleanup';
import {applyAlignment,type AlignmentSelection} from './correction-alignment';
import {normalizeCaptions,type CaptionSettings} from './captions';
import {normalizeSilenceSettings,type SilenceSettings,type AcousticAnalysis} from './silence-analysis';
import {compatibleLanguage} from './model-capabilities';
import {MODELS} from './models';
import {spacePhraseWords,transcriptBlocks,groupPhrase,replaceTimedText,selectedRange,type PhraseGroup,type ClipName,type TranscriptView} from './transcript-structure';
import type { SourceAudioLayout } from './audio-export';
import { isReferencedMedia, type MediaInput } from './media-input';

import { create } from "zustand";
import type {
  EditSnapshot,
  EditorStatus,
  ManualCut,
  ProgressInfo,
  ProjectMarker,
  SceneBoundary,
  SpeakerInfo,
  TimeRange,
  Word,
} from "./types";
import {
  addManualCut,
  applyWordBounds,
  canSplitAt,
  carrySceneBoundaries,
  cutRangeAt,
  deleteWordsCoveredBy,
  getClipSegments,
  getCutRanges,
  getKeepRanges,
  PLAYHEAD_EPSILON_S,
  restoreRangesResult,
  shrinkManualCuts,
  trimEdgeResult,
} from "./edits";
import { isModelId, loadModelPreference, saveModelPreference } from "./models";
import { isTranscriptSource, type TranscriptSource } from "./source";

import {
  DEFAULT_TRANSCRIPT_LANGUAGE,
  isTranscriptLanguage,
  loadTranscriptLanguagePreference,
  saveTranscriptLanguagePreference,
  type TranscriptLanguage,
} from "./languages";
import { en } from "@/lib/i18n/messages/en";
import { detectMediaKind, type MediaKind } from "./media";
import { buildWaveformPeaks, type WaveformPeaks } from "./waveform";
import {
  deleteProject,
  fileFromProject,
  getProject,
} from "./projects";
import {
  addSpeaker as addSpeakerEntry,
  findSpeakerByName,
  moveSpeakerBoundary,
  reassignWords,
  removeSpeaker as removeSpeakerEntry,
  renameSpeaker as renameSpeakerEntry,
  replaceSpeaker as replaceSpeakerEntry,
  speakersFromWords,
} from "./speakers";

interface PendingTranscript {
  name: string;
  words: Word[];
  speakers?: SpeakerInfo[];
}

interface EditorState {
  // Media
  videoFile: MediaInput | null;
  mediaUrl: string | null;
  /** Whether the loaded file is video or audio-only. */
  mediaKind: MediaKind | null;
  duration: number;
  /**
   * Min/max envelope of the media's audio track, for the timeline waveform.
   *
   * The decoded PCM itself is deliberately not kept: it is hundreds of
   * megabytes on a long recording and the worker takes ownership of it (see
   * useTranscriber). Null when the file has no audio track.
   */
  waveform: WaveformPeaks | null;
  acousticAnalysis:AcousticAnalysis|null;
  silenceJob:import("../types/silence-api").SilenceJob|null;
  captionSettings:CaptionSettings;
  captionStyleOpen:boolean;
  setCaptionSettings:(patch:Partial<CaptionSettings>)=>void;
  silenceSettings:SilenceSettings;
  setSilenceSettings:(value:Partial<SilenceSettings>)=>void;
  /** Whether the media has an audio track at all. */
  hasAudio: boolean;
  /** Transcript source selected on the upload screen (speech model or import). */
  source: TranscriptSource;
  /** Language hint sent to Whisper when transcribing (Parakeet auto-detects). */
  transcriptLanguage: TranscriptLanguage;
  /**
   * Caption file parsed on the upload screen when source is "import".
   * Cleared when switching back to a speech model or after media loads.
   */
  pendingTranscript: PendingTranscript | null;
  /** IndexedDB project id when this session is persisted; null for a fresh upload mid-pipeline. */
  projectId: string | null;
  activeVersionId: string | null;
  versionTransitioning: boolean;
  projectName: string;
  transcriptImportId: string | null;
  transcriptionResultKey: string | null;
  transcriptionChunks: number[];
  sourceAudio: SourceAudioLayout | null;
  projectThumbnail: string | null;
  saveState: 'pending' | 'saving' | 'saved' | 'error';
  saveError: string | null;
  lastSavedAt: number | null;
  jobState: 'preparing'|'running'|'paused'|'error'|'complete'|null;
  /**
   * When true, Editor extracts audio for the waveform but skips ASR
   * (restored projects / imported transcripts already have words).
   */
  skipTranscription: boolean;

  // Pipeline status
  status: EditorStatus;
  progress: ProgressInfo;
  /** Streaming partial transcript text while transcribing. */
  partialText: string;
  error: string | null;

  // Transcript / edits
  words: Word[];
  /** Named speakers in the project (ids match Word.speaker). */
  speakers: SpeakerInfo[];
  manualCuts: ManualCut[];
  sceneBoundaries: SceneBoundary[];
  agentInstructions: AgentInstructions;
  agentResponseNotes: string;
  decisionFeedback: DecisionFeedbackLedger;
  addNote:(time:number,end?:number)=>void;
  selectNote:(id:string|null)=>void;
  updateNote:(id:string,patch:Partial<Pick<ProjectMarker,'name'|'description'|'time'|'end'|'locked'|'editLocked'|'feedback'>>)=>void;
  removeNote:(id:string)=>void;
  setBrief:(text:string)=>void;
  reviewAgentDecision:(id:string,status:'pending'|'accepted'|'rejected')=>void;
  undoAgentDecision:(id:string)=>void;
  addDecisionFeedback:(id:string,value:Pick<DecisionFeedback,'rating'|'comment'>)=>void;
  aiMode: boolean;
  selectedAgentId: string|null;
  setAgentInstructions:(value:AgentInstructions)=>void;
  setAiMode:(enabled:boolean)=>void;
  reviewAgentProposal:(id:string,status:"accepted"|"rejected"|"pending")=>void;
  markers: ProjectMarker[];
  selectedMarkerId: string | null;
  addMarker:(time:number,end?:number)=>void;
  updateMarker:(id:string,patch:Partial<Pick<ProjectMarker,"name"|"description"|"time"|"end"|"locked"|"editLocked"|"feedback">>)=>void;
  removeMarker:(id:string)=>void;
  closeSelectedTextGaps:()=>void;
  phrases: PhraseGroup[];
  clipNames: ClipName[];
  transcriptView: TranscriptView;
  selectionAnchor: number|null;
  selectionAnchorIds: number[];
  setTranscriptView: (view:TranscriptView)=>void;
  selectWordRange: (ids:number[],extend?:boolean)=>void;
  selectWordSpan: (anchor:number,target:number)=>void;
  toggleSelectedPhrase: ()=>void;
  groupSelectedPhrase: ()=>void;
  ungroupSelectedPhrase: ()=>void;
  renameClip: (time:number,name:string)=>void;
  splitBeforeSelection: ()=>boolean;
  showDeleted: boolean;
  skipDeletions: boolean;
  toggleSkipDeletions: () => void;
  past: EditSnapshot[];
  future: EditSnapshot[];
  /** Selected timeline clip index, or null. */
  selectedClipIndex: number | null;
  /**
   * Selected cut-range index (from `getCutRanges`), or null.
   * Used to restore a deleted clip / silence section from the timeline.
   */
  selectedCutIndex: number | null;
  /**
   * Words selected in the transcript or the timeline wordbar. Shared so both
   * views highlight the same selection and the same shortcuts apply.
   */
  selectedWordIds: number[];
  nextManualCutId: number;
  nextBoundaryId: number;
  /**
   * When true, subsequent edit mutations coalesce into the undo entry
   * created by `beginGesture` (one undo step per drag).
   */
  gestureActive: boolean;

  // Playback (mirrored from the <video>/<audio> element for UI rendering)
  currentTime: number;
  playing: boolean;
  videoEl: HTMLMediaElement | null;

  // Export
  exportUrl: string | null;
  exportOpen: boolean;

  // Actions
  /** Load media for editing. Pass `words` to skip Whisper and use that transcript. */
  loadVideo: (
    file: File,
    options?: { words?: Word[]; speakers?: SpeakerInfo[] }
  ) => void;
  /** Restore a saved project from IndexedDB (no re-transcription). */
  openProject: (id: string) => Promise<void>;
  /** Delete a saved project; if it is the active one, resets to the home screen. */
  removeProject: (id: string) => Promise<void>;
  setSource: (s: TranscriptSource) => void;
  setTranscriptLanguage: (language: TranscriptLanguage) => void;
  setPendingTranscript: (t: PendingTranscript | null) => void;
  setDuration: (d: number) => void;
  /**
   * Hand the decoded PCM to the store. Only the waveform envelope is retained;
   * the caller keeps ownership of the buffer itself (and transfers it to the
   * transcription worker).
   */
  setAudio: (a: Float32Array | null) => void;
  setStatus: (s: EditorStatus) => void;
  setProgress: (p: ProgressInfo) => void;
  setPartialText: (t: string) => void;
  setError: (message: string) => void;
  setWords: (words: Word[], speakers?: SpeakerInfo[]) => void;
  /**
   * Replace the current transcript with an imported one (keeps media).
   * Used when the user brings their own SRT/VTT/JSON instead of Whisper.
   */
  importWords: (words: Word[], speakers?: SpeakerInfo[]) => void;
  /** Rename a speaker everywhere it appears. */
  renameSpeaker: (id: number, name: string) => void;
  /** Create a new speaker; returns its id (or -1 if unchanged). */
  addSpeaker: (name?: string) => number;
  /** Reassign selected / listed words to a speaker (creating the speaker if needed). */
  reassignWordsToSpeaker: (ids: number[], toSpeaker: number) => void;
  /**
   * Change who speaks a turn. Pass `toSpeaker: "new"` to create a speaker.
   * Optional `name` renames/creates with that label.
   */
  changeTurnSpeaker: (
    wordIds: number[],
    toSpeaker: number | "new",
    name?: string
  ) => void;
  /** Move a turn's start to `targetWordId` (boundary with the previous turn). */
  moveSpeakerLabel: (turnStartWordId: number, targetWordId: number) => void;
  /** Merge all of `fromId` into `toId` across the project. */
  replaceSpeakerInProject: (fromId: number, toId: number) => void;
  /** Remove a speaker; their turns join the speaker above in the script. */
  removeSpeakerFromProject: (id: number) => void;
  deleteWords: (ids: number[]) => void;
  restoreWords: (ids: number[]) => void;
  /** Cut arbitrary time ranges (e.g. detected silences) as manual cuts. */
  cutRanges: (ranges: TimeRange[]) => void;
  /** Restore arbitrary cut ranges (manual cuts + covered deleted words). */
  restoreRanges: (ranges: TimeRange[]) => void;
  /** Cut the currently selected timeline clip out of the edited media. */
  deleteSelectedClip: () => boolean;
  /** Restore the currently selected cut range (deleted clip / silence). */
  restoreSelectedCut: () => boolean;
  /** Replace the selected (contiguous) words with corrected text. */
  correctWords: (ids: number[], text: string) => void;
  removeTranscriptWords:(ids:number[])=>void;
  moveText:(ids:number[],delta:number)=>void;
  applyWordAlignment: (selection:AlignmentSelection,result:Word[])=>void;
  /** Nudge a word's start/end on the timeline (may steal time from neighbors). */
  adjustPhraseBounds:(ids:number[],start:number,end:number)=>void;
  adjustWordBounds: (id: number, start: number, end: number) => void;
  /** Insert a scene boundary at the playhead. */
  splitAtPlayhead: () => boolean;
  /** Remove a scene boundary by id (join adjacent clips). */
  removeSceneBoundary: (id: number) => void;
  /**
   * Move one edge of a kept region from `from` to `to` (original-media times).
   * `edge` names the side that stays kept ("in" = the clip to the right of the
   * edge, "out" = the clip to the left), which is what decides whether the move
   * cuts or reclaims. Edges are addressed by time, not clip index, because a
   * trim can merge or split clips mid-drag and renumber them.
   */
  resizeDeletion: (previous:TimeRange,next:TimeRange)=>void;
  trimEdge: (edge: "in" | "out", from: number, to: number) => void;
  setSelectedClipIndex: (index: number | null) => void;
  setSelectedCutIndex: (index: number | null) => void;
  setSelectedWords: (ids: number[]) => void;
  /** Start a drag gesture so subsequent edits share one undo entry. */
  beginGesture: () => void;
  /** End the current drag gesture. */
  endGesture: () => void;
  undo: () => void;
  redo: () => void;
  toggleShowDeleted: () => void;
  setCurrentTime: (t: number) => void;
  seekTo: (t: number) => void;
  setPlaying: (p: boolean) => void;
  setVideoEl: (el: HTMLMediaElement | null) => void;
  /** Play/pause, skipping out of cut ranges and restarting from the start if parked at the end. */
  togglePlayback: () => void;
  setExportUrl: (url: string | null) => void;
  setExportOpen: (open: boolean) => void;
  reset: () => void;
}

function bumpAutosave() {
  // Dynamic import avoids a circular dependency with lib/autosave.ts.
  void import("./autosave").then((m) => m.scheduleProjectAutosave());
}

/**
 * How many undo steps to keep.
 *
 * Snapshots share structure with the live state, but every edit replaces the
 * words array wholesale, so each entry pins a distinct copy â€” on an hour-long
 * transcript that is a few megabytes per step. Unbounded, a long editing
 * session grows without limit and never gives any of it back. A hundred steps
 * is far more than anyone walks back through interactively.
 */
const MAX_UNDO_STEPS = 100;

/** Append to the undo stack, dropping the oldest entries past the cap. */
function pushHistory(past: EditSnapshot[], entry: EditSnapshot): EditSnapshot[] {
  const next = [...past, entry];
  return next.length > MAX_UNDO_STEPS ? next.slice(next.length - MAX_UNDO_STEPS) : next;
}

function snapshotOf(s: {
  words: Word[];
  speakers: SpeakerInfo[];
  manualCuts: ManualCut[];
  sceneBoundaries: SceneBoundary[];
  agentInstructions:AgentInstructions;markers:ProjectMarker[];phrases:PhraseGroup[];clipNames:ClipName[];captionSettings:CaptionSettings;
}): EditSnapshot {
  return {
    agentInstructions:s.agentInstructions,captionSettings:s.captionSettings,markers:s.markers,phrases:s.phrases,clipNames:s.clipNames,
    words: s.words,
    speakers: s.speakers,
    manualCuts: s.manualCuts,
    sceneBoundaries: s.sceneBoundaries,
  };
}

function snapshotsEqual(a: EditSnapshot, b: EditSnapshot): boolean {
  return (
    a.agentInstructions === b.agentInstructions && a.captionSettings === b.captionSettings && a.markers === b.markers && a.phrases === b.phrases && a.clipNames === b.clipNames &&
    a.words === b.words &&
    a.speakers === b.speakers &&
    a.manualCuts === b.manualCuts &&
    a.sceneBoundaries === b.sceneBoundaries
  );
}

function maxId(items: Array<{ id: number }>, fallback = 1): number {
  return items.reduce((m, x) => Math.max(m, x.id), fallback - 1) + 1;
}

function pushEdit(
  get: () => EditorState,
  set: (
    partial:
      | Partial<EditorState>
      | ((s: EditorState) => Partial<EditorState>)
  ) => void,
  next: Partial<
    Pick<
      EditorState,
      | "agentInstructions"
      | "captionSettings"
      | "markers"
      | "phrases"
      | "clipNames"
      | "words"
      | "speakers"
      | "manualCuts"
      | "sceneBoundaries"
      | "selectedClipIndex"
      | "selectedCutIndex"
      | "selectedWordIds"
      | "nextManualCutId"
      | "nextBoundaryId"
    >
  >
) {
  const s = get();
  if (s.aiMode && !next.agentInstructions) return;
  if (s.gestureActive) {
    // Coalesce into the snapshot already pushed by beginGesture.
    set({ future: [], ...next });
  } else {
    set({
      past: pushHistory(s.past, snapshotOf(s)),
      future: [],
      ...next,
    });
  }
  bumpAutosave();
}

export const useEditorStore = create<EditorState>((set, get) => ({
  videoFile: null,
  mediaUrl: null,
  mediaKind: null,
  duration: 0,
  captionSettings:normalizeCaptions(),captionStyleOpen:false,waveform: null,acousticAnalysis:null,silenceJob:null,silenceSettings:normalizeSilenceSettings(),
  hasAudio: false,
  source: "base",
  transcriptLanguage: DEFAULT_TRANSCRIPT_LANGUAGE,
  pendingTranscript: null,
  projectId: null, activeVersionId: null, versionTransitioning:false,
  jobState: null,
  transcriptImportId: null, transcriptionResultKey: null, transcriptionChunks: [], sourceAudio: null,
  projectName: '', projectThumbnail: null, saveState: 'saved', saveError: null, lastSavedAt: null,
  skipTranscription: false,

  status: "idle",
  progress: { message: "", value: null },
  partialText: "",
  error: null,

  words: [],
  speakers: [],
  manualCuts: [],
  sceneBoundaries: [],
      agentInstructions:emptyAgentInstructions(),agentResponseNotes:"",decisionFeedback:{},aiMode:false,selectedAgentId:null,selectedMarkerId:null,markers: [],phrases: [],clipNames: [],selectionAnchor:null,selectionAnchorIds:[],transcriptView:"clips",
  showDeleted: true,
  skipDeletions: true,
  past: [],
  future: [],
  selectedClipIndex: null,
  selectedCutIndex: null,
  selectedWordIds: [],
  nextManualCutId: 1,
  nextBoundaryId: 1,
  gestureActive: false,

  currentTime: 0,
  playing: false,
  videoEl: null,

  exportUrl: null,
  exportOpen: false,

  loadVideo: (file, options) => {
    const kind = detectMediaKind(file);
    if (!kind) return;
    const imported = options?.words;
    if (imported && imported.length === 0) return;
    const prev = get().mediaUrl;
    if (prev) URL.revokeObjectURL(prev);
    const current = get().source;
    const speakers = imported
      ? speakersFromWords(imported, options?.speakers ?? [])
      : [];
    set({
      sourceAudio: null,
      videoFile: file,
      mediaUrl: URL.createObjectURL(file),
      mediaKind: kind,
      projectId: null, activeVersionId: null, versionTransitioning:false,
      jobState: null,
      transcriptImportId: null, transcriptionResultKey: null,
      projectName: file.name.replace(/\.[^.]+$/, ''), projectThumbnail: null, saveState: 'pending', saveError: null, lastSavedAt: null,
      skipTranscription: true,
      source: imported ? "import" : isModelId(current) ? current : "base",
      pendingTranscript: null,
      status: "preparing",
      progress: {
        message: imported
          ? en["progress.loadingMedia"]
          : en["progress.loadingMediaEngine"],
        value: null,
      },
      words: imported ? imported : [],
      speakers,
      manualCuts: [],
      sceneBoundaries: [],
      agentInstructions:emptyAgentInstructions(),agentResponseNotes:"",decisionFeedback:{},aiMode:false,selectedAgentId:null,selectedMarkerId:null,markers: [],phrases: [],clipNames: [],selectionAnchor:null,selectionAnchorIds:[],transcriptView:"clips",
      past: [],
      future: [],
      selectedClipIndex: null,
      selectedCutIndex: null,
      selectedWordIds: [],
      nextManualCutId: 1,
      nextBoundaryId: 1,
      gestureActive: false,
      partialText: "",
      error: null,
      currentTime: 0,
      exportUrl: null,
      captionSettings:normalizeCaptions(),captionStyleOpen:false,waveform: null,acousticAnalysis:null,silenceJob:null,silenceSettings:normalizeSilenceSettings(),
      hasAudio: false,
      duration: 0,
    });
    bumpAutosave();
    void import('./thumbnail').then(m=>m.projectThumbnail(file)).then(thumbnail=>{
      if(get().videoFile===file && thumbnail){set({projectThumbnail:thumbnail});bumpAutosave();}
    });
  },

  openProject: async (id) => {
    await import('./autosave').then(m=>m.flushProjectAutosave());
    const record = await getProject(id);
    if (!record) throw new Error(en["error.projectMissing"]);
    const file = fileFromProject(record);
    const prev = get().mediaUrl;
    if (prev) URL.revokeObjectURL(prev);
    const manualCuts = record.manualCuts ?? [];
    const sceneBoundaries = record.sceneBoundaries ?? [];
    const speakers = speakersFromWords(record.words, record.speakers ?? []);
    set({
      videoFile: file,
      mediaUrl: isReferencedMedia(file)?file.url:URL.createObjectURL(file),
      mediaKind: record.mediaKind,
      duration: record.duration,
      source: isTranscriptSource(record.source) ? record.source : "base",
      transcriptLanguage: isTranscriptLanguage(record.transcriptLanguage)
        ? record.transcriptLanguage
        : DEFAULT_TRANSCRIPT_LANGUAGE,
      projectId: record.id, activeVersionId: record.activeVersionId ?? "original",
      jobState: null,
      transcriptImportId: record.transcriptImportId ?? null, transcriptionResultKey: record.transcriptionResultKey ?? null, transcriptionChunks: record.transcriptionChunks ?? [], sourceAudio: record.sourceAudio ?? null,
      projectName: record.name, projectThumbnail: record.thumbnail ?? null, saveState: "saved", saveError:null, lastSavedAt:record.updatedAt,
      skipTranscription: record.transcriptionComplete !== false,
      pendingTranscript: null,
      status: "preparing",
      progress: { message: en["progress.loadingMediaEngine"], value: null },
      words: record.words,
      speakers,
      manualCuts,
      sceneBoundaries,
      agentInstructions:record.agentInstructions??emptyAgentInstructions(),agentResponseNotes:record.agentResponseNotes??"",decisionFeedback:collectDecisionFeedback(record.markers??[],record.decisionFeedback),aiMode:false,selectedAgentId:null,selectedMarkerId:null,markers:(record.markers??[]).filter(m=>Number.isFinite(m.time)&&m.time>=0&&m.time<=record.duration),phrases: record.phrases??[],clipNames:record.clipNames??[],selectionAnchor:null,selectionAnchorIds:[],transcriptView:record.transcriptView??"clips",
      showDeleted: record.showDeleted,
      skipDeletions: record.skipDeletions ?? true,
      past: [],
      future: [],
      selectedClipIndex: null,
      selectedCutIndex: null,
      selectedWordIds: [],
      nextManualCutId: maxId(manualCuts, 1),
      nextBoundaryId: maxId(sceneBoundaries, 1),
      partialText: "",
      error: null,
      currentTime: record.currentTime ?? 0,
      playing: false,
      exportUrl: null,
      exportOpen: false,
      waveform: null,acousticAnalysis:null,silenceJob:null,silenceSettings:normalizeSilenceSettings(record.silenceSettings),captionSettings:normalizeCaptions(record.captionSettings),captionStyleOpen:false,
      hasAudio: false,
    });
  },

  removeProject: async (id) => {
    await deleteProject(id);
    if (get().projectId === id) {
      get().reset();
    }
  },

  setSource: (source) => {
    if (isModelId(source)) {
      saveModelPreference(source);
      const transcriptLanguage=compatibleLanguage(MODELS[source].capabilities,get().transcriptLanguage);
      saveTranscriptLanguagePreference(transcriptLanguage);
      set({ source, pendingTranscript: null, transcriptLanguage });
    } else {
      set({ source });
    }
  },
  setTranscriptLanguage: (transcriptLanguage) => {
    saveTranscriptLanguagePreference(transcriptLanguage);
    set({ transcriptLanguage });
  },
  setPendingTranscript: (pendingTranscript) => set({ pendingTranscript }),
  setDuration: (duration) => {
    set({ duration });
    if (get().videoFile) bumpAutosave();
  },
  setAudio: (audio) =>
    set({
      waveform: audio && audio.length > 0 ? buildWaveformPeaks(audio) : null,
      hasAudio: audio !== null,
    }),
  setStatus: (status) => {
    set({ status });
    bumpAutosave();
  },
  setProgress: (progress) => set({ progress }),
  setPartialText: (partialText) => set({ partialText }),
  setError: (message) => set({ status: "error", error: message }),
  setWords: (words, speakers) => {
    set({
      words,
      speakers: speakersFromWords(words, speakers ?? []),
      manualCuts: [],
      sceneBoundaries: [],
      phrases: [],clipNames: [],selectionAnchor:null,selectionAnchorIds:[],transcriptView:"clips",
      past: [],
      future: [],
      selectedClipIndex: null,
      selectedCutIndex: null,
      selectedWordIds: [],
    });
    if (get().status === "ready") bumpAutosave();
  },
  importWords: (words, speakers) => {
    if (words.length === 0) return;
    const state=get();
    const { status } = state;
    if (
      status !== "ready" &&
      status !== "error" &&
      status !== "transcribing"
    ) {
      return;
    }
    // Stop Whisper if it was still running.
    void import("@/hooks/useTranscriber").then((m) => m.cancelTranscription());
    // Word-owned deletions must survive replacement of those word identities.
    // Preserve the exact source-time edit as manual ranges before importing text.
    let nextCutId=state.nextManualCutId;
    const preservedCuts=getCutRanges(state.words,state.duration,state.manualCuts).map(range=>({...range,id:nextCutId++}));
    set({
      words,
      speakers: speakersFromWords(words, speakers ?? []),
      transcriptImportId: crypto.randomUUID(),
      manualCuts: preservedCuts,
      nextManualCutId: nextCutId,
      phrases: [],selectionAnchor:null,selectionAnchorIds:[],
      past: [],
      future: [],
      selectedClipIndex: null,
      selectedCutIndex: null,
      selectedWordIds: [],
      partialText: "",
      error: null,
      status: "ready",
      progress: { message: "", value: null },
      skipTranscription: true,
      source: "import",
    });
    bumpAutosave();
  },

  renameSpeaker: (id, name) => {
    const { speakers } = get();
    const next = renameSpeakerEntry(speakers, id, name);
    if (next === speakers) return;
    pushEdit(get, set, { speakers: next });
  },

  addSpeaker: (name) => {
    const { speakers } = get();
    const trimmed = name?.trim();
    if (trimmed) {
      const existing = findSpeakerByName(speakers, trimmed);
      if (existing) return existing.id;
    }
    const { speakers: next, id } = addSpeakerEntry(speakers, name);
    pushEdit(get, set, { speakers: next });
    return id;
  },

  reassignWordsToSpeaker: (ids, toSpeaker) => {
    if (ids.length === 0) return;
    const s = get();
    const words = reassignWords(s.words, ids, toSpeaker);
    if (words === s.words) return;
    const speakers = speakersFromWords(words, s.speakers);
    pushEdit(get, set, { words, speakers });
  },

  changeTurnSpeaker: (wordIds, toSpeaker, name) => {
    if (wordIds.length === 0) return;
    const s = get();
    let speakers = s.speakers;
    let targetId: number;
    if (toSpeaker === "new") {
      const added = addSpeakerEntry(speakers, name);
      speakers = added.speakers;
      targetId = added.id;
    } else {
      targetId = toSpeaker;
      if (name && name.trim()) {
        speakers = renameSpeakerEntry(speakers, targetId, name);
      } else if (!speakers.some((sp) => sp.id === targetId)) {
        speakers = speakersFromWords(
          s.words,
          [...speakers, { id: targetId, name: `Speaker ${targetId + 1}` }]
        );
      }
    }
    const words = reassignWords(s.words, wordIds, targetId);
    if (words === s.words && speakers === s.speakers) return;
    pushEdit(get, set, {
      words,
      speakers: speakersFromWords(words, speakers),
    });
  },

  moveSpeakerLabel: (turnStartWordId, targetWordId) => {
    const { words } = get();
    const next = moveSpeakerBoundary(words, turnStartWordId, targetWordId);
    if (!next) return;
    pushEdit(get, set, { words: next });
  },

  replaceSpeakerInProject: (fromId, toId) => {
    const s = get();
    const result = replaceSpeakerEntry(s.words, s.speakers, fromId, toId);
    if (!result) return;
    pushEdit(get, set, {
      words: result.words,
      speakers: result.speakers,
    });
  },

  removeSpeakerFromProject: (id) => {
    const s = get();
    const result = removeSpeakerEntry(s.words, s.speakers, id);
    if (!result) return;
    pushEdit(get, set, {
      words: result.words,
      speakers: result.speakers,
    });
  },

  deleteWords: (ids) => {
    if (ids.length === 0) return;
    const { words } = get();
    const idSet = new Set(ids);
    pushEdit(get, set, {
      words: words.map((w) =>
        idSet.has(w.id) && !w.deleted ? { ...w, deleted: true } : w
      ),
      selectedCutIndex: null,
    });
  },
  cutRanges: (ranges) => {
    const usable = ranges.filter((r) => r.end - r.start > 1e-4);
    if (usable.length === 0) return;
    const s = get();
    let words = s.words;
    let manualCuts = s.manualCuts;
    let nextManualCutId = s.nextManualCutId;
    for (const r of usable) {
      const added = addManualCut(manualCuts, r.start, r.end, nextManualCutId);
      manualCuts = added.cuts;
      nextManualCutId = added.nextId;
      words = deleteWordsCoveredBy(words, r.start, r.end);
    }
    pushEdit(get, set, {
      words,
      manualCuts,
      nextManualCutId,
      selectedClipIndex: null,
      selectedCutIndex: null,
      selectedWordIds: [],
    });
  },
  restoreRanges: (ranges) => {
    const s = get();
    const result = restoreRangesResult(
      s.words,
      s.manualCuts,
      ranges,
      s.nextManualCutId
    );
    if (!result) return;
    pushEdit(get, set, {
      words: result.words,
      manualCuts: result.manualCuts,
      nextManualCutId: result.nextCutId,
      selectedClipIndex: null,
      selectedCutIndex: null,
      selectedWordIds: [],
    });
  },
  deleteSelectedClip: () => {
    const s = get();
    if (s.selectedClipIndex == null || s.duration <= 0) return false;
    const cuts = getCutRanges(s.words, s.duration, s.manualCuts);
    const clips = getClipSegments(
      getKeepRanges(cuts, s.duration),
      s.sceneBoundaries
    );
    const clip = clips.find((c) => c.index === s.selectedClipIndex);
    if (!clip || clip.end - clip.start <= 1e-4) return false;
    get().cutRanges([{ start: clip.start, end: clip.end }]);
    return true;
  },
  restoreSelectedCut: () => {
    const s = get();
    if (s.selectedCutIndex == null || s.duration <= 0) return false;
    const cuts = getCutRanges(s.words, s.duration, s.manualCuts);
    const cut = cuts[s.selectedCutIndex];
    if (!cut || cut.end - cut.start <= 1e-4) return false;
    get().restoreRanges([{ start: cut.start, end: cut.end }]);
    return true;
  },
  restoreWords: (ids) => {
    if (ids.length === 0) return;
    const s = get();
    const idSet = new Set(ids);
    const restored = s.words.filter((w) => idSet.has(w.id));
    if (restored.length === 0) return;

    // Pull manual cuts off the restored words so transcript restore also
    // brings the audio back (trim-created cuts would otherwise remain).
    let manualCuts = s.manualCuts;
    let nextManualCutId = s.nextManualCutId;
    for (const w of restored) {
      const shrunk = shrinkManualCuts(
        manualCuts,
        w.start,
        w.end,
        nextManualCutId
      );
      manualCuts = shrunk.cuts;
      nextManualCutId = shrunk.nextId;
    }

    const words = s.words.map((w) =>
      idSet.has(w.id) ? { ...w, deleted: false } : w
    );

    pushEdit(get, set, {
      words,
      manualCuts,
      nextManualCutId,
      selectedCutIndex: null,
    });
  },
  correctWords: (ids,text)=>{
    const s=get();const chosen=new Set(ids);if(s.words.filter(w=>chosen.has(w.id)).map(w=>w.text).join(" ")===text.trim())return;const blocks=transcriptBlocks(s.words,getCutRanges(s.words,s.duration,s.manualCuts),s.sceneBoundaries,s.duration);
    let words=replaceTimedText(s.words,ids,text,blocks);
    const oldIds=new Set(s.words.map(w=>w.id)),replacement=words.filter(w=>!oldIds.has(w.id));
    const touched=s.phrases.filter(g=>g.wordIds.some(id=>chosen.has(id)));
    let phrases=s.phrases;
    if(touched.length){
      const members=new Set(touched.flatMap(g=>g.wordIds));
      const wordIds=words.filter(w=>!w.transcriptRemoved&&(members.has(w.id)||replacement.some(r=>r.id===w.id))).map(w=>w.id);
      const original=s.words.filter(w=>!w.transcriptRemoved&&(members.has(w.id)||chosen.has(w.id)));
      words=spacePhraseWords(words,wordIds,Math.min(...original.map(w=>w.start)),Math.max(...original.map(w=>w.end)));
      phrases=[...s.phrases.filter(g=>!touched.includes(g)),{...touched[0],wordIds}];
    }
    pushEdit(get,set,{words,phrases,selectedWordIds:[]});
  },
  removeTranscriptWords:ids=>{const s=get(),chosen=new Set(ids);if(!s.words.some(w=>chosen.has(w.id)&&!w.transcriptRemoved))return;
    pushEdit(get,set,{words:s.words.map(w=>chosen.has(w.id)?{...w,transcriptRemoved:true}:w),selectedWordIds:[]});
  },
  moveText:(ids,delta)=>{const s=get(),selected=new Set(ids),members=s.words.filter(w=>selected.has(w.id)&&!w.transcriptRemoved);if(!members.length||!Number.isFinite(delta))return;
    const start=Math.min(...members.map(w=>w.start)),end=Math.max(...members.map(w=>w.end));
    const blocks=transcriptBlocks(s.words,getCutRanges(s.words,s.duration,s.manualCuts),s.sceneBoundaries,s.duration);
    const block=blocks.find(b=>b.kind==='clip'&&b.start<=start+1e-7&&b.end>=end-1e-7);if(!block||members.some(w=>w.deleted))return;
    const neighbors=s.words.filter(w=>!selected.has(w.id)&&!w.transcriptRemoved);
    const lo=Math.max(block.start,...neighbors.filter(w=>w.end<=start).map(w=>w.end)),hi=Math.min(block.end,...neighbors.filter(w=>w.start>=end).map(w=>w.start));
    delta=Math.max(lo-start,Math.min(hi-end,delta));if(Math.abs(delta)<1e-7)return;
    pushEdit(get,set,{words:s.words.map(w=>selected.has(w.id)&&!w.transcriptRemoved?{...w,start:w.start+delta,end:w.end+delta,correction:w.correction?{...w.correction,timing:'approximate' as const}:{sourceWordIds:[w.id],sourceStart:w.start,sourceEnd:w.end,originalText:w.text,timing:'approximate' as const}}:w).sort((a,b)=>a.start-b.start||a.id-b.id)});
  },
  applyWordAlignment:(selection,result)=>{const s=get();const blocks=transcriptBlocks(s.words,getCutRanges(s.words,s.duration,s.manualCuts),s.sceneBoundaries,s.duration);const words=applyAlignment(s.words,selection,result,blocks);pushEdit(get,set,{words});},
  addNote:(time,end)=>get().addMarker(time,end),
  selectNote:id=>{const s=get(),marker=s.markers.find(m=>m.id===id);set({selectedMarkerId:id});if(marker)s.seekTo(marker.time);},
  updateNote:(id,patch)=>get().updateMarker(id,patch),
  removeNote:id=>get().removeMarker(id),
  setBrief:text=>get().setAgentInstructions({...get().agentInstructions,brief:text}),
  reviewAgentDecision:(id,status)=>{const s=get(),next=reviewAgentDecisionData({words:s.words,manualCuts:s.manualCuts,markers:s.markers,phrases:s.phrases},id,status);pushEdit(get,set,{...next,agentInstructions:s.agentInstructions});},
  undoAgentDecision:id=>get().reviewAgentDecision(id,'rejected'),
  addDecisionFeedback:(id,value)=>{const s=get();if(typeof value.comment!=='string'||(value.rating!==undefined&&!['up','down'].includes(value.rating)))throw Error('Invalid decision feedback.');if(!s.markers.some(m=>(m.decision?.id??m.id)===id)&&!s.manualCuts.some(c=>c.agent?.proposalId===id)&&!s.decisionFeedback[id])throw Error('Decision no longer exists.');if(!value.rating&&!value.comment.trim())return;const feedback={id:crypto.randomUUID(),at:Date.now(),rating:value.rating,comment:value.comment.trim()};set({decisionFeedback:{...s.decisionFeedback,[id]:[...(s.decisionFeedback[id]??[]),feedback]}});bumpAutosave();},
  setCaptionSettings:patch=>{const s=get();const captionSettings=normalizeCaptions({...s.captionSettings,...patch});if(JSON.stringify(captionSettings)!==JSON.stringify(s.captionSettings))pushEdit(get,set,{captionSettings});},
  setSilenceSettings:value=>{set({silenceSettings:normalizeSilenceSettings({...get().silenceSettings,...value})});bumpAutosave();},
  setTranscriptView:transcriptView=>{set({transcriptView});bumpAutosave();},
  selectWordSpan:(anchor,target)=>{const s=get();set({selectionAnchor:anchor,selectionAnchorIds:[anchor],selectedWordIds:selectedRange(s.words,anchor,[target]),selectedClipIndex:null,selectedCutIndex:null});},
  selectWordRange:(ids,extend=false)=>{const s=get();const anchor=extend?s.selectionAnchor??ids[0]:ids[0];const anchorIds=extend&&s.selectionAnchor!==null?(s.selectionAnchorIds.includes(anchor)?s.selectionAnchorIds:[anchor]):ids;set({selectionAnchor:anchor??null,selectionAnchorIds:anchorIds,selectedWordIds:extend?selectedRange(s.words,anchor,[...anchorIds,...ids]):ids,selectedClipIndex:null,selectedCutIndex:null});},
  setAgentInstructions:value=>{const s=get();validateAgentInstructions(value,s.duration);for(const old of s.agentInstructions.hints){if(!old.editLocked)continue;const next=value.hints.find(h=>h.id===old.id);if(!next||(next.editLocked!==false&&JSON.stringify(old)!==JSON.stringify(next)))throw Error('Unlock this note before editing it.');}pushEdit(get,set,{agentInstructions:value});},
  setAiMode:enabled=>{set({aiMode:enabled,selectedWordIds:[],selectedCutIndex:null,selectedClipIndex:null,selectedMarkerId:null});if(enabled&&typeof window!=="undefined")window.dispatchEvent(new Event("rescript:show-ai"));},
  reviewAgentProposal:(id,status)=>get().reviewAgentDecision(id,status),
  closeSelectedTextGaps:()=>{const s=get();const blocks=transcriptBlocks(s.words,getCutRanges(s.words,s.duration,s.manualCuts),s.sceneBoundaries,s.duration);const gaps=selectedTextGaps(s.words,s.selectedWordIds,blocks),targets=new Map(gaps.map(g=>[g.leftId,g.end]));
    if(targets.size)pushEdit(get,set,{words:s.words.map(w=>targets.has(w.id)?{...w,end:targets.get(w.id)!,correction:w.correction?{...w.correction,timing:'approximate' as const}:{sourceWordIds:[w.id],sourceStart:w.start,sourceEnd:w.end,originalText:w.text,timing:'approximate' as const}}:w)});
  },
  addMarker:(time,end)=>{const s=get();if(!Number.isFinite(time)||s.duration<=0)return;
    const start=Math.max(0,Math.min(s.duration,time));
    if(end!==undefined&&(!Number.isFinite(end)||end<start||end>s.duration))return;
    const marker:ProjectMarker={id:crypto.randomUUID(),time:start,...(end===undefined||end===start?{}:{end}),name:'',description:'',author:'human'};
    pushEdit(get,set,{agentInstructions:s.agentInstructions,markers:[...s.markers,marker].sort((a,b)=>a.time-b.time)});set({selectedMarkerId:marker.id});},
  updateMarker:(id,patch)=>{const s=get();const old=s.markers.find(m=>m.id===id);if(!old)return;if(old.editLocked&&patch.editLocked!==false)throw Error('Unlock this note before editing it.');const next=updateMarkerBounds(old,patch,s.duration);if(!next)return;
    if(JSON.stringify(next)===JSON.stringify(old))return;
    pushEdit(get,set,{markers:s.markers.map(m=>m.id===id?next:m).sort((a,b)=>a.time-b.time)});},
  removeMarker:id=>{const s=get();if(s.markers.some(m=>m.id===id&&m.editLocked))throw Error('Unlock this note before removing it.');if(s.markers.some(m=>m.id===id))pushEdit(get,set,{markers:s.markers.filter(m=>m.id!==id)});if(s.selectedMarkerId===id)set({selectedMarkerId:null});},

  toggleSelectedPhrase:()=>{const s=get();const ids=new Set(s.selectedWordIds);const exact=s.phrases.some(g=>g.wordIds.length===ids.size&&g.wordIds.every(id=>ids.has(id)));if(exact)s.ungroupSelectedPhrase();else s.groupSelectedPhrase();},
  groupSelectedPhrase:()=>{const s=get();const blocks=transcriptBlocks(s.words,getCutRanges(s.words,s.duration,s.manualCuts),s.sceneBoundaries,s.duration);const phrases=groupPhrase(s.words,s.phrases,s.selectedWordIds,blocks,crypto.randomUUID());const members=s.words.filter(w=>s.selectedWordIds.includes(w.id));pushEdit(get,set,{phrases,words:spacePhraseWords(s.words,s.selectedWordIds,Math.min(...members.map(w=>w.start)),Math.max(...members.map(w=>w.end)))});},
  ungroupSelectedPhrase:()=>{const s=get();const selected=new Set(s.selectedWordIds);let words=s.words;const removed=s.phrases.filter(g=>g.wordIds.some(id=>selected.has(id)));if(!removed.length)return;for(const g of removed){const members=words.filter(w=>g.wordIds.includes(w.id));if(members.length)words=spacePhraseWords(words,g.wordIds,Math.min(...members.map(w=>w.start)),Math.max(...members.map(w=>w.end)));}pushEdit(get,set,{words,phrases:s.phrases.filter(g=>!removed.includes(g))});},
  renameClip:(time,name)=>{const s=get();const block=transcriptBlocks(s.words,getCutRanges(s.words,s.duration,s.manualCuts),s.sceneBoundaries,s.duration).find(b=>b.kind==='clip'&&b.start<=time&&b.end>time);if(!block)return;const retained=s.clipNames.filter(n=>n.time<block.start||n.time>=block.end);pushEdit(get,set,{clipNames:name.trim()?[...retained,{id:crypto.randomUUID(),time:(block.start+block.end)/2,name:name.trim()}]:retained});},
  splitBeforeSelection:()=>{const s=get();const selected=new Set(s.selectedWordIds);const first=s.words.find(w=>selected.has(w.id));if(!first)return false;const cuts=getCutRanges(s.words,s.duration,s.manualCuts);if(!canSplitAt(first.start,s.duration,cuts,s.sceneBoundaries))return false;pushEdit(get,set,{sceneBoundaries:[...s.sceneBoundaries,{id:s.nextBoundaryId,time:first.start}].sort((a,b)=>a.time-b.time),nextBoundaryId:s.nextBoundaryId+1});return true;},
  adjustPhraseBounds:(ids,start,end)=>{const s=get();const members=s.words.filter(w=>ids.includes(w.id));if(members.length<2)return;const lo=Math.min(...members.map(w=>w.start)),hi=Math.max(...members.map(w=>w.end));const block=transcriptBlocks(s.words,getCutRanges(s.words,s.duration,s.manualCuts),s.sceneBoundaries,s.duration).find(b=>b.kind==='clip'&&b.start<=lo+1e-7&&b.end>=hi-1e-7);if(!block)return;start=Math.max(block.start,Math.min(start,block.end-.02));end=Math.min(block.end,Math.max(end,start+.02));if(Math.abs(start-lo)<1e-7&&Math.abs(end-hi)<1e-7)return;pushEdit(get,set,{words:spacePhraseWords(s.words,ids,start,end)});},
  adjustWordBounds: (id,start,end)=>{const s=get();const words=applyWordBounds(s.words,id,start,end,s.duration);if(words)pushEdit(get,set,{words});},
  splitAtPlayhead: () => {
    const s = get();
    const t = s.currentTime;
    const cuts = getCutRanges(s.words, s.duration, s.manualCuts);
    if (!canSplitAt(t, s.duration, cuts, s.sceneBoundaries)) return false;
    const id = s.nextBoundaryId;
    pushEdit(get, set, {
      sceneBoundaries: [...s.sceneBoundaries, { id, time: t }].sort(
        (a, b) => a.time - b.time
      ),
      nextBoundaryId: id + 1,
    });
    return true;
  },

  removeSceneBoundary: (id) => {
    const { sceneBoundaries } = get();
    if (!sceneBoundaries.some((b) => b.id === id)) return;
    pushEdit(get, set, {
      sceneBoundaries: sceneBoundaries.filter((b) => b.id !== id),
      selectedClipIndex: null,
      selectedCutIndex: null,
    });
  },

  resizeDeletion:(previous,next)=>{
    const s=get();const start=Math.max(0,next.start),end=Math.min(s.duration,next.end);if(!Number.isFinite(start)||!Number.isFinite(end)||end-start<.02)return;
    const restored=restoreRangesResult(s.words,s.manualCuts,[previous],s.nextManualCutId);if(!restored)return;
    const added=addManualCut(restored.manualCuts,start,end,restored.nextCutId);
    const words=deleteWordsCoveredBy(restored.words,start,end),cuts=getCutRanges(words,s.duration,added.cuts);
    pushEdit(get,set,{words,manualCuts:added.cuts,nextManualCutId:added.nextId,selectedWordIds:[],selectedClipIndex:null,selectedCutIndex:cuts.findIndex(c=>c.start<=start&&c.end>=end)});
  },
  trimEdge: (edge, from, to) => {
    const s = get();
    const result = trimEdgeResult(
      s.words,
      s.manualCuts,
      edge,
      from,
      to,
      s.nextManualCutId
    );
    if (!result) return;

    // A split point sitting on the dragged edge *is* that edge â€” it has to move
    // with it, or the span the drag reclaims becomes an orphan clip.
    const sceneBoundaries = carrySceneBoundaries(s.sceneBoundaries, from, to);

    // Clip indices shift whenever a trim merges or splits keep ranges, so
    // re-find the clip that owns the moved edge instead of keeping an index.
    const clips = getClipSegments(
      getKeepRanges(
        getCutRanges(result.words, s.duration, result.manualCuts),
        s.duration
      ),
      sceneBoundaries
    );
    const owner =
      clips.find((c) => Math.abs((edge === "in" ? c.start : c.end) - to) < 1e-3) ??
      clips.find((c) => to >= c.start && to <= c.end);

    pushEdit(get, set, {
      words: result.words,
      manualCuts: result.manualCuts,
      sceneBoundaries,
      nextManualCutId: result.nextCutId,
      selectedClipIndex: owner?.index ?? s.selectedClipIndex,
      selectedCutIndex: null,
    });
  },

  setSelectedClipIndex: (selectedClipIndex) =>
    set({
      selectedClipIndex,
      ...(selectedClipIndex != null ? { selectedCutIndex: null } : {}),
    }),

  setSelectedCutIndex: (selectedCutIndex) =>
    set({
      selectedCutIndex,
      ...(selectedCutIndex != null ? { selectedClipIndex: null } : {}),
    }),

  setSelectedWords: (selectedWordIds) =>
    set({
      selectedWordIds,
      // A fresh word selection from the transcript supersedes a prior cut pick.
      // Timeline cut-word clicks re-select the cut afterward.
      ...(selectedWordIds.length > 0 ? { selectedCutIndex: null } : {}),
    }),

  beginGesture: () => {
    const s = get();
    if (s.gestureActive) return;
    set({
      gestureActive: true,
      past: pushHistory(s.past, snapshotOf(s)),
      future: [],
    });
  },
  endGesture: () => {
    const s = get();
    if (!s.gestureActive) return;
    const last = s.past[s.past.length - 1];
    if (last && snapshotsEqual(last, snapshotOf(s))) {
      // No net change â€” drop the empty undo entry.
      set({ gestureActive: false, past: s.past.slice(0, -1) });
    } else {
      set({ gestureActive: false });
      bumpAutosave();
    }
  },

  undo: () => {
    const { past, future, words, speakers, manualCuts, sceneBoundaries,markers,phrases,clipNames,captionSettings,agentInstructions } =
      get();
    if (past.length === 0) return;
    const prev = past[past.length - 1];
    set({
      agentInstructions:prev.agentInstructions??emptyAgentInstructions(),captionSettings:normalizeCaptions(prev.captionSettings),markers:prev.markers??[],phrases:prev.phrases??[],clipNames:prev.clipNames??[],selectionAnchor:null,selectionAnchorIds:[],
      words: prev.words,
      speakers: prev.speakers,
      manualCuts: prev.manualCuts,
      sceneBoundaries: prev.sceneBoundaries,
      past: past.slice(0, -1),
      future: [
        { words, speakers, manualCuts, sceneBoundaries,markers,phrases,clipNames,captionSettings,agentInstructions },
        ...future,
      ],
      selectedClipIndex: null,
      selectedCutIndex: null,
      selectedWordIds: [],
      gestureActive: false,
    });
    bumpAutosave();
  },
  redo: () => {
    const { past, future, words, speakers, manualCuts, sceneBoundaries,markers,phrases,clipNames,captionSettings,agentInstructions } =
      get();
    if (future.length === 0) return;
    const next = future[0];
    set({
      agentInstructions:next.agentInstructions??emptyAgentInstructions(),captionSettings:normalizeCaptions(next.captionSettings),markers:next.markers??[],phrases:next.phrases??[],clipNames:next.clipNames??[],selectionAnchor:null,selectionAnchorIds:[],
      words: next.words,
      speakers: next.speakers,
      manualCuts: next.manualCuts,
      sceneBoundaries: next.sceneBoundaries,
      future: future.slice(1),
      past: pushHistory(past, { words, speakers, manualCuts, sceneBoundaries,markers,phrases,clipNames,captionSettings,agentInstructions }),
      selectedClipIndex: null,
      selectedCutIndex: null,
      selectedWordIds: [],
      gestureActive: false,
    });
    bumpAutosave();
  },
  toggleSkipDeletions: () => {set(s=>({skipDeletions:!s.skipDeletions}));bumpAutosave();},
  toggleShowDeleted: () => {
    set((s) => ({ showDeleted: !s.showDeleted }));
    bumpAutosave();
  },

  setCurrentTime: (currentTime) => set({ currentTime }),
  seekTo: (time) => {
    const media = get().videoEl;
    if (media) media.currentTime = time;
    set({ currentTime: time });
  },
  setPlaying: (playing) => set({ playing }),
  setVideoEl: (videoEl) => set({ videoEl }),
  togglePlayback: () => {
    const s = get();
    const media = s.videoEl;
    if (!media) return;
    if (media.paused) {
      const cuts = getCutRanges(s.words, s.duration, s.manualCuts);
      const cut = s.skipDeletions ? cutRangeAt(media.currentTime, cuts) : null;
      if (cut) media.currentTime = cut.end + PLAYHEAD_EPSILON_S;
      if (media.currentTime >= media.duration - 0.05) media.currentTime = 0;
      void media.play();
    } else {
      media.pause();
    }
  },
  setExportUrl: (exportUrl) => set({ exportUrl }),
  setExportOpen: (exportOpen) => set({ exportOpen }),

  reset: () => {
    const { mediaUrl, exportUrl } = get();
    if (mediaUrl) URL.revokeObjectURL(mediaUrl);
    if (exportUrl) URL.revokeObjectURL(exportUrl);
    set({
      videoFile: null,
      sourceAudio: null,
      mediaUrl: null,
      mediaKind: null,
      duration: 0,
      captionSettings:normalizeCaptions(),captionStyleOpen:false,waveform: null,acousticAnalysis:null,silenceJob:null,silenceSettings:normalizeSilenceSettings(),
      hasAudio: false,
      source: loadModelPreference(),
      transcriptLanguage: loadTranscriptLanguagePreference(),
      pendingTranscript: null,
      projectId: null, activeVersionId: null, versionTransitioning:false,
      projectName: '', projectThumbnail: null, jobState: null, transcriptImportId: null, transcriptionResultKey: null,
      saveState: 'saved', saveError: null, lastSavedAt: null,
      skipTranscription: false,
      status: "idle",
      progress: { message: "", value: null },
      partialText: "",
      error: null,
      words: [],
      speakers: [],
      manualCuts: [],
      sceneBoundaries: [],
      agentInstructions:emptyAgentInstructions(),agentResponseNotes:"",decisionFeedback:{},aiMode:false,selectedAgentId:null,selectedMarkerId:null,markers: [],phrases: [],clipNames: [],selectionAnchor:null,selectionAnchorIds:[],transcriptView:"clips",
      past: [],
      future: [],
      selectedClipIndex: null,
      selectedCutIndex: null,
      selectedWordIds: [],
      nextManualCutId: 1,
      nextBoundaryId: 1,
      gestureActive: false,
      currentTime: 0,
      playing: false,
      exportUrl: null,
      exportOpen: false,
    });
  },
}));

/** Apply the stored model preference after mount (avoids SSR/localStorage mismatch). */
export function hydrateModelPreference() {
  const stored = loadModelPreference();
  const current = useEditorStore.getState().source;
  // Don't clobber an in-progress import selection.
  if (current === "import" || stored === current) return;
  useEditorStore.setState({ source: stored });
}

/** Apply the stored transcript language after mount (avoids SSR/localStorage mismatch). */
export function hydrateTranscriptLanguagePreference() {
  const stored = loadTranscriptLanguagePreference();
  if (stored !== useEditorStore.getState().transcriptLanguage) {
    useEditorStore.setState({ transcriptLanguage: stored });
  }
}

// DevTools / Playwright: inspect and drive the editor store from the console.
if (typeof window !== "undefined" && process.env.NODE_ENV === "development") {
  (window as unknown as { __rescriptStore?: typeof useEditorStore }).__rescriptStore =
    useEditorStore;
}
