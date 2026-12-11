export function parseSrtWithDiagnostics(input) {
  const ts = s => { const m = /^(\d{2,}):(\d{2}):(\d{2})[,.](\d{3})$/.exec(s); return m && +m[2]<60 && +m[3]<60 ? 3600*m[1]+60*m[2]+ +m[3]+m[4]/1000 : NaN; };
  const cues=[], invalidBlocks=[];
  input.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trim().split(/\n(?:[ \t]*\n)+/).forEach((block,index)=>{
    const parts=block.split('\n'), i=parts.findIndex(l=>l.includes('-->'));
    if(i<0) return;
    const range=parts[i].trim().split(/\s*-->\s*/);
    const start=ts(range[0]), end=ts(range[1].trim().split(/\s+/)[0]);
    const text=parts.slice(i+1).join('\n').trim();
    if(range.length===2 && Number.isFinite(start) && Number.isFinite(end) && start<end && text) cues.push({start,end,text});
    else invalidBlocks.push(index+1);
  });
  return {cues:cues.sort((a,b)=>a.start-b.start),invalidBlocks};
}
export function parseSrt(input) {
  return parseSrtWithDiagnostics(input).cues;
}
export const normalize = s => s.normalize('NFC').replace(/<\/?(?:i|b|u|font)(?:\s+[^>]*)?>/gi,'').replace(/\s+/gu,'').trim();
export function compareTracks(first, second) {
  const B=[...second].sort((a,b)=>a.start-b.start), A=[...first].sort((a,b)=>a.start-b.start);
  const result=[], matched=new Set(); let low=0;
  for(const a of A){
    while(low<B.length && B[low].end<=a.start) low++;
    let index=-1, best=-1;
    for(let j=low;j<B.length&&B[j].start<a.end;j++){
      if(matched.has(j)) continue;
      const b=B[j], overlap=Math.min(a.end,b.end)-Math.max(a.start,b.start);
      const iou=overlap/Math.max(a.end-a.start,b.end-b.start);
      if(iou>0.2 && iou>best){index=j;best=iou;}
    }
    const b=B[index]; if(b) matched.add(index);
    result.push({start:a.start,end:a.end,before:a.text,after:b?.text??'',type:!b?'missing':normalize(a.text)===normalize(b.text)?'same':'changed'});
  }
  B.forEach((b,i)=>{if(!matched.has(i)) result.push({start:b.start,end:b.end,before:'',after:b.text,type:'extra'});});
  return result.sort((a,b)=>a.start-b.start).map((r,i)=>({...r,id:i+1,status:'open'}));
}
export function formatTime(s) {
  const ms=Math.max(0,Math.round(s*1000)); const p=(x,n)=>String(x).padStart(n,'0');
  return `${p(Math.floor(ms/3600000),2)}:${p(Math.floor(ms/60000)%60,2)}:${p(Math.floor(ms/1000)%60,2)}.${p(ms%1000,3)}`;
}
export function csvReport(rows) {
  const enc=v=> {let s=String(v??''); if(/^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(s)) s="'"+s; return '"'+s.replace(/"/g,'""')+'"';};
  return '\uFEFF'+[['时间','结束','类型','增强前','增强后','复核状态','来源'],...rows.map(r=>[formatTime(r.start),formatTime(r.end),r.type,r.before,r.after,r.status,r.source??'SRT'])].map(row=>row.map(enc).join(',')).join('\r\n');
}
