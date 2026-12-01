/** Incremental project saves; user-visible errors and a maximum 500 ms debounce. */
import { useEditorStore } from "./store";
import { putProject } from "./projects";

let timer: ReturnType<typeof setTimeout> | null = null;
let queue: Promise<void> = Promise.resolve();
let editRevision = 0;

export function scheduleProjectAutosave() {
  if (typeof window === "undefined") return;
  editRevision++;
  useEditorStore.setState({ saveState: "pending" });
  // Start a bounded window at the first edit; typing must not defer it forever.
  if (timer) return;
  timer = setTimeout(() => {
    timer = null;
    void flushProjectAutosave().catch(() => { /* Error is visible in the project bar. */ });
  }, 500);
}

export function projectPayload() {
  const s = useEditorStore.getState();
  if (!s.videoFile || !s.mediaKind) throw new Error("Open a project first.");
  return { activeVersionId:s.activeVersionId ?? undefined, id: s.projectId ?? undefined, name: s.projectName || s.videoFile.name,
    mediaKind: s.mediaKind, duration: s.duration, source: s.source,
    agentInstructions:s.agentInstructions,agentResponseNotes:s.agentResponseNotes,decisionFeedback:s.decisionFeedback,transcriptLanguage: s.transcriptLanguage, words: s.words, markers:s.markers,phrases:s.phrases,clipNames:s.clipNames,transcriptView:s.transcriptView,showDeleted:s.showDeleted, captionSettings:s.captionSettings,skipDeletions:s.skipDeletions,silenceSettings:s.silenceSettings,
    manualCuts:s.manualCuts, sceneBoundaries:s.sceneBoundaries, speakers:s.speakers,
    currentTime:s.currentTime, thumbnail:s.projectThumbnail ?? undefined,
    transcriptionComplete:s.skipTranscription || (!window.rescriptDesktop?.jobs && (s.status === 'ready' || s.status === 'exporting')),
    transcriptImportId:s.transcriptImportId ?? undefined, transcriptionResultKey:s.transcriptionResultKey ?? undefined, transcriptionChunks:s.transcriptionChunks,
    sourceAudio:s.sourceAudio ?? undefined, media:s.videoFile, mediaType:s.videoFile.type };
}

export function flushProjectAutosave(): Promise<void> {
  if(timer) {clearTimeout(timer);timer=null;}
  const s=useEditorStore.getState();
  if(!s.videoFile || !s.mediaKind || s.status==='idle') return queue;
  const file=s.videoFile, versionId=s.activeVersionId, projectId=s.projectId;
  const payload=projectPayload(), savingRevision=editRevision;
  const isCurrent=()=>{const current=useEditorStore.getState();return current.videoFile===file&&(current.activeVersionId===versionId||projectId===null)&&(current.projectId===projectId||projectId===null);};
  queue=queue.catch(()=>{}).then(async()=>{
    if(isCurrent())useEditorStore.setState({saveState:'saving',saveError:null});
    try {
      // Two queued first saves must not create two projects for the same open media.
      const current=useEditorStore.getState();
      if(!payload.id&&current.videoFile===file&&current.projectId){payload.id=current.projectId;payload.activeVersionId=current.activeVersionId??undefined;}
      const id=await putProject(payload);
      const createdVersion=!projectId&&window.rescriptDesktop? (await window.rescriptDesktop.projects.read(id)).activeVersionId:undefined;
      if(isCurrent()) {
        useEditorStore.setState({projectId:id,...(createdVersion?{activeVersionId:createdVersion}:{}),saveState:savingRevision===editRevision?'saved':'pending',lastSavedAt:Date.now(),saveError:null});
      }
    } catch(error) {
      if(isCurrent()) useEditorStore.setState({saveState:'error',saveError:error instanceof Error?error.message:'Could not save the project.'});
      throw error;
    }
  });
  return queue;
}

export async function saveProjectAs(): Promise<void> {
  await flushProjectAutosave();
  const s=useEditorStore.getState();const desktop=window.rescriptDesktop;
  if(!s.projectId || !desktop?.projects) throw new Error('Save As requires the desktop app.');
  const originalId=s.projectId;
  const job=await desktop.jobs.read(originalId);
  const wasRunning=job?.status==='running'||job?.status==='preparing';
  if(wasRunning)await desktop.jobs.pause(originalId);
  let switched=false;
  try {
    await flushProjectAutosave();
    const {media,mediaType,...data}=projectPayload();void media;void mediaType;
    const result=await desktop.projects.saveAs(originalId,{...data,id:originalId});
    if(!result)return;
    await desktop.jobs.fork(originalId,result.id);
    await useEditorStore.getState().openProject(result.id);
    switched=true;
    if(wasRunning&&job)await desktop.jobs.start(result.id,job.model,job.language,job.transcribe);
    window.dispatchEvent(new Event('rescript:projects-changed'));
  } finally {
    // Cancelling the dialog or failing to copy must not silently stop the old job.
    if(!switched&&wasRunning&&job)await desktop.jobs.start(originalId,job.model,job.language,job.transcribe);
  }
}

export async function closeCurrentProject(): Promise<void> {
  await flushProjectAutosave();
  useEditorStore.getState().reset();
}
