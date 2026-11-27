import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseSrt,compareTracks,formatTime,csvReport} from '../compare.mjs';
test('SRT parser accepts BOM, CRLF, multiline, dot or comma timestamp, rejects inverted/zero spans',()=>{
  assert.deepEqual(parseSrt('\uFEFF1\r\n00:00:01,100 --> 00:00:03.500\r\n字幕一\r\n字幕二\r\n\r\n2\r\n00:00:03,900 --> 00:00:03,100\r\n坏时码'),[{start:1.1,end:3.5,text:'字幕一\n字幕二'}]);
});
test('meaningful differences, overlap, and full-width Chinese character differences',()=>{
  const first=[{start:1,end:3,text:'到 家。'},{start:4,end:6,text:'轮到我。'},{start:7,end:8,text:'上一班'}];
  const second=[{start:1.1,end:2.9,text:'到家。'},{start:4.2,end:6.1,text:'轮到你。'},{start:8,end:10,text:'下一班'}];
  assert.deepEqual(compareTracks(first,second).map(r=>r.type),['same','changed','missing','extra']);
});
test('CSV encodes commas, quotes, and disables formula-prefixed cells',()=>{
  const report=csvReport([{start:1,end:3,type:'changed',before:'=SUM(1,2)',after:'说"对"',status:'confirmed'}]);
  assert.ok(report.includes('"\'=SUM(1,2)"'));assert.ok(report.includes('"说""对"""'));assert.equal(formatTime(3662.648),'01:01:02.648');
});
