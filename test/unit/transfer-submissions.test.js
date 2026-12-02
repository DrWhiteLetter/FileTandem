import test from 'node:test';
import assert from 'node:assert/strict';
import { trackTransferSubmissions } from '../../src/vscode/transfer-submissions.js';

test('overlapping transfer submissions keep their own names, counts and outcomes',async () => {
  const jobs=new Map([['file',{kind:'file'}],['directory',{kind:'directory'}],['error',{kind:'error'}]]);
  let visible='profile';
  const snapshots=[];
  const tracker=trackTransferSubmissions(snapshot=>snapshots.push(snapshot),owner=>owner===visible,id=>jobs.get(id));
  const first=Promise.withResolvers(),second=Promise.withResolvers();
  const firstRequest=tracker.run('first','profile',['Folder A'],()=>first.promise);
  const secondRequest=tracker.run('second','profile',['Folder B'],()=>second.promise);
  assert.deepEqual(snapshots.at(-1),[
    {id:'first',name:'Folder A',selected:1,status:'preparing',count:0},
    {id:'second',name:'Folder B',selected:1,status:'preparing',count:0},
  ]);

  second.resolve({ids:['directory','file']});
  await secondRequest;
  assert.deepEqual(snapshots.at(-1).map(entry=>entry.status),['preparing','added']);
  first.resolve({ids:['file','error']});
  await firstRequest;
  assert.deepEqual(snapshots.at(-1).map(entry=>[entry.status,entry.count]),[['partial',1],['added',2]]);

  await assert.rejects(tracker.run('missing','profile',['Missing'],async()=>{throw new Error('folder missing');}),/folder missing/);
  assert.equal(snapshots.at(-1).at(-1).status,'failed');
  visible='other-profile';
  assert.deepEqual(tracker.snapshot(),[]);
});
