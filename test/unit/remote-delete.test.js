import { trashPaths } from '../../src/application/local-delete.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { planRemoteDelete,executeRemoteDelete } from '../../src/application/remote-delete.js';
test('recursive deletion unlinks symlink without following target; refuses changed kinds',async () => {
  const nodes=new Map([['/root',{kind:'directory'}],['/root/link',{kind:'symlink'}],['/root/file',{kind:'file'}]]);const deleted=[];
  const service={stat:async p => nodes.get(p),listNoFollow:async p => ({entries:[{path:p+'/link'},{path:p+'/file'}]}),call:async (method,p) => {deleted.push([method,p]);nodes.delete(p);}};
  await assert.rejects(planRemoteDelete(service,['///']),/Grenzen/);
  const plan=await planRemoteDelete(service,['/root']);assert.equal(plan.length,3);await executeRemoteDelete(service,plan,() => true);
  assert.deepEqual(deleted,[['unlink','/root/link'],['unlink','/root/file'],['rmdir','/root']]);
  nodes.set('/root',{kind:'symlink'});await assert.rejects(executeRemoteDelete(service,[{path:'/root',kind:'directory'}],() => true),/ersetzt/);
});

test('trash failures propagate without any permanent-delete fallback',async () => {
  const calls=[];await assert.rejects(trashPaths(['/own/file','/own/other'],() => true,async (path,options) => {calls.push({path,options});throw new Error('OS trash failed');}),/trash failed/);
  assert.equal(calls.length,1);assert.deepEqual(calls[0].options,{recursive:true,useTrash:true});
});

test('permission revoked during the final stat prevents the pending write',async () => {
  let allowed=true;
  const service={
    stat:async ()=>{allowed=false;return {kind:'file'};},
    call:async ()=>assert.fail('write after permission was revoked'),
  };
  await assert.rejects(executeRemoteDelete(service,[{path:'/root/file',kind:'file'}],()=>allowed),/Löschfreigabe/);
});

test('preflight reuses listing kinds and only opens folders without following links',async () => {
  const statCalls=[],listCalls=[];
  const service={
    stat:async path=>{statCalls.push(path);return {kind:'directory'};},
    listNoFollow:async path=>{
      listCalls.push(path);
      return {entries:path==='/root' ? [
        {path:'/root/file',kind:'file'},
        {path:'/root/link',kind:'symlink'},
        {path:'/root/child',kind:'directory'},
      ]:[]};
    },
  };
  const plan=await planRemoteDelete(service,['/root']);
  assert.deepEqual(statCalls,['/root']);
  assert.deepEqual(listCalls,['/root','/root/child']);
  assert.deepEqual(plan.map(entry=>entry.path),['/root/file','/root/link','/root/child','/root']);
});

test('pipelined deletion limits concurrent requests and finishes children before removing their folder',async () => {
  const plan=Array.from({length:20},(_,index)=>({path:`/root/${index}`,kind:'file'}));
  plan.push({path:'/root',kind:'directory'});
  let active=0,peak=0,deleted=0;
  const service={
    capabilities:{pipelinedDelete:true},
    stat:async path=>({kind:path==='/root' ? 'directory':'file'}),
    call:async method=>{
      if (method==='rmdir') assert.equal(deleted,20);
      peak=Math.max(peak,++active);
      await new Promise(resolve=>setImmediate(resolve));
      active--;
      deleted++;
    },
  };
  await executeRemoteDelete(service,plan,()=>true);
  assert.equal(peak,8);
  assert.equal(deleted,21);
});

test('a failed batch drains in-flight writes and prevents further mutations',async () => {
  const plan=['first','running','checking','next'].map(name=>({path:`/root/${name}`,kind:'file'}));
  plan.push({path:'/root',kind:'directory'});
  let progress=0;
  const written=[];
  const service={
    capabilities:{pipelinedDelete:true},
    stat:async path=>{
      if (path.endsWith('/checking') || path.endsWith('/next')) await new Promise(resolve=>setImmediate(resolve));
      return {kind:path==='/root' ? 'directory':'file'};
    },
    call:async (method,path)=>{
      if (path.endsWith('/first')) throw new Error('removal failed');
      written.push([method,path]);
      await new Promise(resolve=>setImmediate(resolve));
    },
  };
  await assert.rejects(executeRemoteDelete(service,plan,()=>true,()=>progress++),/removal failed/);
  assert.deepEqual(written,[['unlink','/root/running']]);
  assert.equal(progress,1);
});
