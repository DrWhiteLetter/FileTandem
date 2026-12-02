import { posix } from 'node:path';

const entryKinds=new Set(['file','directory','symlink','other']);

/** Preflight creates a bounded postorder plan without following symlinks. */
export async function planRemoteDelete(service,paths,checkPermission=()=>{}) {
  const plan=[],visited=new Set();
  const visit=async (path,depth,listedKind) => {
    if (typeof path !== 'string' || path !== posix.normalize(path) || path === '/' || !path.startsWith('/') || depth > 100 || visited.size >= 10000) throw new Error('Löschumfang überschreitet sichere Grenzen.');
    checkPermission();
    if (visited.has(path)) return;
    visited.add(path);

    // Directory listings already carry the kind. Selected roots still need a stat.
    const kind=entryKinds.has(listedKind) ? listedKind:(await service.stat(path)).kind;
    if (kind === 'directory') {
      checkPermission();
      const listing=await service.listNoFollow(path);
      for (const entry of listing.entries) {
        if (posix.dirname(entry.path) !== path) throw new Error('Ungültiger Unterpfad in Löschliste.');
        await visit(entry.path,depth+1,entry.kind);
      }
    }
    plan.push({path,kind});
  };
  for (const path of paths) await visit(path,0);
  return plan;
}

export async function executeRemoteDelete(service,plan,allowed,onEntry=()=>{}) {
  const dirs=new Set(plan.filter(entry=>entry.kind==='directory').map(entry=>entry.path));
  const parallel=service.capabilities?.pipelinedDelete ? 8:1;
  const checkPermission=()=>{if (!allowed()) throw new Error('Löschfreigabe wurde zurückgenommen.');};
  const remove=async (entry,stopped) => {
    if (stopped()) return;
    checkPermission();
    for (let parent=posix.dirname(entry.path);parent !== '/';parent=posix.dirname(parent)) {
      if (dirs.has(parent) && (await service.stat(parent)).kind !== 'directory') throw new Error('Ordner wurde während des Löschens ersetzt.');
      if (stopped()) return;
    }
    if ((await service.stat(entry.path)).kind !== entry.kind) throw new Error('Eintrag wurde während des Löschens ersetzt.');
    if (stopped()) return;
    checkPermission();
    await service.call(entry.kind === 'directory' ? 'rmdir':'unlink',entry.path);
    onEntry();
  };

  let index=0,stopped=false,failure;
  const removeBatch=async batch=>{
    await Promise.all(batch.map(async entry=>{
      try {await remove(entry,()=>stopped);}
      catch (error) {
        if (!stopped) failure=error;
        stopped=true;
      }
    }));
    if (stopped) throw failure;
  };
  // Only consecutive non-directories share a batch. Drain it before removing a directory.
  while (index<plan.length) {
    const start=index++;
    if (plan[start].kind!=='directory') {
      while (index<plan.length && index-start<parallel && plan[index].kind!=='directory') index++;
    }
    await removeBatch(plan.slice(start,index));
  }
}
