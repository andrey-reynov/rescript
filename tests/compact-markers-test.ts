import {test} from 'node:test';
import assert from 'node:assert/strict';
import {clusterMarkers,updateMarkerBounds} from '../lib/compact-markers';
import type {ProjectMarker} from '../lib/types';
import {getTimelinePreferences,setTimelinePreferences} from '../lib/timeline-tools';
const marker:ProjectMarker={id:'m',time:2,end:5,name:'Context',description:'Keep reaction',author:'agent',feedback:[{id:'f',at:1,rating:'up',comment:'Good'}]};
test('point and region conversion preserve identity and review data',()=>{
 const point=updateMarkerBounds(marker,{end:2},20)!;assert.equal(point.end,undefined);assert.equal(point.id,marker.id);assert.deepEqual(point.feedback,marker.feedback);
 const region=updateMarkerBounds(point,{end:7},20)!;assert.equal(region.end,7);assert.equal(region.description,marker.description);assert.equal(marker.end,5);
});
test('locked spans cannot silently collapse; explicit unlocking permits conversion',()=>{
 assert.equal(updateMarkerBounds({...marker,locked:true},{end:2},20),null);
 const result=updateMarkerBounds({...marker,locked:true},{locked:false,end:2},20)!;assert.equal(result.end,undefined);assert.equal(result.locked,false);
 assert.equal(updateMarkerBounds(marker,{end:1},20),null);assert.equal(updateMarkerBounds(marker,{time:-1},20),null);
});
test('zoom clusters preserve source intervals and reveal individual points on zoom in',()=>{
 const markers=[{...marker,time:1,end:undefined},{...marker,id:'b',time:1.05,end:undefined}];const before=structuredClone(markers);
 const far=clusterMarkers(markers,10);assert.equal(far.length,1);assert.equal(far[0].markers.length,2);assert.equal(far[0].start,1);assert.equal(far[0].end,1.05);
 assert.equal(clusterMarkers(markers,1000).length,2);assert.deepEqual(markers,before);
});
test('overlaps share an extent and retain access to every original marker',()=>{
 const result=clusterMarkers([marker,{...marker,id:'b',time:4,end:8},{...marker,id:'c',time:3,end:4}],30);
 assert.equal(result.length,1);assert.equal(result[0].end,8);assert.deepEqual(new Set(result[0].markers.map(m=>m.id)),new Set(['m','b','c']));
});
test('legacy and newly requested heights cannot override the fixed 42 px lane',()=>{
 let saved=JSON.stringify({laneHeight:160});const previousStorage=Object.getOwnPropertyDescriptor(globalThis,'localStorage'),previousWindow=Object.getOwnPropertyDescriptor(globalThis,'window');
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:()=>saved,setItem:(_key:string,value:string)=>{saved=value;}}});
 Object.defineProperty(globalThis,'window',{configurable:true,value:{dispatchEvent:()=>true}});
 try{assert.equal(getTimelinePreferences().laneHeight,42);setTimelinePreferences({laneHeight:100});assert.equal(getTimelinePreferences().laneHeight,42);assert.equal(JSON.parse(saved).laneHeight,42);}
 finally{if(previousStorage)Object.defineProperty(globalThis,'localStorage',previousStorage);else Reflect.deleteProperty(globalThis,'localStorage');if(previousWindow)Object.defineProperty(globalThis,'window',previousWindow);else Reflect.deleteProperty(globalThis,'window');}
});
