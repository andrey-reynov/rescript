import assert from 'node:assert/strict';
import {cutCoverage,hitTimelineWord,needsWordOverview,type TimelineWord} from '../lib/timeline-word-rendering';
import {isWordCutOut} from '../lib/edits';
import type {Word} from '../lib/types';
const word=(start:number,end:number,id=0):Word=>({id,start,end,text:'word',speaker:0,deleted:false});
// Nested/unsorted ranges, partial cuts, zero-length words and the existing tolerance.
const cuts=[{start:9,end:10},{start:1,end:8},{start:2,end:3},{start:4,end:7}];
const covered=cutCoverage(cuts);
for(let start=0;start<11;start+=.013){for(const length of [0,.0001,.001,.1,1,7]){const w=word(start,start+length);assert.equal(covered(w),isWordCutOut(w,cuts));}}
for(const w of [word(1-.0001,8+.0001),word(1-.00011,8),word(2,8.1),{...word(0,0),deleted:true}])assert.equal(covered(w),isWordCutOut(w,cuts));
assert.equal(cutCoverage([])(word(0,1)),false);
const block=(start:number,end:number,id:number):TimelineWord=>({...word(start,end,id),memberIds:[id],members:[word(start,end,id)]});
const blocks=[block(1,2,1),block(3,5,2),block(3.2,3.8,3)];
assert.equal(hitTimelineWord(blocks,5,10),undefined,'Empty space remains available for marquee');
assert.equal(hitTimelineWord(blocks,15,10)?.id,1);
assert.equal(hitTimelineWord(blocks,25,10),undefined);
assert.equal(hitTimelineWord(blocks,33,10)?.id,3,'Overlapping speech uses the same last-painted precedence as DOM');
assert.equal(hitTimelineWord(blocks,45,10)?.id,2,'Long underlying blocks stay hittable outside the overlap');
const group={...block(6,9,4),memberIds:[4,5],members:[word(6,7,4),word(8,9,5)]};
assert.deepEqual(hitTimelineWord([group],75,10)?.memberIds,[4,5],'Hit testing preserves all original phrase members');
assert.equal(hitTimelineWord([block(1,1.001,1)],10.5,10)?.id,1,'Subpixel blocks retain a one-pixel target');
assert.equal(needsWordOverview(30000,1200),true);
assert.equal(needsWordOverview(21,1200),false);
assert.equal(needsWordOverview(300,1200),false);
console.log('Timeline overview: exact cut coverage, overlapping words, gaps, phrase identity and density threshold passed.');
