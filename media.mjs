/** Shared playback policy. Both viewers use a single logical clock. */
export function ready(video) {
  return video.hasAttribute('src') && !video.error && video.readyState >= 1 &&
    Number.isFinite(video.duration) && video.duration > 0;
}
export function mediaState(videos, rows) {
  const available = videos.filter(ready);
  const duration = available.length
    ? Math.min(...available.map(v=>v.duration))
    : rows.reduce((max,row)=>Math.max(max,row.end),0);
  return {available,duration,master:available[0]??null,pairs:available.length===2};
}
export function seekMedia(videos, target, duration) {
  if (!Number.isFinite(target)) return null;
  const t = Math.min(Math.max(0,target),duration);
  videos.filter(ready).forEach(v => { v.currentTime = t; });
  return t;
}
export function rowPreviewTime(row, duration) {
  const target=row.previewTime ?? row.start + Math.min(.25, (row.end-row.start)/2);
  return Math.min(duration || row.end, target);
}
export function frameSamples(duration, every=2) {
  return Array.from({length:Math.ceil(duration/every)},(_,i)=>{
    const start=i*every, end=Math.min(duration,start+every);
    const target=start+Math.min(.55,(end-start)/2);
    return {start,end,target};
  });
}
export function playbackSync(master, follower, duration) {
  if (!master || master.paused || master.seeking) return 'none';
  if (master.currentTime>=duration-.045) return 'end';
  if (follower && !follower.seeking && Math.abs(follower.currentTime-master.currentTime)>.18) return 'seek';
  return 'none';
}
