import {test} from 'node:test';
import assert from 'node:assert/strict';
import {recognizePng} from '../ocr.mjs';
const png=new Blob(['unit fixture'],{type:'image/png'});
test('OCR uses same-origin endpoint and specified language',async()=>{
  const result=await recognizePng(png,'chi_sim',{fetchFn:async(url,opts)=>{
    assert.equal(url,'/api/ocr');
    assert.equal(opts.headers['X-OCR-Language'],'chi_sim');
    assert.equal(opts.body,png);
    return {ok:true,json:async()=>({text:'未班列车'})};
  }});
  assert.equal(result,'未班列车');
});
test('OCR surfaces local status, network, and malformed-response failures distinctly',async()=>{
  const cases=[
    [async()=>({ok:false,json:async()=>({error:'需要安装语言包'})}),/需要安装语言包/],
    [async()=>{throw new TypeError('failed to fetch');},/无法连接本地/],
    [async()=>({ok:true,json:async()=>({unexpected:true})}),/返回无效结果/],
  ];
  for(const [fetchFn,expect] of cases)await assert.rejects(recognizePng(png,'eng',{fetchFn}),expect);
});
test('OCR recognises both cancellation and timeouts, and aborts underlying requests',async()=>{
  const fetchFn=(url,{signal})=>new Promise((_,reject)=>{
    const abort=()=>reject(new DOMException('Aborted','AbortError'));
    if(signal.aborted)abort();else signal.addEventListener('abort',abort,{once:true});
  });
  const ctrl=new AbortController();
  const cancelled=recognizePng(png,'eng',{signal:ctrl.signal,fetchFn});
  ctrl.abort();
  await assert.rejects(cancelled,/已停止/);
  await assert.rejects(recognizePng(png,'eng',{fetchFn,timeoutMs:15}),/响应超时/);
});
