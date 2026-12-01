import path from 'node:path';
import {promises as fs} from 'node:fs';
import {probeAgentSource} from '../electron/agent-evidence';
import {getCutRanges, getKeepRanges, getClipSegments} from '../lib/edits';
import {serializeTimelineXml,TIMELINE_FRAME_RATES,type TimelineFrameRate} from '../lib/serializeTimeline';
import {sourceCaptions,editedCaptions,captionFile,captionFps} from '../lib/captions';
import type {Word,ManualCut,SceneBoundary} from '../lib/types';

export async function exportAgentTimeline(project:string,output:string,frameRate:string) {
  if(!TIMELINE_FRAME_RATES.some(r=>r.value===frameRate))throw new Error('Choose a supported source frame rate: '+TIMELINE_FRAME_RATES.map(r=>r.value).join(', '));
  const {doc,fingerprint,video,sourceAudio}=await probeAgentSource(project),data=doc.data;
  if(video?.avg_frame_rate){const [n,d]=video.avg_frame_rate.split('/').map(Number);if(d&&Math.abs(n/d-captionFps(frameRate))>.02)throw new Error('Export frame rate differs from the source. Use the source frame rate.');}
  const cuts=getCutRanges(data.words as Word[],data.duration,(data.manualCuts??[]) as ManualCut[]);
  const keeps=getClipSegments(getKeepRanges(cuts,data.duration),(data.sceneBoundaries??[]) as SceneBoundary[]);
  const xml=serializeTimelineXml({keepRanges:keeps,duration:data.duration,mediaFileName:doc.media.name,projectName:data.name,
    frameRate:frameRate as TimelineFrameRate,withVideo:data.mediaKind==='video',withAudio:sourceAudio.streams.length>0,sourceAudio,width:video?.width,height:video?.height},'resolve');
  output=path.join(path.dirname(output),path.basename(output,path.extname(output))+(xml.includes('<fcpxml ')?'.fcpxml':'.xml'));
  await fs.writeFile(output,xml,{flag:'wx'});
  const cues=editedCaptions(sourceCaptions(data.words as Word[],data.phrases??[],cuts,(data.sceneBoundaries??[]) as SceneBoundary[],data.duration),keeps,captionFps(frameRate));
  // Return captions to the caller so a sidecar failure cannot hide a successful XML export.
  return {file:output,projectFingerprint:fingerprint,frameRate,subtitles:captionFile(cues,'srt'),
    captionMode:'SRT sidecar; save subtitles alongside the timeline or use the app for styled title export.'};
}
