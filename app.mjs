import {parseSrt,parseSrtWithDiagnostics,compareTracks,formatTime,csvReport} from './compare.mjs';
import {mediaState,seekMedia,rowPreviewTime,frameSamples,playbackSync} from './media.mjs';
import {recognizePng} from './ocr.mjs';
const $=id=>document.getElementById(id), a=$('beforeVideo'), b=$('afterVideo'), seek=$('seek'), status=$('status'), importDialog=$('importDialog');
const store={rows:[],filter:'open',selected:null,active:false,pairs:false,duration:0,label:'',sources:[],generation:0,playing:false};
const types={same:'一致',changed:'文字差异',missing:'疑似遗漏',extra:'疑似新增'}, reviewed={confirmed:'已确认',ignored:'已忽略'};
const plain=s=>formatTime(s).split('.')[0];
const isDiff=r=>r.type!=='same';
function announce(s){status.textContent=s;}
function on(id,event,handler){$(id).addEventListener(event,handler);}
function sync(t){
  const time=seekMedia([a,b],t,store.duration);
  if(time!==null)updateTime(time);
}
function updateTime(t){seek.value=t;$('timeNow').textContent=plain(t);}
function updateIconControl(id, icon, label){const btn=$(id);btn.querySelector('use').setAttribute('href', 'icons.svg#'+icon);btn.setAttribute('aria-label',label);btn.title=label;}
function setPlaying(playing){store.playing=playing;updateIconControl('play',playing?'pause':'play',playing?'暂停':'播放');}
function pause(){a.pause();b.pause();setPlaying(false);}
function refreshMedia(){
  const info=mediaState([a,b],store.rows), av=info.available.includes(a), bv=info.available.includes(b);
  store.duration=info.duration;store.pairs=info.pairs;
  seek.max=store.duration||1;seek.disabled=!store.duration||store.active;$('timeTotal').textContent=plain(store.duration);
  $('play').disabled=!info.master||store.active;$('mute').disabled=!av;
  $('beforeSpec').textContent=av?`${a.videoWidth} × ${a.videoHeight}`:'原始素材';
  $('afterSpec').textContent=bv?`${b.videoWidth} × ${b.videoHeight}`:'待检素材';
  const unequal=store.pairs&&Math.abs(a.duration-b.duration)>.25;
  $('pairBadge').textContent=unequal?'时长不同 · 仅比对重叠范围':store.pairs?'双路联动':av||bv?'单路预览':'文本比对';
  $('pairBadge').title=unequal?'仅播放两段视频的共同时间范围。请确保两份素材起点对齐。':'';
  renderLine();
}
function setVideos(sa,sb,preload='metadata'){
  pause(); store.sources.filter(src=>src.startsWith('blob:')).forEach(src=>URL.revokeObjectURL(src));
  store.sources=[sa,sb].filter(Boolean);
  [sa,sb].forEach((src,i)=>{const v=i?b:a, empty=$(i?'afterEmpty':'beforeEmpty'); v.preload=preload; empty.textContent='未导入视频'; if(src){v.src=src;empty.hidden=true;}else{v.removeAttribute('src');empty.hidden=false;}v.load();});
  updateTime(0);refreshMedia();
}
function renderLine(){
  const track=$('track'), ruler=$('ruler');track.replaceChildren();ruler.replaceChildren();
  const duration=store.duration||12;
  [0,.25,.5,.75,1].forEach(p=>{const s=document.createElement('span');s.textContent=plain(p*duration);ruler.append(s);});
  store.rows.filter(isDiff).forEach(r=>{
    const pos=Math.max(1,Math.min(100,Math.round(r.start/duration*99)+1)),m=document.createElement('button');
    m.className='marker m'+pos;m.dataset.status=r.status;m.title=`${formatTime(r.start)} ${types[r.type]}`;m.setAttribute('aria-label',m.title);m.textContent='◆';
    m.addEventListener('click',()=>{if(store.filter!=='all'&&((store.filter==='open')!==(r.status==='open')))store.filter='all';selectRow(r,true);});
    track.append(m);
  });
}
function diffText(el,one,other){
  const x=Array.from(one),y=Array.from(other);if(!x.length){el.textContent='（无字幕）';return;}
  let n=0,k=0;
  while(n<x.length&&n<y.length&&x[n]===y[n])n++;
  while(k<x.length-n&&k<y.length-n&&x[x.length-1-k]===y[y.length-1-k])k++;
  el.append(x.slice(0,n).join(''));
  if(n+k<x.length){const mark=document.createElement('mark');mark.textContent=x.slice(n,x.length-k).join('');el.append(mark);}
  if(k)el.append(x.slice(-k).join(''));
}
function selectRow(r,scroll=false){
  pause();sync(rowPreviewTime(r,store.duration));store.selected=r.id;renderQueue();
  if(scroll)document.getElementById('row-'+r.id)?.scrollIntoView({block:'nearest'});
}
function renderQueue(){
  const list=$('queueList');list.replaceChildren();
  const flagged=store.rows.filter(isDiff);
  $('countAll').textContent=store.rows.length;$('countDiff').textContent=flagged.length;$('countDone').textContent=flagged.filter(r=>r.status!=='open').length;
  $('exportBtn').disabled=!store.rows.length;
  document.querySelectorAll('[data-filter]').forEach(btn=>{const active=btn.dataset.filter===store.filter;btn.classList.toggle('is-active',active);btn.setAttribute('aria-pressed',active);});
  const visible=store.filter==='all'?store.rows:flagged.filter(r=>store.filter==='open'?r.status==='open':r.status!=='open');
  if(!visible.length){const el=document.createElement('p');el.className='empty-list';el.textContent=!store.rows.length?'导入素材后，这里会显示比对结果。':store.filter==='done'?'还没有复核记录。':'没有待复核的字幕差异。';list.append(el);}
  visible.forEach(r=>{
    const el=$('rowTmpl').content.firstElementChild.cloneNode(true);el.id='row-'+r.id;el.classList.toggle('selected',r.id===store.selected);
    const stamp=el.querySelector('.stamp');stamp.textContent='↗ '+formatTime(r.start);stamp.title='跳到这段字幕';stamp.onclick=()=>{selectRow(r);$('row-'+r.id)?.querySelector('.stamp')?.focus({preventScroll:true});};
    const tag=el.querySelector('.tag');tag.textContent=reviewed[r.status]??types[r.type];tag.classList.toggle('quiet',r.status!=='open'||!isDiff(r));
    if(isDiff(r)){diffText(el.querySelector('.beforeText'),r.before,r.after);diffText(el.querySelector('.afterText'),r.after,r.before);}
    else {el.querySelector('.beforeText').textContent=r.before;el.querySelector('.afterText').textContent=r.after;}
    const actions=el.querySelector('.review-actions');
    const controls=r.status==='open'?[['忽略','ignored'],['确认差异','confirmed']]:[['撤回复核','open']];
    if(isDiff(r))controls.forEach(([label,value])=>{const button=document.createElement('button');button.textContent=label;button.onclick=()=>{r.status=value;renderQueue();renderLine();($('row-'+r.id)?.querySelector('.stamp')??list.querySelector('.stamp')??document.querySelector('.filters .is-active'))?.focus({preventScroll:true});announce(value==='open'?'已撤回复核。':reviewed[value]+'。');};actions.append(button);});
    list.append(el);
  });
}
function loadRows(rows,label,source){
  store.label=label;store.rows=rows.map(r=>({...r,source}));store.filter='open';store.selected=null;
  $('projectName').textContent=label;$('queueSubtitle').textContent=source==='OCR'?'OCR 取样信号，需人工确认':'优先处理有差异的片段';
  renderQueue();refreshMedia();announce(source==='演示SRT'?'演示素材为合成视频，差异为预置示例。':source==='OCR'?'OCR 比对完成，不能替代人工复核。':'素材已加载到本机。');
}
async function demo(){
  if(store.active)return;
  const generation=++store.generation;
  try{
    const texts=await Promise.all(['original','enhanced'].map(async k=>{const response=await fetch(`demo/${k}.srt`);if(!response.ok)throw Error('演示字幕读取失败。');return response.text();}));
    if(generation!==store.generation)return;
    setVideos('demo/original.mp4','demo/enhanced.mp4');
    loadRows(compareTracks(...texts.map(parseSrt)),'夜行列车 · 演示项目','演示SRT');
    const demoSources=store.sources;
    await Promise.all([a,b].map(v=>v.readyState>=1?null:eventOnce(v,'loadedmetadata')));
    if(store.sources===demoSources&&!store.selected&&a.paused&&b.paused)sync(3.5);
  }catch(e){if(generation===store.generation)announce(e.message);}
}
for(const v of [a,b]){
  v.addEventListener('loadedmetadata',refreshMedia);
  v.addEventListener('error',()=>{
    if (!v.hasAttribute('src'))return;
    const empty=$(v===a?'beforeEmpty':'afterEmpty');empty.hidden=false;empty.textContent='无法读取视频';
    refreshMedia();announce('无法读取一个视频，请尝试浏览器支持的 MP4 / WebM。');
  });
  v.addEventListener('timeupdate',()=>{
    const {master,available}=mediaState([a,b],store.rows);
    if(v!==master||store.active)return;
    updateTime(Math.min(v.currentTime,store.duration));
    const follower=available[1], action=playbackSync(v,follower,store.duration);
    if(action==='end'){pause();sync(store.duration);}
    if(action==='seek')follower.currentTime=v.currentTime;
  });
  v.addEventListener('ended',()=>{if(store.playing){pause();sync(store.duration);}});
}
on('play','click',async()=>{
  const {master,available}=mediaState([a,b],store.rows);
  if(store.active||!master)return;
  if(store.playing){pause();return;}
  if(master.currentTime>=store.duration-.09)sync(0);
  else sync(master.currentTime);
  const current=store.sources;
  setPlaying(true);
  try{await Promise.all(available.map(v=>v.play()));}
  catch(err){if(current===store.sources&&store.playing){pause();announce('视频播放失败，请检查编码格式。');}}
});
on('seek','input',()=>sync(+seek.value));
on('mute','click',()=>{a.muted=!a.muted;updateIconControl('mute',a.muted?'volume-x':'volume-2',a.muted?'取消静音':'静音');});
on('workNav','click',()=>$('workspace').focus());
on('demoBtn','click',demo);
on('helpNav','click',()=>$('helpDialog').showModal());
document.querySelectorAll('[data-close]').forEach(btn=>btn.onclick=()=>btn.closest('dialog').close());
for(const btn of document.querySelectorAll('[data-filter]'))btn.onclick=()=>{store.filter=btn.dataset.filter;renderQueue();};
on('exportBtn','click',()=>{
  const url=URL.createObjectURL(new Blob([csvReport(store.rows)],{type:'text/csv;charset=utf-8'}));
  const link=document.createElement('a');link.href=url;link.download='帧检-字幕复核.csv';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);announce('已生成复核 CSV。');
});
let langs=[];
function updateOcrCapability(){
  const ok=$('language').value.split('+').every(l=>langs.includes(l));
  $('ocrBtn').disabled=!ok;
  $('ocrAvailability').textContent=ok?'本机识别可用。':'当前语言模型不可用。请启动本地服务并安装对应 Tesseract 语言包，或对比 SRT。';
}
async function openImport(){
  if(store.active)return;
  $('importForm').reset();$('importError').textContent='';importDialog.showModal();
  try{const response=await fetch('/api/status');langs=(await response.json()).languages??[];}catch{langs=[];}
  updateOcrCapability();
}
on('filesNav','click',openImport);on('importBtn','click',openImport);on('language','change',updateOcrCapability);
function mediaInputs(){return [$('videoA').files[0],$('videoB').files[0]];}
function setLocal(media,preload='metadata'){setVideos(...media.map(f=>f?URL.createObjectURL(f):null),preload);}
function titleFor(media,fallback='本地字幕项目'){return media.find(Boolean)?.name??fallback;}
on('importForm','submit',async(e)=>{
  e.preventDefault();if(store.active)return;
  const media=mediaInputs(), subs=[$('srtA').files[0],$('srtB').files[0]];
  try{
    if(subs.some(Boolean)&&!subs.every(Boolean))throw Error('请各选一份 SRT，再开始对比。');
    if(!media.some(Boolean)&&!subs.some(Boolean))throw Error('请选择视频或两份 SRT。');
    if(subs.some(f=>f?.size>4_000_000))throw Error('请使用 4 MB 以内的 SRT。');
    const tracks=subs.every(Boolean)?await Promise.all(subs.map(async f=>{
      const bytes=await f.arrayBuffer();
      let raw;
      try{raw=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}
      catch{throw Error(`「${f.name}」不是有效的 UTF-8 字幕。请另存为 UTF-8 后重新导入。`);}
      const {cues,invalidBlocks}=parseSrtWithDiagnostics(raw);
      if(invalidBlocks.length){
        const examples=invalidBlocks.slice(0,3).join('、');
        return {error:`「${f.name}」有 ${invalidBlocks.length} 段时间轴或字幕文本无效（第 ${examples} 段）。`};
      }
      if(raw.trim()&&!cues.length)return {error:`「${f.name}」未包含有效时间轴和文本。`};
      return {cues};
    })):[];
    const issues=tracks.flatMap(t=>t.error?[t.error]:[]);
    if(issues.length)throw Error(issues.join(' ')+' 请修正后重新导入，当前复核未替换。');
    ++store.generation;
    setLocal(media);
    loadRows(tracks.length?compareTracks(...tracks.map(t=>t.cues)):[],titleFor(media),'SRT');importDialog.close();
  }catch(err){$('importError').textContent=err.message;}
});
function eventOnce(el,type,timeout=7000){return new Promise((resolve,reject)=>{
  const cleanup=()=>{clearTimeout(timer); el.removeEventListener(type,good);el.removeEventListener('error',fail);};
  const good=()=>{cleanup();resolve();},bad=(message)=>{cleanup();reject(Error(message));},fail=()=>bad('视频无法解码。');
  const timer=setTimeout(()=>bad('等待视频超时，请检查视频文件。'),timeout);
  el.addEventListener(type,good,{once:true});el.addEventListener('error',fail,{once:true});
});}
let currentOcr=null;
on('cancelOcr','click',()=>{currentOcr?.abort();$('cancelOcr').disabled=true;announce('正在停止本地 OCR…');});
async function capture(v,t,region,lang,signal){
  if(Math.abs(v.currentTime-t)>.01||v.readyState<2){const done=eventOnce(v,'seeked');v.currentTime=t;await done;}
  const c=document.createElement('canvas'),w=v.videoWidth,h=v.videoHeight;
  const x=Math.round(w*.06),y=Math.round(h*(1-region)),cw=w-2*x,ch=h-y;
  c.width=Math.min(cw,1200);c.height=Math.max(1,Math.round(ch*c.width/cw));
  c.getContext('2d').drawImage(v,x,y,cw,ch,0,0,c.width,c.height);
  const blob=await new Promise(resolve=>c.toBlob(resolve,'image/png'));
  if(!blob)throw Error('无法生成 OCR 截图。');
  return recognizePng(blob,lang,{signal});
}
on('ocrBtn','click',async()=>{
  if(store.active)return;
  const media=mediaInputs(),lang=$('language').value,region=$('region').value==='tall'?.4:.28;
  if(!media.every(Boolean)){$('importError').textContent='OCR 需要增强前后两段本地视频。';return;}
  const run=new AbortController();currentOcr=run;
  store.active=true;++store.generation;store.rows=[];renderQueue();setLocal(media,'auto');importDialog.close();
  $('cancelOcr').hidden=false;$('cancelOcr').disabled=false;announce('正在读取两段本地视频…');
  for(const id of ['demoBtn','importBtn','filesNav'])$(id).disabled=true;
  try{
    await Promise.all([a,b].map(v=>v.readyState>=1?null:eventOnce(v,'loadedmetadata')));
    if(run.signal.aborted)throw Error('已停止本地 OCR。');
    const d=Math.min(a.duration,b.duration);
    if(!Number.isFinite(d)||d<=.1)throw Error('无法确定视频时长。');
    if(d>60)throw Error('本地 OCR MVP 对比最多 60 秒，请剪出一个短片段。');
    const first=[],second=[],samples=frameSamples(d);
    for(const [i,{start,end,target}] of samples.entries()){
      announce(`本机识别中：${i+1} / ${samples.length}`);
      const result=await Promise.allSettled([capture(a,target,region,lang,run.signal),capture(b,target,region,lang,run.signal)]);
      if(run.signal.aborted)throw Error('已停止本地 OCR。');
      const failed=result.find(r=>r.status==='rejected');
      if(failed)throw failed.reason;
      const [x,y]=result.map(r=>r.value);
      if(x)first.push({start,end,text:x});if(y)second.push({start,end,text:y});
    }
    const rows=compareTracks(first,second);loadRows(rows,titleFor(media),'OCR');sync(0);
    if(!rows.length)announce('所有取样帧都未识别出文字；请检查语言、区域或使用 SRT。');
  }catch(e){loadRows([],titleFor(media),'OCR');sync(0);announce(e.message);}
  finally{currentOcr=null;store.active=false;$('cancelOcr').hidden=true;for(const id of ['demoBtn','importBtn','filesNav'])$(id).disabled=false;refreshMedia();}
});
demo();
