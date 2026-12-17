import test from 'node:test';
import assert from 'node:assert/strict';
import { DirectoryBrowser } from '../../src/application/directory-browser.js';
test('late responses never replace current directory, including failures and disconnect',async () => {
  const pending=new Map();const browser=new DirectoryBrowser({start:'/',parent:() => '/',list:path => new Promise((resolve,reject) => pending.set(path,{resolve,reject}))});
  const old=browser.navigate('/old');const current=browser.navigate('/current');pending.get('/current').resolve({path:'/current',entries:[]});await current;
  pending.get('/old').reject(new Error('Late error'));await old;assert.equal(browser.state.path,'/current');assert.equal(browser.state.status,'ready');
  const stale=browser.navigate('/stale');browser.invalidate();pending.get('/stale').resolve({path:'/stale',entries:[]});await stale;assert.equal(browser.state.status,'disconnected');
});

test('conditional refresh waits for navigation and leaves the new folder active',async () => {
  const calls=[];
  let finish;
  const browser=new DirectoryBrowser({start:'/source',list:path=>{
    calls.push(path);
    return new Promise(resolve=>{finish=()=>resolve({path,entries:[]});});
  }});
  const navigation=browser.navigate('/elsewhere');
  const refresh=browser.refreshIfCurrent('/source',()=>true);
  finish();
  await Promise.all([navigation,refresh]);
  assert.deepEqual(calls,['/elsewhere']);
  assert.equal(browser.state.path,'/elsewhere');
});

test('background refresh leaves the current folder ready to receive transfers',async () => {
  let finish;
  const browser=new DirectoryBrowser({start:'/target',list:path=>new Promise(resolve=>{
    finish=entries=>resolve({path,entries});
  })});
  const first=browser.refresh();
  finish([]);
  await first;

  const background=browser.refreshIfCurrent('/target',()=>true,{background:true});
  assert.equal(browser.state.status,'ready');
  assert.equal(browser.state.path,'/target');
  finish([{name:'new'}]);
  await background;
  assert.deepEqual(browser.state.entries,[{name:'new'}]);

  const navigation=browser.navigate('/elsewhere');
  assert.equal(browser.state.status,'loading');
  finish([]);
  await navigation;
  assert.equal(browser.state.path,'/elsewhere');
});

test('stale history navigation and background refresh preserve the current failure',async()=>{
  const pending=Promise.withResolvers();
  const browser=new DirectoryBrowser({start:'/',list:async path=>{
    if (path==='/') return pending.promise;
    if (path==='/bad') throw new Error('failed');
    return {path,entries:[]};
  }});
  await browser.navigate('/ok');
  const back=browser.back();
  await browser.navigate('/bad');
  pending.resolve({path:'/',entries:[]});
  await back;
  await browser.refreshIfCurrent('/ok',()=>true);
  assert.equal(browser.index,1);
  assert.equal(browser.state.status,'error');
});
