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

  return {
    snapshot,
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
        request.count=ids.filter(id=>{
          const job=getJob(id);
          return job && job.kind!=='error';
        }).length;
        request.status=request.count===0 ? 'failed':request.count<ids.length ? 'partial':'added';
      } catch (error) {
        request.status='failed';
        throw error;
      } finally {
        if (requests.get(id)===request) {
          request.expiry=setTimeout(()=>{
            remove(request);
            notify();
          },RESULT_DISPLAY_MS);
          const finished=[...requests.values()].filter(entry=>entry.status!=='preparing');
          for (const entry of finished.slice(0,Math.max(0,finished.length-TRANSFER_SUBMISSION_LIMIT))) remove(entry);
          notify();
        }
      }
    },
  };
}
