import type {ProjectMarker} from './types';

/** Zero source duration is a point, regardless of zoom. Locked spans require explicit unlocking first. */
export function updateMarkerBounds(marker:ProjectMarker,patch:Partial<ProjectMarker>,duration:number):ProjectMarker|null {
  const next={...marker,...patch};
  if(!Number.isFinite(next.time)||next.time<0||next.time>duration)return null;
  if(next.end!==undefined){
    if(!Number.isFinite(next.end)||next.end<next.time||next.end>duration)return null;
    if(next.end===next.time){if(next.locked)return null;delete next.end;}
  }
  if(next.locked&&next.end===undefined)return null;
  return next;
}

/** Screen-space clusters never modify marker identities or source intervals. */
export function clusterMarkers(markers:ProjectMarker[],pps:number){
  const clusters:Array<{start:number;end:number;right:number;markers:ProjectMarker[]}>=[];
  for(const marker of [...markers].sort((a,b)=>a.time-b.time)){
    const left=marker.time*pps,right=Math.max((marker.end??marker.time)*pps,left+12);
    const last=clusters.at(-1);
    if(last&&left<=last.right+4){last.markers.push(marker);last.end=Math.max(last.end,marker.end??marker.time);last.right=Math.max(last.right,right);}
    else clusters.push({start:marker.time,end:marker.end??marker.time,right,markers:[marker]});
  }
  return clusters;
}
