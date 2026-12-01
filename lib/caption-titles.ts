import {captionFps,type CaptionCue,type CaptionSettings} from './captions';
export interface CaptionTitle extends CaptionCue {x:number;y:number}
export interface CaptionTitleExport {titles:CaptionTitle[];settings:CaptionSettings}
const xml=(s:string)=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;').replace(/\n/g,'&#10;');
const color=(hex:string)=>[1,3,5].map(n=>(parseInt(hex.slice(n,n+2),16)/255).toFixed(6)).join(' ')+' 1';
/** Decorate existing media clips: source paths, AV component mapping and handles stay intact. */
export function addCaptionTitles(source:string,exported:CaptionTitleExport,frameRate:string):string {
 if(!source.includes('<fcpxml'))throw Error('Editable captions require FCPXML. Choose the SRT sidecar for this audio layout.');
 const fps=captionFps(frameRate),den=fps===24000/1001?24000:fps===30000/1001?30000:fps===60000/1001?60000:fps,num=den===fps?1:1001;
 const time=(frames:number)=>`${Math.round(frames)*num}/${den}s`;
 const frames=(value:string)=>{const parts=value.replace(/s$/,'').split('/').map(Number);return Math.round(parts[0]/(parts[1]||1)*fps);};
 const s=exported.settings;let count=0,index=0;const ordered=[...exported.titles].sort((a,b)=>a.start-b.start);
 const attrs=`font="${xml(s.fontFamily)}" fontSize="${s.fontSize}" fontFace="${s.bold?(s.italic?'Bold Italic':'Bold'):s.italic?'Italic':'Regular'}" bold="${s.bold?1:0}" italic="${s.italic?1:0}" fontColor="${color(s.color)}" alignment="center" strokeColor="${color(s.outlineColor)}" strokeWidth="${s.outline}" shadowColor="${color(s.shadowColor)}" shadowOffset="0 ${-s.shadow}" shadowBlurRadius="${s.shadow}" lineSpacing="${s.fontSize*(s.lineSpacing-1.2)}"`;
 source=source.replace('</resources>','<effect id="rescript-caption-title" name="Basic Title" uid=".../Titles.localized/Bumper:Opener.localized/Basic Title.localized/Basic Title.moti"/></resources>');
 return source.replace(/<asset-clip\b([^>]*?)(?:\/>|>([\s\S]*?)<\/asset-clip>)/g,(full,a:string,children='')=>{
  const get=(key:string)=>a.match(new RegExp(`\\b${key}="([^"]*)"`))?.[1]??'0s';
  const offset=frames(get('offset')),start=frames(get('start')),length=frames(get('duration'));
  let titles='';while(index<ordered.length&&Math.round(ordered[index].end*fps)<=offset)index++;for(let i=index;i<ordered.length&&Math.round(ordered[i].start*fps)<offset+length;i++){const c=ordered[i];const lo=Math.max(offset,Math.round(c.start*fps)),hi=Math.min(offset+length,Math.round(c.end*fps));if(hi<=lo||!c.text.trim())continue;const id=`rescript-caption-${++count}`;titles+=`<title ref="rescript-caption-title" lane="1" offset="${time(start+lo-offset)}" start="0s" duration="${time(hi-lo)}" name="Caption ${count}"><text><text-style ref="${id}">${xml(c.text)}</text-style></text><text-style-def id="${id}"><text-style ${attrs}/></text-style-def><adjust-transform position="${c.x.toFixed(6)} ${c.y.toFixed(6)}"/></title>`;}
  return `<asset-clip${a}>${children}${titles}</asset-clip>`;
 });
}
