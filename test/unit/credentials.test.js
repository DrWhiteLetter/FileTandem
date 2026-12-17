import test from 'node:test';
import assert from 'node:assert/strict';
import { credentialsFor } from '../../src/application/credentials.js';
const p={id:'p',name:'Test',host:'localhost',port:22,username:'u',auth:'password'};
test('credentials: cancellation has no side effects; save only after success; key disposal',async () => {
  const saved=new Map(); const secrets={get:async k => saved.get(k),store:async (k,v) => saved.set(k,v)};
  await assert.rejects(credentialsFor(p,{secrets,prompt:async () => undefined}),/abgebrochen/); assert.equal(saved.size,0);
  const c=await credentialsFor(p,{secrets,prompt:async () => ({value:'test-password',remember:true})});
  assert.equal(saved.size,0); await c.commit(); assert.equal(saved.size,1); c.dispose(); assert.equal(c.config.password,undefined);
  const key=Buffer.from('encrypted-key');
  const k=await credentialsFor({...p,auth:'key',keyPath:'/test'},{secrets,readKey:async () => key,encrypted:() => true,prompt:async () => ({value:'phrase'})});
  assert.equal(k.config.passphrase,'phrase'); k.dispose(); assert.ok(key.every(b => b === 0));
});
test('interactive replies are callback-only and agent paths must be explicit',async () => {
 let calls=0;const c=await credentialsFor({...p,auth:'interactive'},{secrets:{get:async () => {throw new Error('must not read secrets');}},keyboardPrompt:async (_,request) => {calls++;return request.prompts.map(() => 'reply');}});assert.equal(c.config.password,undefined);assert.deepEqual(await c.config.keyboardInteractive({prompts:[{}]}),['reply']);assert.equal(calls,1);c.dispose();assert.equal(c.config.keyboardInteractive,undefined);await assert.rejects(credentialsFor({...p,auth:'agent',agentPath:'relative'},{secrets:{}}),{code:process.platform==='win32' ? 'UNSUPPORTED_AGENT':'INVALID_AGENT'});
});

test('saved credentials require an exact target and legacy secrets are never replayed',async()=>{
  let stored='legacy';
  const secrets={get:async()=>stored,store:async (_,value)=>{stored=value;}};
  let prompts=0;
  const prompt=async()=>({value:'answer-'+ ++prompts,remember:true});
  const first=await credentialsFor(p,{secrets,prompt});
  assert.equal(first.config.password,'answer-1');
  await first.commit();
  assert.equal((await credentialsFor({...p,name:'Renamed'},{secrets,prompt})).config.password,'answer-1');
  for (const change of [{host:'other'},{port:2222},{username:'other'}]) {
    const next=await credentialsFor({...p,...change},{secrets,prompt});
    assert.notEqual(next.config.password,'answer-1');
  }
  assert.equal(prompts,4);
});
