/** Call the same-machine OCR service, translating transport and result failures. */
export async function recognizePng(blob,language,{signal,timeoutMs=22000,fetchFn=fetch}={}) {
  const controller=new AbortController(), abort=()=>controller.abort();
  const timeout=setTimeout(abort,timeoutMs);
  if(signal?.aborted)abort();
  signal?.addEventListener('abort',abort,{once:true});
  try{
    const response=await fetchFn('/api/ocr',{method:'POST',headers:{'Content-Type':'image/png','X-OCR-Language':language},body:blob,signal:controller.signal});
    const data=await response.json().catch(()=>({}));
    if(!response.ok||typeof data.text!=='string')throw Error(data.error||'本地 OCR 返回无效结果。可重试或改用 SRT。');
    return data.text;
  }catch(err){
    if(err.name==='AbortError'&&signal?.aborted)throw Error('已停止本地 OCR。');
    if(err.name==='AbortError')throw Error('本地 OCR 响应超时。可重试或改用 SRT。');
    if(err.name==='TypeError')throw Error('无法连接本地 OCR 服务。请确认服务正在运行，或改用 SRT。');
    throw err;
  }finally{
    clearTimeout(timeout);
    signal?.removeEventListener('abort',abort);
  }
}
