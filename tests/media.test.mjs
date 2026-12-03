import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mediaState,seekMedia,rowPreviewTime,frameSamples,playbackSync} from '../media.mjs';
const video=(opts={})=>({hasAttribute:()=>true,error:null,readyState:2,duration:12,currentTime:0,paused:true,seeking:false,...opts});

test('common playhead cannot overrun shorter video and moves both streams',()=>{
  const a=video(), b=video({duration:5});
  assert.equal(mediaState([a,b],[]).duration,5);
  assert.equal(seekMedia([a,b],10,5),5); assert.equal(a.currentTime,5);assert.equal(b.currentTime,5);
  assert.equal(seekMedia([a,b],-1,5),0); assert.equal(a.currentTime,0);assert.equal(b.currentTime,0);
  assert.equal(seekMedia([a,b],NaN,5),null);
});
test('second video becomes master if first is unavailable; subtitles alone keep seekable text timeline',()=>{
  const a=video({error:{}}), b=video({duration:3});
  assert.deepEqual(mediaState([a,b],[]),{available:[b],duration:3,master:b,pairs:false});
  assert.equal(mediaState([a,video({readyState:0})],[{end:9},{end:6}]).duration,9);
});
test('playback corrections do not fight an active seek and stop at shared end',()=>{
  const a=video({paused:false,currentTime:1}),b=video({currentTime:1.1});
  assert.equal(playbackSync(a,b,3),'none');
  b.currentTime=1.3;assert.equal(playbackSync(a,b,3),'seek');
  b.seeking=true;assert.equal(playbackSync(a,b,3),'none');
  a.currentTime=2.97;assert.equal(playbackSync(a,b,3),'end');
});
test('short subtitle and OCR tail positions never select a later or earlier segment',()=>{
  assert.equal(rowPreviewTime({start:3,end:3.1},12),3.05);
  const samples=frameSamples(4.04);
  assert.equal(samples.length,3);
  for (const r of samples) assert.ok(r.target>r.start&&r.target<r.end);
});

test('OCR evidence keeps its sample time while subtitle rows retain their offset',()=>{
  const [,sample]=frameSamples(4.2);
  const row={start:sample.start,end:sample.end};
  assert.equal(rowPreviewTime(row,4.2),2.25);
  assert.equal(rowPreviewTime({...row,previewTime:sample.target},4.2),2.55);
  assert.equal(rowPreviewTime({...row,previewTime:sample.target},2.4),2.4);
  const tail=frameSamples(4.18).at(-1);
  assert.equal(rowPreviewTime({...tail,previewTime:tail.target},4.18),tail.target);
});
