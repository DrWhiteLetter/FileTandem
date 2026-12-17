/** @typedef {{id:string,batchId:string,profileId:string,server:string,direction:'upload'|'download',source:string,target:string,lockKey:string,state:string,bytes:number}} TransferJob */
export const TERMINAL=['completed','skipped','failed','cancelled','interrupted'];
const transitions={queued:['running','failed','cancelled','interrupted','skipped'],running:['completed','skipped','failed','cancelled','interrupted']};
export function transition(job,state) {if (!transitions[job.state]?.includes(state)) throw new Error(`Ungültiger Auftragsübergang: ${job.state} → ${state}`);return {...job,state};}
export function batchState(jobs) {
  if (jobs.some(j => j.state === 'running')) return 'running';
  if (jobs.some(j => j.state === 'queued')) return 'queued';
  if (jobs.some(j => ['failed','interrupted'].includes(j.state))) return 'failed';
  if (jobs.some(j => j.state === 'cancelled')) return 'cancelled';
  return jobs.every(j => j.state === 'skipped') ? 'skipped':'completed';
}
export function locksOverlap(a,b) {
  const left=a.endsWith('/') ? a : a+'/';
  const right=b.endsWith('/') ? b : b+'/';
  return left.startsWith(right) || right.startsWith(left);
}

/** Drop expendable history only. Preserve the full parent/resume chain of every survivor. */
export function compactHistory(jobs,{pressure=false,protectedBatches=new Set()}={}) {
  const byId=new Map(jobs.map(job=>[job.id,job]));
  const keep=new Set();
  const pending=[];
  const retain=root=>{
    pending.push(root);
    while (pending.length) {
      const job=pending.pop();
      if (!job || keep.has(job.id)) continue;
      keep.add(job.id);
      pending.push(byId.get(job.parentId),byId.get(job.resumeFrom));
    }
  };
  for (const job of jobs) {
    const unfinished=!TERMINAL.includes(job.state);
    const checkpoint=job.attempt && !job.committed && !job.partialCleaned;
    const expendable=job.historyHidden || (pressure && ['completed','skipped'].includes(job.state));
    if (!expendable || unfinished || checkpoint || protectedBatches.has(job.batchId)) retain(job);
  }
  return jobs.filter(job=>keep.has(job.id));
}
