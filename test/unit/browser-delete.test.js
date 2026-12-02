import test from 'node:test';
import assert from 'node:assert/strict';
import { deleteBrowserEntries } from '../../src/vscode/browser-delete.js';
import { DirectoryBrowser } from '../../src/application/directory-browser.js';

function fixture(overrides={}) {
  const calls=[];
  const selected=[{path:'/source/folder',name:'folder'}];
  const folder=selected[0].path;
  const adapter={
    stat:async path=>({kind:path===folder ? 'directory':'file'}),
    listNoFollow:async ()=>({entries:[{path:`${folder}/one`},{path:`${folder}/two`}]}),
    call:async (method,path)=>{calls.push([method,path]);},
  };
  const window={
    withProgress:async ({title},task)=>{
      calls.push(title);
      return task({report:update=>calls.push(update)});
    },
    showWarningMessage:async (title,options,choice)=>{
      calls.push([title,options.detail]);
      return choice;
    },
    showInformationMessage:async message=>{calls.push(message);},
  };
  return {calls,adapter,window,run:()=>deleteBrowserEntries({
    vscode:{window,ProgressLocation:{Notification:15}},adapter,parent:'/source',selected,isLocal:false,
    permitted:()=>true,alive:()=>true,maintain:async (root,run)=>run(),refresh:async()=>{},
    ...overrides,
  })};
}

test('delete shows progress before confirmation and keeps the selected paths across folder changes',async () => {
  const listed=[];
  const browser=new DirectoryBrowser({start:'/source',list:async path=>{listed.push(path);return {path,entries:[]};}});
  const {calls,adapter,run}=fixture({refresh:()=>browser.refreshIfCurrent('/source',()=>true)});
  const list=adapter.listNoFollow;
  adapter.listNoFollow=async path=>{
    assert.deepEqual(calls,['FileTandem: Checking selected entries …']);
    await browser.navigate('/');
    return list(path);
  };
  const remove=adapter.call;
  adapter.call=async (method,path)=>{
    if (path.endsWith('/one')) await browser.navigate('/other');
    return remove(method,path);
  };

  await run();
  assert.match(calls[1][0],/delete 3 entries/);
  assert.match(calls[1][1],/^\/source\nfolder\n/);
  assert.deepEqual(calls.filter(value=>Array.isArray(value) && ['unlink','rmdir'].includes(value[0])),[
    ['unlink','/source/folder/one'],['unlink','/source/folder/two'],['rmdir','/source/folder'],
  ]);
  assert.equal(calls.filter(value=>value?.increment).reduce((sum,value)=>sum+value.increment,0),100);
  assert.deepEqual(calls.at(-2),{increment:34,message:'3 / 3 entries processed'});
  assert.equal(calls.at(-1),'FileTandem: Deletion finished.');
  assert.deepEqual(listed,['/','/other']);
  assert.equal(browser.state.path,'/other');
});

test('rejects stale consent before the next write and reports the completed entries',async () => {
  let permitted=true;
  const {calls,adapter,run}=fixture({permitted:()=>permitted});
  const remove=adapter.call;
  adapter.call=async (method,path)=>{
    await remove(method,path);
    permitted=false;
  };

  await assert.rejects(run(),/Operation stopped after 1 of 3 entries\.\nLöschfreigabe/);
  assert.deepEqual(calls.filter(value=>Array.isArray(value) && ['unlink','rmdir'].includes(value[0])),[
    ['unlink','/source/folder/one'],
  ]);
  assert.ok(!calls.includes('FileTandem: Deletion finished.'));
});

test('dismissing the confirmation ends after preparation',async () => {
  const {calls,window,run}=fixture();
  window.showWarningMessage=async title=>{calls.push(title);};
  await run();
  assert.deepEqual(calls,['FileTandem: Checking selected entries …','Remote: Permanently delete 3 entries?']);
});

test('local trash reports activity while the filesystem operation is pending',async () => {
  const {calls,run}=fixture({isLocal:true,trash:async (paths,permitted,onEntry)=>{
    assert.deepEqual(paths,['/source/folder']);
    assert.ok(permitted());
    assert.equal(calls.at(-1),'FileTandem: Moving to Trash …');
    onEntry();
  }});
  await run();
  assert.deepEqual(calls.at(-2),{increment:100,message:'1 / 1 entries processed'});
  assert.equal(calls.at(-1),'FileTandem: Moved to Trash.');
});
