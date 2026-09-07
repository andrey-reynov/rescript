import assert from 'node:assert/strict';
import {useEditorStore as store} from '../lib/store';
import {stickySnap} from '../lib/timeline-tools';
import {projectPayload} from '../lib/autosave';
import {timelineWordBlocks,transcriptBlocks} from '../lib/transcript-structure';
import type {Word} from '../lib/types';
const words:Word[]=Array.from({length:4},(_,id)=>({id,text:'word'+id,start:id*2,end:id*2+1,speaker:0,deleted:false}));
store.setState({words,markers:[],manualCuts:[],sceneBoundaries:[],phrases:[],clipNames:[],duration:9,past:[],future:[],currentTime:0});
store.getState().selectWordRange([0,1]);store.getState().toggleSelectedPhrase();assert.equal(store.getState().phrases.length,1);
store.getState().adjustWordBounds(1,2,3.5);
const units=timelineWordBlocks(store.getState().words,store.getState().phrases,transcriptBlocks(store.getState().words,[],[],9));assert.equal(units[0].end,3.5);
store.getState().toggleSelectedPhrase();assert.equal(store.getState().phrases.length,0);assert.equal(store.getState().words[1].end,3.5,'Ungroup keeps timing edits');
store.getState().toggleSelectedPhrase();store.getState().selectWordRange([0,1,2]);const cuts=store.getState().manualCuts;
store.getState().closeSelectedTextGaps();assert.equal(store.getState().words[1].end,4);assert.equal(store.getState().words[0].end,1.75,'Do not alter internal group spacing');assert.strictEqual(store.getState().manualCuts,cuts);assert.equal(store.getState().words[2].end,5);assert.equal(store.getState().words[1].correction?.sourceEnd,3);
store.getState().undo();assert.equal(store.getState().words[1].end,3.5);store.getState().redo();assert.equal(store.getState().words[1].end,4);
store.setState({words,phrases:[],manualCuts:[{id:1,start:1.2,end:1.8}],selectedWordIds:[0,1]});store.getState().closeSelectedTextGaps();assert.equal(store.getState().words[0].end,1,'Never extend text through a deletion');
store.setState({words,manualCuts:[],sceneBoundaries:[{id:1,time:1.5}],selectedWordIds:[0,1]});store.getState().closeSelectedTextGaps();assert.equal(store.getState().words[0].end,1,'Never cross a clip boundary');
store.setState({sceneBoundaries:[],selectedWordIds:[0,2]});store.getState().closeSelectedTextGaps();assert.equal(store.getState().words[0].end,1,'Do not bridge unselected text');
let snap=stickySnap(1.96,[0,2,3],100,0,4,[],null);assert.equal(snap.time,2);
for(const t of [2.07,2.09,1.9,2.13]){snap=stickySnap(t,[0,2,3],100,0,4,[],snap.latched);assert.equal(snap.time,2,'Hold inside the release zone');}
snap=stickySnap(2.15,[0,2,3],100,0,4,[],snap.latched);assert.equal(snap.time,2.15);assert.equal(snap.latched,null);
assert.equal(stickySnap(1.98,[2],100,0,1.99,[],2).time,1.98,'Legal bounds override latch');
store.getState().addMarker(6);store.getState().addMarker(2);assert.deepEqual(store.getState().markers.map(m=>m.time),[2,6]);const id=store.getState().markers[0].id;
store.getState().updateMarker(id,{name:'Favorite',description:'Review this moment'});store.getState().undo();assert.equal(store.getState().markers[0].name,'');store.getState().redo();assert.equal(store.getState().markers[0].name,'Favorite');
store.getState().removeMarker(id);assert.equal(store.getState().markers.length,1);store.getState().undo();assert.equal(store.getState().markers.length,2);
store.setState({videoFile:new File([],'test.wav'),mediaKind:'audio',skipTranscription:true});const payload=projectPayload();store.setState({videoFile:null});assert.deepEqual(payload.markers,store.getState().markers);
console.log('Phrase bounds/toggle, text-only gaps, sticky snapping, marker history and save payload passed.');

const retained=store.getState().markers;store.getState().setWords(words);assert.strictEqual(store.getState().markers,retained,'Transcription replacement retains source markers');
