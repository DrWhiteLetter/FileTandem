import test from 'node:test';
import assert from 'node:assert/strict';
import { trackTransferSubmissions } from '../../src/vscode/transfer-submissions.js';

test('overlapping transfer submissions keep their own names, counts and outcomes',async t => {
  t.mock.timers.enable({apis:['setTimeout']});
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

  t.mock.timers.tick(4_999);
  assert.deepEqual(tracker.snapshot().map(entry=>entry.status),['preparing','added']);
  t.mock.timers.tick(1);
  assert.deepEqual(snapshots.at(-1).map(entry=>entry.status),['preparing']);

  first.resolve({ids:['file','error']});
  await firstRequest;
  assert.deepEqual(snapshots.at(-1).map(entry=>[entry.status,entry.count]),[['partial',1]]);

  await assert.rejects(tracker.run('missing','profile',['Missing'],async()=>{throw new Error('folder missing');}),/folder missing/);
  assert.equal(snapshots.at(-1).at(-1).status,'failed');
  visible='other-profile';
  assert.deepEqual(tracker.snapshot(),[]);
  t.mock.timers.tick(5_000);
  visible='profile';
  assert.deepEqual(tracker.snapshot(),[]);
});

test('closing the panel cancels result expiry without interrupting preparation',async t => {
  t.mock.timers.enable({apis:['setTimeout']});
  const snapshots=[];
  const tracker=trackTransferSubmissions(snapshot=>snapshots.push(snapshot),()=>true,()=>({kind:'file'}));
  await tracker.run('first','profile',['Folder A'],async()=>({ids:['file']}));
  const pending=Promise.withResolvers();
  const request=tracker.run('second','profile',['Folder B'],()=>pending.promise);

  const published=snapshots.length;
  tracker.dispose();
  pending.resolve({ids:['file']});
  await request;
  t.mock.timers.tick(5_000);
  assert.equal(snapshots.length,published);
  assert.deepEqual(tracker.snapshot(),[]);
});

test('confirmations clear per submission, including jobs finished before submission returns',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const jobs=new Map([['a',{state:'running'}],['b',{state:'queued'}],['c',{state:'completed'}]]);
  const snapshots=[];
  const tracker=trackTransferSubmissions(value=>snapshots.push(value),()=>true,id=>jobs.get(id));
  await tracker.run('first','profile',['Folder'],async()=>({ids:['a','c']}));
  await tracker.run('second','profile',['Other'],async()=>({ids:['b']}));
  await tracker.run('fast','profile',['Fast'],async()=>({ids:['c']}));
  assert.deepEqual(snapshots.at(-1).map(entry=>entry.id),['first','second']);
  jobs.get('a').state='completed';
  tracker.refresh();
  assert.deepEqual(snapshots.at(-1).map(entry=>entry.id),['second']);
  jobs.get('b').state='skipped';
  tracker.refresh();
  assert.deepEqual(snapshots.at(-1),[]);
  const count=snapshots.length;
  t.mock.timers.tick(5000);
  assert.equal(snapshots.length,count);
});
