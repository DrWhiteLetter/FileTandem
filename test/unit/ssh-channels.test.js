import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { writeChannel } from '../../src/adapters/scp/protocol.js';
import { RemoteFiles,remotePath } from '../../src/adapters/sftp/files.js';

test('SCP channel closed before write callback rejects immediately and detaches listeners',async()=>{
  const channel=new EventEmitter();
  channel.write=()=>false;
  const pending=writeChannel(channel,'data');
  channel.emit('close');
  await assert.rejects(pending,{code:'SCP_CONNECTION_CLOSED'});
  assert.deepEqual(channel.eventNames(),[]);
});

test('SFTP checks links without trailing slashes and closes handles on invalid listings',async()=>{
  assert.equal(remotePath('///'),'/');
  const channel=new EventEmitter();
  let closed=0,page=0;
  const attrs={isDirectory:()=>true,isSymbolicLink:()=>false};
  channel.lstat=(path,cb)=>{assert.equal(path,'/link');cb(null,attrs);};
  channel.opendir=(path,cb)=>cb(null,'handle');
  channel.readdir=(handle,options,cb)=>++page>2 ? cb({code:1}) : cb(null,[{filename:'same',attrs}]);
  channel.close=(handle,cb)=>{closed++;cb();};
  channel.end=()=>{};
  const files=new RemoteFiles(channel,{closed:new Promise(()=>{})});
  await assert.rejects(files.listNoFollow('/link///'),/Dateiname/);
  assert.equal(closed,1);
  files.close();
});
