import test from 'node:test';
import assert from 'node:assert/strict';
import { Profiles } from '../../src/application/profiles.js';
import { validateProfile } from '../../src/domain/profile.js';
const profile={version:1,id:'p1',name:'Test',host:'localhost',username:'fixture'};
test('profile persistence, edits, deletion, safe export and invalid input',async () => {
  let state; const storage={get:(_,fallback) => state ?? fallback,update:async (_,value) => {state=value;}};
  const first=new Profiles(storage); await first.save(profile);
  const restarted=new Profiles(storage); assert.equal(restarted.get('p1').protocol,'sftp');
  await restarted.save({...restarted.get('p1'),name:'Bearbeitet'}); assert.equal(first.get('p1').name,'Bearbeitet');
  assert.throws(() => validateProfile({...profile,password:'secret'}),/Geheimnisse/);
  assert.throws(() => validateProfile({...profile,port:70000}),/Port/);
  assert.throws(() => validateProfile({...profile,version:2}),/Version/);
  assert.throws(() => validateProfile({...profile,localPath:'relative/path'}),/absolut/);
  assert.throws(() => validateProfile({...profile,host:'server?invalid'}),/Host/);
  assert.equal(validateProfile({...profile,remotePath:'/Pfad mit Leerzeichen '}).remotePath,'/Pfad mit Leerzeichen ');
  assert.ok(!restarted.export().includes('secret')); await restarted.delete('p1'); assert.deepEqual(first.list(),[]);
});

test('network paths are rejected and editing a destination clears both saved secrets',async()=>{
  for (const path of ['//host/share','\\\\host\\share','\\\\?\\C:\\file','\\\\.\\pipe\\file']) {
    assert.throws(()=>validateProfile({...profile,keyPath:path}));
    assert.throws(()=>validateProfile({...profile,localPath:path}));
  }
  const removed=[];
  let state;
  const profiles=new Profiles({get:(_,fallback)=>state ?? fallback,update:async(_,next)=>{state=next;}},{delete:async key=>removed.push(key)});
  await profiles.save(profile);
  await profiles.save({...profile,name:'Renamed'});
  assert.equal(removed.length,0);
  await profiles.save({...profile,username:'new-user'});
  assert.deepEqual(removed,['filetandem.profile.p1.password','filetandem.profile.p1.passphrase']);
});
