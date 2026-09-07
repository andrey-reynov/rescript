import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {promises as fs} from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {readAgentProject} from './agent-project';
import {sourceReference} from './project-files';

const execute=promisify(execFile);
export async function probeAgentSource(project:string) {
  const context=await inspectSource(project);
  const executable=process.env.RESCRIPT_FFPROBE||(process.env.RESCRIPT_FFMPEG?path.join(path.dirname(process.env.RESCRIPT_FFMPEG),process.platform==='win32'?'ffprobe.exe':'ffprobe'):'ffprobe');
  const {stdout}=await execute(executable,['-v','error','-show_streams','-show_format','-of','json',context.source],{timeout:30000,maxBuffer:4*1024*1024,windowsHide:true});
  const info=JSON.parse(stdout) as {streams:Array<{codec_type:string;index:number;channels?:number;sample_rate?:string;channel_layout?:string;width?:number;height?:number;avg_frame_rate?:string}>};
  const video=info.streams.find(s=>s.codec_type==='video');
  const streams=info.streams.filter(s=>s.codec_type==='audio').map(s=>({index:s.index,channels:s.channels??0,sampleRate:Number(s.sample_rate),layout:s.channel_layout??'unknown'}));
  return {...context,video,sourceAudio:{streams}};
}
export async function inspectSource(project:string) {
  const {doc,fingerprint}=await readAgentProject(project);
  const source=path.resolve(path.dirname(path.resolve(project)),doc.media.path);
  const actual=await sourceReference(source);
  if(actual.fingerprint!==doc.media.fingerprint)throw new Error('Source media differs from the project reference. Relink it in ReScript first.');
  return {doc,fingerprint,source};
}

/** Local evidence only: no credentials, network calls or implicit uploads. */
export async function extractEvidence(project:string,kind:'frame'|'audio',start:number,end:number,output:string) {
  const {doc,fingerprint,source}=await inspectSource(project);
  if(!Number.isFinite(start)||start<0||start>=doc.data.duration||!Number.isFinite(end)||end>doc.data.duration||
    (kind==='audio'&&(end<=start||end-start>60)))throw new Error('Use valid source seconds; audio excerpts are limited to 60 seconds per request.');
  if(kind==='frame'&&doc.data.mediaKind!=='video')throw new Error('This project has no video frames.');
  const destination=path.resolve(output),extension=kind==='frame'?'.png':'.wav';
  if(path.extname(destination).toLowerCase()!==extension)throw new Error(`Use a ${extension} output file.`);
  await fs.mkdir(path.dirname(destination),{recursive:true});
  const temporary=path.join(path.dirname(destination),`.evidence-${randomUUID()}${extension}`);
  const args=['-nostdin','-v','error','-n','-ss',String(start),'-i',source,...(kind==='frame'
    ?['-map','0:v:0','-frames:v','1','-vf','scale=min(1280\\,iw):-2']
    :['-map','0:a:0','-t',String(end-start),'-vn','-ac','1','-ar','16000','-c:a','pcm_s16le']),temporary];
  try {
    await execute(process.env.RESCRIPT_FFMPEG||'ffmpeg',args,{timeout:120000,maxBuffer:1024*1024,windowsHide:true});
    await fs.link(temporary,destination);
  } catch(error) {
    if((error as NodeJS.ErrnoException).code==='ENOENT')throw new Error('FFmpeg is required for evidence extraction. Set RESCRIPT_FFMPEG to its executable or add it to PATH.');
    throw error;
  } finally {await fs.rm(temporary,{force:true});}
  return {file:destination,kind,sourceStart:start,...(kind==='audio'?{sourceEnd:end,audioStream:0}:{}),projectFingerprint:fingerprint};
}
