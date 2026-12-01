import {useEditorStore} from './store';
import {flushProjectAutosave} from './autosave';
import {collectDecisionFeedback} from './agent-proposals';
import {emptyAgentInstructions} from './agent-handoff';
import {normalizeCaptions} from './captions';
import {normalizeSilenceSettings} from './silence-analysis';
import type {ProjectDocument} from '../electron/project-files';
import type {ProjectRecord} from './projects';
import type {EditSnapshot} from './types';

const histories=new Map<string,{past:EditSnapshot[];future:EditSnapshot[]}>();
useEditorStore.subscribe((next,previous)=>{
  if(next.projectId!==previous.projectId||next.status==='idle')histories.clear();
});

/** Flush the outgoing version before a native operation can select another one. */
export async function prepareVersionChange():Promise<boolean>{
  const s=useEditorStore.getState();
  if(!s.projectId)return false;
  if(s.status==='exporting')throw Error('Wait for the export to finish before changing versions.');
  useEditorStore.setState({versionTransitioning:true});
  try {
  const jobs=window.rescriptDesktop!.jobs;
  const listing=await window.rescriptDesktop!.projects.listVersions(s.projectId);
  const jobsByVersion=await Promise.all(listing.versions.map(v=>jobs.read(s.projectId!,v.id)));
  const running=jobsByVersion.filter(job=>job?.status==='running'||job?.status==='preparing');
  if(running.length){
    if(!window.confirm('Pause processing before changing timeline versions?')){useEditorStore.setState({versionTransitioning:false});return false;}
    for(const job of running)await jobs.pause(s.projectId,job!.versionId);
  }
  // Detection applies settings/results to the active editor too.
  if(s.silenceJob?.status==='running')await window.rescriptDesktop!.silence.pause(s.projectId);
  useEditorStore.getState().videoEl?.pause();
  useEditorStore.getState().endGesture();
  useEditorStore.setState({playing:false});
  await flushProjectAutosave();
  const current=useEditorStore.getState();
  histories.set(current.activeVersionId??'original',{past:current.past,future:current.future});
  return true;
  } catch(error){useEditorStore.setState({versionTransitioning:false});throw error;}
}

/** Replace editorial data only. Media, decoded audio, viewport and waveform stay mounted. */
export function applyTimelineVersion(doc:ProjectDocument){
  const s=useEditorStore.getState();
  if(s.projectId!==doc.id)throw Error('This timeline belongs to a different project.');
  const d=doc.data as unknown as ProjectRecord;
  const id=doc.activeVersionId??'original',history=histories.get(id);
  const cuts=d.manualCuts??[],boundaries=d.sceneBoundaries??[];
  useEditorStore.setState({
    activeVersionId:id,projectName:d.name,words:d.words,manualCuts:cuts,sceneBoundaries:boundaries,
    speakers:d.speakers??[],phrases:d.phrases??[],clipNames:d.clipNames??[],markers:d.markers??[],
    agentInstructions:d.agentInstructions??emptyAgentInstructions(),agentResponseNotes:d.agentResponseNotes??'',
    decisionFeedback:collectDecisionFeedback(d.markers??[],d.decisionFeedback),
    captionSettings:normalizeCaptions(d.captionSettings),silenceSettings:normalizeSilenceSettings(d.silenceSettings),
    source:d.source,transcriptLanguage:d.transcriptLanguage,transcriptView:d.transcriptView??'clips',
    showDeleted:d.showDeleted,skipDeletions:d.skipDeletions??true,
    transcriptImportId:d.transcriptImportId??null,transcriptionResultKey:d.transcriptionResultKey??null,
    transcriptionChunks:d.transcriptionChunks??[],skipTranscription:d.transcriptionComplete!==false,
    selectedWordIds:[],selectedClipIndex:null,selectedCutIndex:null,selectedMarkerId:null,selectedAgentId:null,
    selectionAnchor:null,selectionAnchorIds:[],gestureActive:false,aiMode:false,captionStyleOpen:false,
    nextManualCutId:Math.max(0,...cuts.map(c=>c.id))+1,nextBoundaryId:Math.max(0,...boundaries.map(b=>b.id))+1,
    past:history?.past??[],future:history?.future??[],playing:false,pendingTranscript:null,
    status:'ready',progress:{message:'Ready',value:null},jobState:null,silenceJob:null,partialText:'',error:null,
    saveState:'saved',saveError:null,lastSavedAt:doc.updatedAt,exportOpen:false,exportUrl:null,
  });
  window.dispatchEvent(new Event('rescript:version-changed'));
  window.dispatchEvent(new Event('rescript:projects-changed'));
}

export function forgetVersionHistory(id:string){histories.delete(id);}
