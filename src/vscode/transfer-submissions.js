import { TERMINAL } from '../domain/transfer-job.js';
import { TRANSFER_SUBMISSION_LIMIT } from '../shared/browser-messages.js';

const RESULT_DISPLAY_MS=5_000;

export function trackTransferSubmissions(publish,isCurrent,getJob) {
  const requests=new Map();
  const snapshot=()=>[...requests.values()].filter(request=>isCurrent(request.owner)).slice(-TRANSFER_SUBMISSION_LIMIT)
    .map(({id,name,selected,status,count})=>({id,name,selected,status,count}));
  const notify=()=>publish(snapshot());
  const remove=request=>{
    clearTimeout(request.expiry);
    requests.delete(request.id);
  };

  // Retire each confirmation independently, even if another batch is still running.
  const finished=request=>{
    if (request.status!=='added') return false;
    while (request.pending.length) {
      const job=getJob(request.pending.at(-1));
      if (job && !TERMINAL.includes(job.state)) return false;
      request.pending.pop();
    }
    return true;
  };

  return {
    snapshot,
    refresh() {
      let changed=false;
      for (const request of requests.values()) {
        if (finished(request)) {
          remove(request);
          changed=true;
        }
      }
      if (changed) notify();
    },
    dispose() {
      for (const request of requests.values()) remove(request);
    },
    async run(id,owner,names,submit) {
      const previous=requests.get(id);
      if (previous) remove(previous);
      const request={id,owner,name:names[0],selected:names.length,status:'preparing',count:0};
      requests.set(id,request);
      notify();
      try {
        const {ids}=await submit();
        request.pending=ids.filter(id=>{
          const job=getJob(id);
          return job && job.kind!=='error';
        });
        request.count=request.pending.length;
        request.status=request.count===0 ? 'failed':request.count<ids.length ? 'partial':'added';
      } catch (error) {
        request.status='failed';
        throw error;
      } finally {
        if (requests.get(id)===request) {
          if (finished(request)) remove(request);
          else request.expiry=setTimeout(()=>{
            remove(request);
            notify();
          },RESULT_DISPLAY_MS);
          const results=[...requests.values()].filter(entry=>entry.status!=='preparing');
          for (const entry of results.slice(0,Math.max(0,results.length-TRANSFER_SUBMISSION_LIMIT))) remove(entry);
          notify();
        }
      }
    },
  };
}
