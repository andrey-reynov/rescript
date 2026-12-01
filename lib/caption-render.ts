import {normalizeCaptions,type CaptionSettings} from './captions';
export const CAPTION_FONTS=['Arial','Verdana','Tahoma','Georgia','Times New Roman','Trebuchet MS','Courier New'];
export function captionFontAvailable(family:string):boolean {
 if(typeof document==='undefined')return true;
 const ctx=document.createElement('canvas').getContext('2d')!;const sample='mmmmWWWWiiii ЖЩёж 012345';
 return ['monospace','serif','sans-serif'].some(base=>{ctx.font=`72px ${base}`;const width=ctx.measureText(sample).width;ctx.font=`72px "${family}",${base}`;return Math.abs(ctx.measureText(sample).width-width)>.01;});
}
export function captionLayout(text:string,settings:CaptionSettings,width:number,height:number,measure:(text:string)=>number){
 const s=normalizeCaptions(settings),scale=height/1080,size=s.fontSize*scale;
 const effect=(s.outline+s.shadow*3)*scale,pad=s.padding*scale,inset=pad+effect;
 const safe={x:width*s.left/100,y:height*s.top/100,width:width*(1-(s.left+s.right)/100),height:height*(1-(s.top+s.bottom)/100)};
 const maxWidth=Math.max(1,safe.width-2*inset),lines:string[]=[];
 for(const paragraph of text.split('\n')){let line='';for(const word of paragraph.split(/\s+/u).filter(Boolean)){const candidate=line?`${line} ${word}`:word;if(measure(candidate)<=maxWidth){line=candidate;continue;}if(line){lines.push(line);line='';}for(const ch of word){if(line&&measure(line+ch)>maxWidth){lines.push(line);line='';}line+=ch;}}if(line)lines.push(line);}
 const lineHeight=size*s.lineSpacing,boxHeight=lines.length*lineHeight+2*inset;
 const overflow=boxHeight>safe.height||lines.some(line=>measure(line)>maxWidth);
 return {lines,size,lineHeight,safe,inset,boxHeight,overflow,x:width*(s.left/100+(1-(s.left+s.right)/100)/2),bottom:height*(1-s.bottom/100),top:height*(1-s.bottom/100)-boxHeight};
}
/** Canvas is shared by preview and burn-in, including wrapping and decorations. Sizes use 1080p units. */
export function drawCaption(canvas:HTMLCanvasElement,text:string,settings:CaptionSettings,width:number,height:number){
 const s=normalizeCaptions(settings);canvas.width=width;canvas.height=height;
 const ctx=canvas.getContext('2d')!;const scale=height/1080,size=s.fontSize*scale;
 const missingFont=!captionFontAvailable(s.fontFamily),font=missingFont?'Arial':s.fontFamily;
 ctx.font=`${s.italic?'italic ':''}${s.bold?'bold ':''}${size}px "${font}"`;
 const layout=captionLayout(text,s,width,height,t=>ctx.measureText(t).width);
 if(!text)return {...layout,missingFont};
 const widest=Math.max(...layout.lines.map(t=>ctx.measureText(t).width),0),boxWidth=widest+2*layout.inset;
 if(s.backgroundOpacity>0){ctx.globalAlpha=s.backgroundOpacity;ctx.fillStyle=s.background;ctx.fillRect(layout.x-boxWidth/2,layout.top,boxWidth,layout.boxHeight);ctx.globalAlpha=1;}
 ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round';ctx.fillStyle=s.color;ctx.strokeStyle=s.outlineColor;ctx.lineWidth=s.outline*scale*2;
 ctx.shadowColor=s.shadowColor;ctx.shadowBlur=s.shadow*scale;ctx.shadowOffsetY=s.shadow*scale;
 layout.lines.forEach((line,i)=>{const y=layout.top+layout.inset+(i+.5)*layout.lineHeight;if(s.outline>0)ctx.strokeText(line,layout.x,y);ctx.fillText(line,layout.x,y);const w=ctx.measureText(line).width;for(const dy of [...(s.underline?[size*.42]:[]),...(s.strike?[0]:[])]){ctx.fillRect(layout.x-w/2,y+dy,w,Math.max(1,size/18));}});
 return {...layout,missingFont};
}

export function prepareCaptionTitles(cues:import('./captions').CaptionCue[],settings:CaptionSettings,width:number,height:number):import('./caption-titles').CaptionTitleExport {
 const canvas=document.createElement('canvas');const resolved={...settings,fontFamily:captionFontAvailable(settings.fontFamily)?settings.fontFamily:'Arial'};
 const titles=cues.filter(c=>c.text.trim()).map(c=>{const layout=drawCaption(canvas,c.text,resolved,width,height);if(layout.overflow)throw Error('A caption exceeds the safe zone. Reduce font size or margins before export.');const center=layout.top+layout.inset+layout.lines.length*layout.lineHeight/2;return {...c,text:layout.lines.join('\n'),x:(layout.x-width/2)/height*100,y:(height/2-center)/height*100};});
 return {titles,settings:resolved};
}
