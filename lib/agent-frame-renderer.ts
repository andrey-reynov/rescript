import type {VisualTask} from '../types/agent-visual-api';

function eventOnce(element:HTMLVideoElement,event:string,action:()=>void):Promise<void>{
  return new Promise((resolve,reject)=>{
    const clear=()=>{clearTimeout(timer);element.removeEventListener(event,success);element.removeEventListener('error',failure);};
    const success=()=>{clear();resolve();};const failure=()=>{clear();reject(Error(element.error?.message||'Cannot decode this video for frame export.'));};
    const timer=setTimeout(()=>{clear();reject(Error('Video decoding timed out. Resume or relink a supported video.'));},45000);
    element.addEventListener(event,success,{once:true});element.addEventListener('error',failure,{once:true});action();
  });
}
async function jpeg(canvas:HTMLCanvasElement){const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(value=>value?resolve(value):reject(Error('Could not encode JPEG.')),'image/jpeg',.82));return new Uint8Array(await blob.arrayBuffer());}
export class AgentFrameRenderer {
  private video:HTMLVideoElement|null=null;
  private source='';
  async render(task:VisualTask):Promise<{id:string;jpeg:Uint8Array;width:number;height:number}>{
    const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d')!;
    if(task.kind==='frame'){
      if(!this.video||this.source!==task.sourceUrl){this.dispose();const video=document.createElement('video');this.video=video;this.source=task.sourceUrl;video.crossOrigin='anonymous';video.preload='auto';video.muted=true;await eventOnce(video,'loadeddata',()=>{video.src=task.sourceUrl;video.load();});}
      const video=this.video;
      if(!video.videoWidth||!video.videoHeight)throw Error('Source has no decodable video track.');
      if(task.frame.time>=video.duration)throw Error('Project duration exceeds source media duration.');
      if(Math.abs(video.currentTime-task.frame.time)>0.00001)await eventOnce(video,'seeked',()=>{video.currentTime=task.frame.time;});
      const scale=task.resolution==='original'?1:Math.min(1,1280/video.videoWidth,720/video.videoHeight);
      canvas.width=Math.max(1,Math.round(video.videoWidth*scale));canvas.height=Math.max(1,Math.round(video.videoHeight*scale));
      ctx.drawImage(video,0,0,canvas.width,canvas.height);
      return {id:task.frame.id,jpeg:await jpeg(canvas),width:canvas.width,height:canvas.height};
    }
    canvas.width=960;canvas.height=Math.ceil(task.frames.length/3)*208;
    ctx.fillStyle='#151515';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.font='14px sans-serif';
    for(let i=0;i<task.frames.length;i++){
      const frame=task.frames[i],bitmap=await createImageBitmap(new Blob([new Uint8Array(frame.jpeg)],{type:'image/jpeg'}));
      const x=(i%3)*320,y=Math.floor(i/3)*208,scale=Math.min(320/bitmap.width,180/bitmap.height),w=bitmap.width*scale,h=bitmap.height*scale;
      ctx.drawImage(bitmap,x+(320-w)/2,y+(180-h)/2,w,h);bitmap.close();ctx.fillStyle='#ffffff';
      ctx.fillText(`${frame.time.toFixed(3)} s${frame.purpose==='protected-overview'?' · protected':''}`,x+8,y+199);
    }
    return {id:task.sheet.id,jpeg:await jpeg(canvas),width:canvas.width,height:canvas.height};
  }
  dispose(){if(this.video){this.video.removeAttribute('src');this.video.load();this.video=null;}this.source='';}
}
