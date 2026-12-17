// One promise reaction per transport. Completed operations can unsubscribe.
const groups=new WeakMap();
export function onSessionClose(session,listener) {
  let group=groups.get(session);
  if (!group) {
    group={closed:false,listeners:new Set()};
    groups.set(session,group);
    session.closed.then(()=>{
      group.closed=true;
      for (const notify of group.listeners) notify();
      group.listeners.clear();
    });
  }
  if (group.closed) queueMicrotask(listener);
  else group.listeners.add(listener);
  return ()=>group.listeners.delete(listener);
}
