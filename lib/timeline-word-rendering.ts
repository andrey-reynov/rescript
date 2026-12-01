import type {TimeRange, Word} from './types';

export type TimelineWord = Word & {memberIds:number[]; members:Word[]};

/** Indexed equivalent of isWordCutOut for a lane with many words and cuts. */
export function cutCoverage(cuts: readonly TimeRange[]) {
  const ranges = [...cuts].sort((a,b)=>a.start-b.start);
  const ends: number[] = [];
  for (const range of ranges) ends.push(Math.max(ends.at(-1) ?? -Infinity, range.end));
  return (word: Word) => {
    if (word.deleted) return true;
    if (word.end-word.start <= 1e-4) return false;
    let lo=0, hi=ranges.length;
    while (lo<hi) {const mid=(lo+hi)>>>1;if(word.start>=ranges[mid].start-1e-4)lo=mid+1;else hi=mid;}
    return lo>0 && word.end<=ends[lo-1]+1e-4;
  };
}

/** Use an overview only when individual chips are denser than screen pixels. */
export function needsWordOverview(count:number,width:number) {
  return width>0 && count>Math.max(200, width/4);
}

/** Match paint order, including overlapping speech; gaps remain empty space. */
export function hitTimelineWord(words:readonly TimelineWord[],x:number,pps:number) {
  for(let i=words.length-1;i>=0;i--) {
    const word=words[i],left=word.start*pps;
    if(x>=left && x<left+Math.max(1,(word.end-word.start)*pps-1))return word;
  }
  return undefined;
}
