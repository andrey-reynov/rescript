import {captionIntervals,type CaptionCue,type CaptionSettings} from './captions';
import {drawCaption} from './caption-render';
export interface CaptionBurn {cues:CaptionCue[];settings:CaptionSettings;width:number;height:number;fps:number}
/** One image stream, not one FFmpeg input/filter per word. Repeated text reuses compressed images. */
export async function prepareCaptionImages(burn:CaptionBurn,duration:number,write:(name:string,data:Uint8Array)=>Promise<unknown>,progress:(n:number)=>void){
 const canvas=document.createElement('canvas'),files:string[]=[],cache=new Map<string,string>(),manifest=['ffconcat version 1.0'];
 const intervals=captionIntervals(burn.cues,duration);let last='';
 try {for(let i=0;i<intervals.length;i++){const cue=intervals[i];let name=cache.get(cue.text);if(!name){name=`caption-${cache.size}.png`;const layout=drawCaption(canvas,cue.text,burn.settings,burn.width,burn.height);if(layout.overflow&&cue.text)throw Error('A caption exceeds the safe zone. Reduce font size or margins before export.');const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('Could not draw captions.')),'image/png'));files.push(name);await write(name,new Uint8Array(await blob.arrayBuffer()));cache.set(cue.text,name);}
 manifest.push(`file '${name}'`,`option framerate ${burn.fps.toFixed(9)}`,`duration ${(cue.end-cue.start).toFixed(9)}`);last=name;progress((i+1)/intervals.length);}
 if(last)manifest.push(`file '${last}'`,`option framerate ${burn.fps.toFixed(9)}`);
 files.push('captions.ffconcat');await write('captions.ffconcat',new TextEncoder().encode(manifest.join('\n')+'\n'));return files;
 }catch(e){Object.assign(e as object,{captionFiles:files});throw e;}
}
