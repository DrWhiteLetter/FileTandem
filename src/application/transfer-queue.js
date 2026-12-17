import { transition,batchState,locksOverlap,TERMINAL,compactHistory } from '../domain/transfer-job.js';
export class TransferQueue {
  #jobs=new Map();#waiting=new Map();#active=new Map();#scheduled=false;#disposed=false;#progressAt=0;#notifyTimer;#notifiedAt=0;#maintenance=new Set();
  constructor({run,onChange=() => {},limit=2,maxConcurrency=Infinity,submitting=new Set(),childTarget,notifyInterval=0}) {this.childTarget=childTarget;this.submitting=submitting;this.maxConcurrency=maxConcurrency;this.notifyInterval=notifyInterval;this.run=run;this.onChange=onChange;this.limit=limit;this.paused=false;}
  get(id) {const job=this.#jobs.get(id);return job && {...job};}
  list(profileId) {return [...this.#jobs.values()].filter(j => !profileId || j.profileId === profileId).map(j => ({...j}));}
  restore(jobs) {if (this.#jobs.size) throw new Error('Queue bereits initialisiert.');for (const job of jobs) {this.#jobs.set(job.id,{...job});if(job.state==='queued') this.#enqueue(job);}this.#notify();}
  batches() {return [...new Set(this.list().map(j => j.batchId))].map(id => ({id,state:batchState(this.list().filter(j => j.batchId === id))}));}
  #compact(pressure=false,addingBatch) {
    const jobs=[...this.#jobs.values()];
    const protectedBatches=new Set(jobs.filter(job=>!TERMINAL.includes(job.state)).map(job=>job.batchId));
    if (addingBatch) protectedBatches.add(addingBatch);
    for (const batch of this.submitting) protectedBatches.add(batch);
    const kept=compactHistory(jobs,{pressure,protectedBatches});
    this.#jobs=new Map(kept.map(job=>[job.id,job]));
  }
  add(raw) {
    if (this.#disposed || this.#jobs.has(raw.id) || !['upload','download'].includes(raw.direction) || ![raw.id,raw.batchId,raw.profileId,raw.server,raw.source,raw.target,raw.lockKey].every(v => typeof v === 'string' && v)) throw new Error('Ungültiger Transferauftrag.');
    if (this.#jobs.size>=10000) {
      this.#compact(true,raw.batchId);
      if (this.#jobs.size>=10000) throw new Error('Journalgrenze überschritten.');
    }
    const job={...raw,state:'queued',bytes:0,error:'',started:0,rate:0};this.#jobs.set(job.id,job);this.#enqueue(job);this.#notify();this.#schedule();return job.id;
  }
  #enqueue(job) {let ids=this.#waiting.get(job.server);if(!ids) {ids=new Set();this.#waiting.set(job.server,ids);}ids.add(job.id);}
  #dequeue(job) {const ids=this.#waiting.get(job.server);ids?.delete(job.id);if(!ids?.size) this.#waiting.delete(job.server);}
  #notify(force=false) {
    if(!force && this.notifyInterval && Date.now()-this.#notifiedAt<this.notifyInterval) {
      this.#notifyTimer ??= setTimeout(()=>{this.#notifyTimer=undefined;this.#notify(true);},this.notifyInterval-(Date.now()-this.#notifiedAt));return;
    }
    clearTimeout(this.#notifyTimer);this.#notifyTimer=undefined;this.#notifiedAt=Date.now();this.onChange(this.list());
  }
  #schedule() {if (!this.#scheduled) {this.#scheduled=true;setImmediate(() => {this.#scheduled=false;this.#pump();});}}
  #pump() {
    if (this.paused || this.#disposed) return;
    for (const [server,ids] of this.#waiting) {
    let count=[...this.#active.values()].filter(a=>a.job.server===server).length;
    for (const id of ids) {
      let job=this.#jobs.get(id);
      if (typeof this.limit==='function') {
        if (count>=this.limit(job)) {
          if (count>=this.maxConcurrency) break;
          continue;
        }
      } else if (count>=this.limit) break;
      if (job.state !== 'queued') continue;
      if (job.parentId) {const parent=this.#jobs.get(job.parentId);if (!parent || ['failed','cancelled','interrupted'].includes(parent.state)) {this.#jobs.set(job.id,transition(job,'cancelled'));this.#dequeue(job);this.#notify();continue;}if (parent.state === 'skipped') {this.#jobs.set(job.id,transition(job,'skipped'));this.#dequeue(job);this.#notify();continue;}if (parent.state !== 'completed') continue;
        if (parent.finalTarget && !job.resumeFrom && this.childTarget) {
          try {job={...job,...this.childTarget(job,parent)};}
          catch {
            this.#jobs.set(id,{...transition(job,'failed'),error:'Invalid transfer target.'});
            this.#dequeue(job);
            this.#notify();
            continue;
          }
        }
      }
      const active=[...this.#active.values()];
      if ([...this.#maintenance].some(key => locksOverlap(key,job.lockKey)) || active.some(a => [a.job.lockKey,...(a.extra ?? [])].some(key => locksOverlap(key,job.lockKey)))) continue;
      this.#dequeue(job);count++;const controller=new AbortController();this.#active.set(job.id,{job,controller});
      this.#jobs.set(job.id,{...transition(job,'running'),started:Date.now()});this.#notify();
      Promise.resolve().then(() => this.run({...job},controller.signal,progress => {
        const current=this.#jobs.get(job.id);if (current.state !== 'running') return;
        const bytes=Number.isFinite(progress.bytes) ? progress.bytes:current.bytes;
        this.#jobs.set(job.id,{...current,bytes,resumedBytes:progress.resumedBytes ?? current.resumedBytes ?? 0,rate:(bytes-(progress.resumedBytes ?? 0))/Math.max(.001,(Date.now()-current.started)/1000)});if (Date.now()-this.#progressAt >= 100) {this.#progressAt=Date.now();this.#notify();}
      })).then(result => {
        const current=this.#jobs.get(job.id);this.#jobs.set(job.id,{...transition(current,controller.signal.aborted && !result?.committed ? 'cancelled':result?.skipped ? 'skipped':'completed'),...result, state:controller.signal.aborted && !result?.committed ? 'cancelled':result?.skipped ? 'skipped':'completed'});
      },error => {const current=this.#jobs.get(job.id);this.#jobs.set(job.id,{...transition(current,this.#disposed ? 'interrupted':controller.signal.aborted || error.code === 'USER_CANCELLED' ? 'cancelled':'failed'),errorCode:typeof error.code==='string' && /^[A-Z0-9_-]{1,64}$/.test(error.code) ? error.code:'TRANSFER_FAILED',error:controller.signal.aborted ? 'Abgebrochen.':error.publicMessage ?? 'Transfer fehlgeschlagen; Quelle/Ziel und Verbindung prüfen.'});})
        .finally(() => {this.#active.delete(job.id);this.#notify(!this.#active.size && !this.#waiting.size);this.#schedule();});
    }
    }
    if(this.#notifyTimer && !this.#active.size && !this.#waiting.size) this.#notify(true);
  }
  pause(value=true) {this.paused=value;this.#notify();if (!value) this.#schedule();}
  cancel(id) {
    const job=this.#jobs.get(id);if (!job) throw new Error('Auftrag nicht gefunden.');
    if (job.state === 'queued') {this.#jobs.set(id,transition(job,'cancelled'));this.#dequeue(job);}
    this.#active.get(id)?.controller.abort();this.#notify();this.#schedule();
  }
  checkpoint(id,attempt,lockKey) {const job=this.#jobs.get(id);if (job?.state !== 'running') throw new Error('Kein aktiver Auftrag.');this.#jobs.set(id,{...job,partialCleaned:false,attempt,target:attempt.target,lockKey:lockKey ?? job.lockKey});this.#notify();}
  validateRetry(ids,{resume=false}={}) {
    if (!Array.isArray(ids) || !ids.length || ids.length > 1000 || new Set(ids).size !== ids.length) throw new Error('Ungültige Retry-Auswahl.');
    const retryable=ids.map(id => this.#jobs.get(id));
    if (retryable.some(j => !j || !['failed','cancelled','interrupted'].includes(j.state))) throw new Error('Nur fehlgeschlagene/abgebrochene/unterbrochene Aufträge können erneut gestartet werden.');
    if (resume && retryable.some(j => (j.protocol ?? 'sftp')!=='sftp' || j.kind!=='file' || !j.attempt)) throw new Error('Für diesen Auftrag ist keine geprüfte SFTP-Fortsetzung verfügbar; vollständig neu starten.');
    const parts=new Set();
    if (resume) for (const job of retryable) {
      if (parts.has(job.attempt.part)) throw new Error('Partial file in use.');
      parts.add(job.attempt.part);
      this.assertPartialIdle(job.attempt.part);
      if ([...this.#maintenance].some(key=>locksOverlap(key,job.lockKey))) throw new Error('Partial file in use.');
    }
    for (const job of retryable) {const parent=job.parentId && this.#jobs.get(job.parentId);if (job.parentId && !parent) throw new Error('Elternauftrag fehlt im Journal; neuen Ordnerauftrag anlegen.');if (parent && parent.state !== 'completed' && !ids.includes(parent.id)) throw new Error('Bitte zuerst auch den fehlgeschlagenen Elternordner auswählen.');}
    return retryable;
  }
  retry(ids,idFactory,{resume=false}={}) {
    const retryable=this.validateRetry(ids,{resume});
    if (this.#jobs.size+ids.length>10000) {
      this.#compact(true);
      if (this.#jobs.size+ids.length>10000) throw new Error('Journalgrenze überschritten.');
    }
    const mapping=new Map(retryable.map(j => [j.id,idFactory()]));const batchId=idFactory();
    for (const job of retryable) {
      const copy={...job};for (const key of ['historyHidden','verification','automatic','bytes','error','errorCode','started','rate','state','sha256','committed','finalTarget','partialPath','partialCleaned','reason','resumedBytes','resumeFrom']) delete copy[key];
      if (!resume) delete copy.attempt;else copy.resumeFrom=job.id;
      this.add({...copy,allowReplaceAll:retryable.length>1 || job.kind==='directory',id:mapping.get(job.id),batchId,parentId:mapping.get(job.parentId) ?? job.parentId,retryOf:job.id});
    }
    return batchId;
  }
  // Retain dependency/checkpoint metadata; clearing history must not break children or retries.
  clearHistory(profileId,mode,ids) {
    if (typeof profileId!=='string' || !profileId || !['successful','all'].includes(mode)) throw new Error('Invalid history selection.');
    const selected=ids===undefined ? undefined:new Set(ids);let count=0;
    for (const [id,job] of this.#jobs) {
      if (job.profileId!==profileId || job.historyHidden || !TERMINAL.includes(job.state) || mode==='successful' && job.state!=='completed' || selected && !selected.has(id)) continue;
      this.#jobs.set(id,{...job,historyHidden:true});count++;
    }
    if (count) {this.#compact();this.#notify(true);}
    return count;
  }
  assertPartialIdle(part) {
    for (const job of this.#jobs.values()) {
      if (job.attempt?.part===part && !TERMINAL.includes(job.state)) throw new Error('Partial file in use.');
    }
  }
  clearPartial(part) {this.assertPartialIdle(part);for (const [id,job] of this.#jobs) if (job.attempt?.part===part) {const copy={...job,partialCleaned:true};delete copy.attempt;this.#jobs.set(id,copy);}this.#notify();}
  async maintain(key,action) {while ([...this.#maintenance].some(held => locksOverlap(held,key)) || [...this.#active.values()].some(a => [a.job.lockKey,...(a.extra ?? [])].some(held => locksOverlap(held,key)))) await new Promise(r => setTimeout(r,10));if (this.#disposed) throw new Error('Queue beendet.');this.#maintenance.add(key);try {return await action();} finally {this.#maintenance.delete(key);this.#schedule();}}
  async withLock(id,key,action,signal) {
    while ([...this.#maintenance].some(held => locksOverlap(held,key)) || [...this.#active.entries()].some(([other,a]) => other !== id && [a.job.lockKey,...(a.extra ?? [])].some(held => locksOverlap(held,key)))) {signal.throwIfAborted();await new Promise(resolve => setTimeout(resolve,10));}
    signal.throwIfAborted();const active=this.#active.get(id);active.extra ??= [];active.extra.push(key);
    try {return await action();} finally {active.extra=active.extra.filter(value => value !== key);}
  }
  async idle() {while (this.#waiting.size || this.#active.size) await new Promise(resolve => setTimeout(resolve,10));}
  dispose() {this.#disposed=true;for (const a of this.#active.values()) a.controller.abort();for (const [id,j] of this.#jobs) if (j.state === 'queued') this.#jobs.set(id,transition(j,'interrupted'));this.#waiting.clear();this.#notify(true);}
}
