import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { JSDOM } from 'jsdom';
import { transferView } from '../../src/shared/transfer-view.js';
const result = await build({ entryPoints:['test/webview/harness.jsx'],bundle:true,outdir:'out/webview-test',write:false,format:'iife',jsx:'automatic',platform:'browser' });
test('Rendered Commander: selection, folders, filter, safe names, queue and all demo states', async () => {
  const dom = new JSDOM('<html lang="de"><meta name="filetandem-session" content="demo-session"><div id="root"></div>',{runScripts:'outside-only',url:'https://filetandem.test'});
  const messages=[]; let persisted;
  // jsdom lacks the browser MessageChannel used by React's act scheduler.
  dom.window.MessageChannel = class { constructor() { this.port1 = {onmessage:null}; this.port2 = {postMessage: () => setTimeout(() => this.port1.onmessage?.(),0)}; } };
  dom.window.IS_REACT_ACT_ENVIRONMENT = true;
  dom.window.eval(result.outputFiles.find(f => f.path.endsWith('.js')).text);
  await dom.window.testMount({getState: () => ({version:1,sorts:{remote:{column:'size',direction:'desc'}}}),setState: value => { persisted=value; },postMessage: message => messages.push(message)},'demo-session');
  const act = action => dom.window.testAct(action);
  const render = async scenario => { await act(() => dom.window.dispatchEvent(new dom.window.MessageEvent('message',{data:dom.window.JSON.parse(JSON.stringify({version:1,type:'model',id:'response',sessionId:'demo-session',location:{local:true,remoteWindow:false},scenario}))}))); };
  await render('ready');
  const doc=dom.window.document;
  assert.equal(messages[0].type,'ready'); assert.equal(doc.querySelectorAll('.pane').length,2);
  assert.ok(doc.body.textContent.includes('<img src=x onerror=alert(1)>.txt')); assert.equal(doc.querySelector('img'),null);
  const firstRow = doc.querySelector('.pane tbody tr');
  firstRow.focus();
  await act(() => firstRow.dispatchEvent(new dom.window.KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true})));
  assert.equal(doc.activeElement,doc.querySelectorAll('.pane tbody tr')[1]);
  assert.equal(doc.activeElement.getAttribute('aria-selected'),'true');
  assert.equal(doc.querySelectorAll('table[role="grid"]').length,2);
  const row = [...doc.querySelectorAll('.pane:first-child tbody tr')].find(r => r.textContent.includes('README'));
  await act(() => row.dispatchEvent(new dom.window.MouseEvent('click',{bubbles:true}))); assert.equal(row.getAttribute('aria-selected'),'true');
  await act(() => doc.querySelector('.pane tbody tr').dispatchEvent(new dom.window.MouseEvent('dblclick',{bubbles:true}))); assert.ok(doc.querySelector('.path').textContent.endsWith('/assets'));
  await act(() => doc.querySelector('.queue-toggle').click()); assert.equal(doc.querySelector('.queue table'),null);
  for (const [mode,text] of [['empty','ist leer'],['error','Keine Berechtigung'],['disconnected','Nicht verbunden']]) { await render(mode); assert.ok(doc.body.textContent.includes(text)); }
  assert.equal(persisted.paths.local,'/Desktop/Demo/assets');
  assert.deepEqual(JSON.parse(JSON.stringify(persisted.sorts.remote)),{column:'size',direction:'desc'});
  assert.equal(persisted.queueOpen,false);
  assert.ok(messages.every(message => message.type === 'ready'),'Restoring UI never starts a connection');
  dom.window.close();
});
test('Real browser selection survives refresh; per-pane filters, symlinks and preferences',async () => {
  const dom=new JSDOM('<html lang="de"><div id="root"></div></html>',{runScripts:'outside-only',url:'https://filetandem.test'});
  dom.window.MessageChannel=class {constructor() {this.port1={onmessage:null};this.port2={postMessage:() => setTimeout(() => this.port1.onmessage?.(),0)};}};
  dom.window.IS_REACT_ACT_ENVIRONMENT=true;dom.window.eval(result.outputFiles.find(f => f.path.endsWith('.js')).text);
  let saved;const messages=[];await dom.window.testMountBrowser({getState:() => undefined,setState:v => {saved=v;},postMessage:v => messages.push(v)},'browser-session');
  const act=action => dom.window.testAct(action);const entry=(name,kind='file') => ({id:`/tmp/${name}`,path:`/tmp/${name}`,name,kind,size:10,modified:0,mode:0o644,linkTarget:'target'});
  const model={version:1,type:'browserModel',sessionId:'browser-session',connection:{name:'Test',state:'connected',protocol:'sftp'},showHiddenFiles:false,local:{path:'/tmp',status:'ready',entries:[entry('a.txt'),entry('link','symlink'),entry('.hidden')]},remote:{path:'/',status:'ready',entries:[entry('remote')]}};
  const render=() => act(() => dom.window.dispatchEvent(new dom.window.MessageEvent('message',{data:dom.window.JSON.parse(JSON.stringify(model))})));
  await render();const doc=dom.window.document;assert.ok(doc.body.textContent.includes('Symlink → target'));assert.ok(!doc.body.textContent.includes('.hidden'));
  model.remote.entries[0].previewStatus='Preparing preview …';await render();
  assert.equal(doc.querySelector('.preview-status').textContent.trim(),'Vorschau wird vorbereitet …');
  assert.equal(doc.querySelector('.preview-status').getAttribute('role'),'status');
  const beforePreviewClick=messages.length;
  await act(()=>doc.querySelector('.pane:last-child tbody tr').dispatchEvent(new dom.window.MouseEvent('dblclick',{bubbles:true})));
  assert.equal(messages.length,beforePreviewClick,'opening a pending preview does not send another request');
  delete model.remote.entries[0].previewStatus;await render();assert.equal(doc.querySelector('.preview-status'),null);
  const row=doc.querySelector('.pane tbody tr');await act(() => row.click());assert.equal(row.getAttribute('aria-selected'),'true');
  await render();assert.equal(doc.querySelector('.pane tbody tr').getAttribute('aria-selected'),'true');
  const button=text => [...doc.querySelectorAll('button')].find(b => b.textContent.trim()===text);
  assert.equal(button('Ordner abgleichen …').disabled,false);await act(() => button('Ordner abgleichen …').click());assert.equal(messages.at(-1).type,'synchronize');
  await act(() => button('Hochladen →').click());assert.equal(messages.at(-1).type,'transfer');assert.equal(messages.at(-1).side,'local');assert.deepEqual(JSON.parse(JSON.stringify(messages.at(-1).ids)),['/tmp/a.txt']);
  await act(() => doc.querySelector('.pane:last-child tbody tr').click());await act(() => button('Download nach …').click());assert.equal(messages.at(-1).destination,'choose');assert.equal(messages.at(-1).side,'remote');
  model.queue=[{id:'running',source:'/a',target:'/b',direction:'upload',state:'running',bytes:12,rate:10},{id:'failed',source:'/a',target:'/c',direction:'upload',protocol:'sftp',attempt:{part:'/own-part'},state:'failed',bytes:0,rate:0},{id:'success',source:'/a',target:'/d',direction:'upload',state:'completed',bytes:12,rate:10}];await render();
  assert.equal(button('Erfolgreiche Einträge ausblenden').disabled,false);assert.equal(button('Transferverlauf leeren …').disabled,false);
  await act(() => button('Erfolgreiche Einträge ausblenden').click());assert.equal(messages.at(-1).type,'queueClear');assert.equal(messages.at(-1).mode,'successful');
  await act(() => button('Transferverlauf leeren …').click());assert.equal(messages.at(-1).mode,'all');
  await act(() => doc.querySelector('.queue-pause').click());assert.equal(messages.at(-1).type,'queuePause');assert.equal(messages.at(-1).paused,true);
  await act(() => button('Abbrechen').click());assert.deepEqual(JSON.parse(JSON.stringify(messages.at(-1).ids)),['running']);
  await act(() => doc.querySelector('.queue-retry').click());assert.deepEqual(JSON.parse(JSON.stringify(messages.at(-1).ids)),['failed']);
  await act(() => button('Geprüft fortsetzen').click());assert.equal(messages.at(-1).action,'resume');assert.deepEqual(JSON.parse(JSON.stringify(messages.at(-1).ids)),['failed']);
  await act(() => button('Teil-Datei bereinigen').click());assert.equal(messages.at(-1).action,'cleanup');
  const localRow=doc.querySelector('.pane tbody tr');const targetPane=doc.querySelector('.pane:last-child');
  const store=new Map();const dataTransfer={setData:(key,value) => store.set(key,value),getData:key => store.get(key)||'',dropEffect:'',effectAllowed:''};
  const dragEvent=type => {const event=new dom.window.Event(type,{bubbles:true,cancelable:true});Object.defineProperty(event,'dataTransfer',{value:dataTransfer});return event;};
  await act(() => localRow.dispatchEvent(dragEvent('dragstart')));await act(() => targetPane.dispatchEvent(dragEvent('dragover')));assert.ok(targetPane.classList.contains('drop-target'));assert.ok(doc.body.textContent.includes('Kopieren nach: /'));
  await act(() => targetPane.dispatchEvent(dragEvent('drop')));assert.equal(messages.at(-1).type,'transfer');assert.equal(messages.at(-1).destinationPath,'/');
  const count=messages.length;await act(() => targetPane.dispatchEvent(dragEvent('drop')));assert.equal(messages.length,count,'OS/forged drop has no matching internal drag');
  await act(() => localRow.dispatchEvent(new dom.window.KeyboardEvent('keydown',{key:'F5',bubbles:true})));assert.equal(messages.length,count,'Commander shortcuts default off');
  // VS Code forwards window-level keydown even when default was prevented.
  let forwarded=0;const bridge=event=>{forwarded++;if (event.key==='F5' && !event.shiftKey) dom.window.dispatchEvent(new dom.window.MessageEvent('message',{data:{version:1,type:'commanderCopy',id:'copy-'+forwarded,sessionId:'browser-session'}}));};dom.window.addEventListener('keydown',bridge);
  model.commanderKeys=true;await render();const beforeCopy=messages.length;
  await act(() => localRow.dispatchEvent(new dom.window.KeyboardEvent('keydown',{key:'F5',bubbles:true,cancelable:true})));
  assert.equal(messages.at(-1).type,'transfer');assert.equal(messages.length,beforeCopy+1,'one copy request');assert.equal(forwarded,1,'F5 is routed through the scoped VS Code command');
  await act(() => localRow.dispatchEvent(new dom.window.KeyboardEvent('keydown',{key:'F5',shiftKey:true,bubbles:true})));
  assert.equal(messages.length,beforeCopy+1,'modified F5 remains a host shortcut');assert.equal(forwarded,2);
  doc.querySelector('.pathbar input').focus();
  await act(() => doc.querySelector('.pathbar input').dispatchEvent(new dom.window.KeyboardEvent('keydown',{key:'F5',bubbles:true})));
  assert.equal(messages.length,beforeCopy+1);assert.equal(forwarded,3,'path inputs never transfer files');
  dom.window.removeEventListener('keydown',bridge);
  const hostCopy=id => dom.window.dispatchEvent(new dom.window.MessageEvent('message',{data:{version:1,type:'commanderCopy',id,sessionId:'browser-session'}}));
  const remoteRow=doc.querySelector('.pane:nth-child(2) tr[data-entry-id]');await act(() => remoteRow.click());doc.querySelector('.toolbar button').focus();
  const beforeRemote=messages.length;await act(() => hostCopy('remote-copy'));
  assert.equal(messages.at(-1).side,'remote');assert.equal(messages.at(-1).destinationPath,'/tmp');assert.equal(messages.length,beforeRemote+1,'last selected pane survives toolbar focus');
  await act(() => hostCopy('remote-copy'));assert.equal(messages.length,beforeRemote+1,'duplicate host command never copies twice');
  await act(() => localRow.dispatchEvent(new dom.window.KeyboardEvent('keydown',{key:'F4',bubbles:true})));assert.equal(messages.at(-1).action,'edit');
  const shortcutCount=messages.length;await act(() => doc.querySelector('.pathbar input').dispatchEvent(new dom.window.KeyboardEvent('keydown',{key:'F8',bubbles:true})));assert.equal(messages.length,shortcutCount,'Inputs never trigger destructive shortcuts');
  await act(() => localRow.dispatchEvent(new dom.window.KeyboardEvent('keydown',{key:'F10',shiftKey:true,bubbles:true})));assert.equal(doc.activeElement.getAttribute('role'),'menuitem');await act(() => doc.activeElement.dispatchEvent(new dom.window.KeyboardEvent('keydown',{key:'Escape',bubbles:true})));assert.equal(doc.querySelector('[role=menu]'),null);
  const filter=doc.querySelector('input[aria-label="Lokal: Namensfilter"]');
  await act(() => {Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype,'value').set.call(filter,'link');filter.dispatchEvent(new dom.window.Event('input',{bubbles:true}));});
  assert.equal(doc.querySelectorAll('.pane:first-child tbody tr').length,1);assert.equal(doc.querySelectorAll('.pane:last-child tbody tr').length,1);
  await act(() => doc.querySelector('button[aria-label="Lokal: Pfadfavorit"]').click());assert.ok(saved.panes.local.favorites.includes('/tmp'));assert.equal(saved.panes.remote.filter,'');
  assert.equal(messages.at(-1).type,'pathFavorite');assert.equal(messages.at(-1).path,'/tmp');assert.equal(messages.at(-1).favorite,true);
  model.pathFavorites={local:['/persisted'],remote:['/server-favorite']};await render();
  assert.equal(doc.querySelector('select[aria-label="Lokal: Pfadfavoriten"] option:nth-child(2)').value,'/persisted');
  assert.equal(doc.querySelector('select[aria-label="Remote: Pfadfavoriten"] option:nth-child(2)').value,'/server-favorite');
  await act(() => {Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype,'value').set.call(filter,'');filter.dispatchEvent(new dom.window.Event('input',{bubbles:true}));});
  model.local.entries=Array.from({length:10000},(_,i) => entry('file-'+String(i).padStart(5,'0')));await render();
  assert.equal(doc.querySelector('.pane table').getAttribute('aria-rowcount'),'10001');assert.ok(doc.querySelectorAll('.pane:first-child tr[data-entry-id]').length<80,'DOM stays bounded for 10,000 entries');
  const first=doc.querySelector('.pane tr[data-entry-id]');await act(() => first.dispatchEvent(new dom.window.KeyboardEvent('keydown',{key:'End',bubbles:true})));assert.equal(doc.activeElement.dataset.entryId,'/tmp/file-09999');assert.equal(doc.activeElement.getAttribute('aria-rowindex'),'10001');
  await act(() => doc.activeElement.dispatchEvent(new dom.window.KeyboardEvent('keydown',{key:'F10',shiftKey:true,bubbles:true})));await act(() => doc.activeElement.dispatchEvent(new dom.window.KeyboardEvent('keydown',{key:'Escape',bubbles:true})));assert.equal(doc.activeElement.dataset.entryId,'/tmp/file-09999','Menu returns focus to virtualized source row');
  await act(() => doc.activeElement.dispatchEvent(new dom.window.KeyboardEvent('keydown',{key:'a',ctrlKey:true,bubbles:true})));assert.ok(doc.querySelector('.pane footer').textContent.includes('10000 ausgewählt'));assert.equal(button('Hochladen →').disabled,true,'Large selection cannot exceed transfer root limit');
  assert.equal(messages[0].type,'ready');dom.window.close();
});
test('English Commander and switching back localize labels, menus, errors and accessibility names',async () => {
 const dom=new JSDOM('<html lang="en"><div id="root"></div></html>',{runScripts:'outside-only',url:'https://filetandem.test'});dom.window.MessageChannel=class {constructor(){this.port1={onmessage:null};this.port2={postMessage:()=>setTimeout(()=>this.port1.onmessage?.(),0)};}};dom.window.IS_REACT_ACT_ENVIRONMENT=true;dom.window.eval(result.outputFiles.find(f=>f.path.endsWith('.js')).text);const messages=[];await dom.window.testMountBrowser({postMessage:m=>messages.push(m)},'english-session');
 const act=action=>dom.window.testAct(action);const model={version:1,type:'browserModel',sessionId:'english-session',locale:'en',connection:{state:'disconnected',protocol:'sftp'},local:{path:'/tmp',status:'error',error:'Keine Berechtigung für diesen Ordner.',entries:[]},remote:{path:'/',status:'disconnected',entries:[]},queue:[{id:'failed',source:'/a',target:'/b',state:'failed',direction:'upload',bytes:0,rate:0,error:'Transfer fehlgeschlagen; Quelle/Ziel und Verbindung prüfen.'}],autoUpload:{active:false,error:'Remote-Datei wurde geändert; keine automatische Löschung.'}};
 const render=()=>act(()=>dom.window.dispatchEvent(new dom.window.MessageEvent('message',{data:dom.window.JSON.parse(JSON.stringify(model))})));await render();const doc=dom.window.document;
 for (const text of ['Connect profile','New session','Hidden files','Permission denied for this folder.','1 retryable transfers','Transfer failed; check source/destination and connection.','No server','Remote file was changed; automatic deletion was prevented.']) assert.ok(doc.body.textContent.includes(text),text);
 assert.ok(doc.querySelector('input[aria-label="Local: Name filter"]'));assert.ok(doc.querySelector('table[aria-label="Local: File list"]'));assert.equal(doc.documentElement.lang,'en');assert.ok(!/Versteckte|Namensfilter|Herunterladen|Dateiliste|Nicht verbunden/.test(doc.body.textContent));
 model.locale='de';await render();assert.ok(doc.body.textContent.includes('Profil verbinden'));assert.ok(doc.body.textContent.includes('Fehlgeschlagen'));assert.equal(doc.documentElement.lang,'de');model.connection.name='Password';await render();assert.equal(doc.querySelector('.connection-status strong').textContent,'Password','user profile names are not translated');assert.equal(messages[0].type,'ready');dom.window.close();
});
test('automatic upload mode is visible, stops explicitly and blocks manual transfer paths',async () => {
  const dom=new JSDOM('<html lang="de"><div id="root"></div></html>',{runScripts:'outside-only',url:'https://filetandem.test'});
  dom.window.MessageChannel=class {constructor(){this.port1={onmessage:null};this.port2={postMessage:()=>setTimeout(()=>this.port1.onmessage?.(),0)};}};
  dom.window.IS_REACT_ACT_ENVIRONMENT=true;dom.window.eval(result.outputFiles.find(f=>f.path.endsWith('.js')).text);
  const messages=[];await dom.window.testMountBrowser({postMessage:value=>messages.push(value)},'watch-session');const act=action=>dom.window.testAct(action);
  const entry={id:'/local/file',path:'/local/file',name:'file',kind:'file',size:4,modified:0,mode:0o644};
  const model={version:1,type:'browserModel',sessionId:'watch-session',locale:'de',commanderKeys:true,connection:{state:'connected',protocol:'sftp'},local:{path:'/local',entries:[entry],status:'ready'},remote:{path:'/remote',entries:[],status:'ready'}};
  const render=()=>act(()=>dom.window.dispatchEvent(new dom.window.MessageEvent('message',{data:dom.window.JSON.parse(JSON.stringify(model))})));
  const doc=dom.window.document,button=text=>[...doc.querySelectorAll('button')].find(b=>b.textContent.trim()===text);await render();
  await act(()=>button('Remote-Ordner aktuell halten …').click());assert.equal(messages.at(-1).type,'autoUploadStart');
  model.autoUpload={active:false,starting:true,phase:'remote',checked:42,localRoot:'/local',remoteRoot:'/remote',uploaded:0,deleted:0};
  await render();
  assert.ok(doc.querySelector('.watch-summary .codicon-loading'));
  assert.equal(doc.querySelector('.watch-progress').textContent,'Remote geprüft · 42');
  model.autoUpload={active:true,starting:false,localRoot:'/local',remoteRoot:'/remote',uploaded:2,deleted:3};await render();
  assert.equal(doc.querySelector('.watch-summary .codicon-loading'),null);
  assert.equal(doc.querySelector('.watch-progress'),null);
  assert.ok(doc.body.textContent.includes('Entfernte / gesicherte Einträge: 3'));assert.ok(doc.body.textContent.includes('Automatischer Upload aktiv'));assert.equal(doc.querySelector('.watch-paths > span[title]').title,'/local');assert.equal(doc.querySelectorAll('.watch-paths > span[title]')[1].title,'/remote');assert.equal([...doc.querySelectorAll('button')].filter(b=>b.textContent.trim()==='Überwachung stoppen').length,1);
  assert.equal(button('Ordner abgleichen …').disabled,true);assert.equal(button('Dateien/Ordner hochladen …').disabled,true);
  const row=doc.querySelector('tr[data-entry-id]');await act(()=>row.click());assert.equal(button('Hochladen →').disabled,true);assert.equal(button('← Herunterladen').disabled,true);assert.equal(row.draggable,false);
  assert.equal(doc.querySelector('.pathbar input').disabled,true);
  const count=messages.length;await act(()=>dom.window.dispatchEvent(new dom.window.MessageEvent('message',{data:{version:1,type:'commanderCopy',sessionId:'watch-session',id:'watch-copy'}})));assert.equal(messages.length,count,'F5 cannot bypass the manual-transfer lock');
  await act(()=>button('Überwachung stoppen').click());assert.equal(messages.at(-1).type,'autoUploadStop');
  model.autoUpload={active:false,starting:false,error:'Verbindung unterbrochen'};await render();assert.ok(doc.querySelector('[role=alert]').textContent.includes('Verbindung unterbrochen'));assert.equal(button('Ordner abgleichen …').disabled,false);assert.equal(button('Hochladen →').disabled,false);
  model.locale='en';model.autoUpload={active:true,localRoot:'/local',remoteRoot:'/remote',uploaded:2,deleted:3};await render();assert.ok(doc.body.textContent.includes('Automatic upload active'));assert.ok(button('Stop monitoring'));dom.window.close();
});

async function polishFixture(t,overrides={}) {
  const dom=new JSDOM('<html lang="de"><div id="root"></div></html>',{runScripts:'outside-only',url:'https://filetandem.test'});
  dom.window.MessageChannel=class {constructor(){this.port1={onmessage:null};this.port2={postMessage:()=>setTimeout(()=>this.port1.onmessage?.(),0)};}};
  dom.window.IS_REACT_ACT_ENVIRONMENT=true;dom.window.eval(result.outputFiles.find(f=>f.path.endsWith('.js')).text);
  const messages=[];let saved;await dom.window.testMountBrowser({getState:()=>overrides.saved,setState:v=>{saved=v;},postMessage:v=>messages.push(v)},'polish');
  t.after(()=>dom.window.close());const act=action=>dom.window.testAct(action),doc=dom.window.document;
  const entry=name=>({id:'/local/'+name,path:'/local/'+name,name,kind:'file',size:0,modified:0,mode:0o644});
  const model={version:1,type:'browserModel',sessionId:'polish',locale:'de',connection:{id:'test',state:'connected',protocol:'sftp'},local:{path:'/local',status:'ready',entries:[entry('test.txt'),entry('.hidden')],canBack:false,canForward:false},remote:{path:'/remote',status:'ready',entries:[]},queue:[],...overrides.model};
  const render=()=>act(()=>dom.window.dispatchEvent(new dom.window.MessageEvent('message',{data:dom.window.JSON.parse(JSON.stringify(model))})));
  await render();return {dom,doc,act,model,messages,render,saved:()=>saved};
}

test('filter recovery, hidden-only folders and unavailable directory states remain actionable',async t=>{
  const {doc,dom,act,model,messages,render}=await polishFixture(t);
  const filter=doc.querySelector('input[aria-label="Lokal: Namensfilter"]');
  await act(()=>{Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype,'value').set.call(filter,'missing');filter.dispatchEvent(new dom.window.Event('input',{bubbles:true}));});
  assert.ok(doc.querySelector('.pane .list-message').textContent.includes('Keine passenden Dateien.'));
  await act(()=>doc.querySelector('button[aria-label="Lokal: Filter zurücksetzen"]').click());
  assert.equal(filter.value,'');assert.equal(doc.activeElement,filter);assert.equal(doc.querySelectorAll('.pane:first-child tr[data-entry-id]').length,1);
  model.local.entries=model.local.entries.filter(e=>e.name.startsWith('.'));await render();
  const reveal=[...doc.querySelectorAll('button')].find(b=>b.textContent==='Versteckte Dateien anzeigen');assert.ok(reveal);await act(()=>reveal.click());assert.equal(doc.querySelectorAll('.pane:first-child tr[data-entry-id]').length,1);
  model.remote.status='error';model.remote.error='Keine Berechtigung für diesen Ordner.';await render();
  assert.equal(doc.querySelector('.pane:last-child table').hidden,true);assert.equal(doc.querySelector('.pane:last-child footer').textContent,'Dateiliste nicht verfügbar');
  const retry=[...doc.querySelectorAll('button')].find(b=>b.textContent==='Erneut versuchen');await act(()=>retry.click());assert.equal(messages.at(-1).type,'refresh');assert.equal(messages.at(-1).side,'remote');
  model.remote.status='loading';await render();assert.equal(doc.querySelector('.pane:last-child .file-scroll').getAttribute('aria-busy'),'true');
  assert.equal(doc.querySelector('button[aria-label="Lokal: Zurück"]').disabled,true);
});

test('history is newest first, collapse persists and published files have no partial cleanup action',async t=>{
  const {doc,act,model,render,saved}=await polishFixture(t);
  const job=(id,state,extra={})=>({id,state,source:'/source/'+id,target:'/target/'+id,direction:'upload',bytes:0,rate:0,...extra});
  model.queue=[job('old','completed',{committed:true,attempt:{part:'/old.part'}}),job('failed','failed',{attempt:{part:'/failed.part'}}),job('new','running')];await render();
  assert.equal(doc.querySelector('.transfer-name').textContent,'new');assert.equal([...doc.querySelectorAll('.queue button')].filter(b=>b.textContent==='Teil-Datei bereinigen').length,1);
  assert.ok(doc.querySelector('.queue-toggle').textContent.includes('1 fehlgeschlagen'));
  await act(()=>doc.querySelector('.queue-toggle').click());assert.equal(saved().queueOpen,false);assert.equal(doc.querySelector('#transfer-content'),null);
  await render();assert.equal(doc.querySelector('.queue-toggle').getAttribute('aria-expanded'),'false');
});

test('keyboard context menu skips disabled items during monitoring and restores row focus',async t=>{
  const {doc,dom,act,model,render}=await polishFixture(t);
  model.autoUpload={active:true,localRoot:'/local',remoteRoot:'/remote',uploaded:0,deleted:0};await render();
  const row=doc.querySelector('tr[data-entry-id]');await act(()=>row.focus());
  await act(()=>row.dispatchEvent(new dom.window.KeyboardEvent('keydown',{key:'F10',shiftKey:true,bubbles:true})));
  assert.equal(doc.activeElement.disabled,false);assert.equal(doc.activeElement.textContent,'Öffnen');
  await act(()=>doc.activeElement.dispatchEvent(new dom.window.KeyboardEvent('keydown',{key:'Escape',bubbles:true})));
  assert.equal(doc.activeElement,row);assert.equal(doc.querySelector('[role="menu"]'),null);
});


test('directory refresh keeps rows, selection and scroll stable with a delayed header spinner',async t=>{
  const {doc,dom,act,model,render}=await polishFixture(t);
  model.local.entries=Array.from({length:200},(_,i)=>({id:'/local/'+i,path:'/local/'+i,name:String(i).padStart(3,'0'),kind:'file',size:1,modified:0,mode:0o644}));await render();
  const pane=doc.querySelector('.pane'),scroll=pane.querySelector('.file-scroll');
  await act(()=>{scroll.scrollTop=720;scroll.dispatchEvent(new dom.window.Event('scroll'));});
  const row=pane.querySelector('tr[data-entry-id]');await act(()=>row.click());
  model.local.status='loading';await render();
  assert.equal(pane.querySelector('.pane-loading .codicon-loading'),null,'short requests show no spinner');
  assert.equal(pane.querySelector('.loading-message'),null,'refresh adds no row above the table');
  await act(()=>new Promise(resolve=>setTimeout(resolve,340)));
  assert.ok(pane.querySelector('.pane-title .codicon-loading'));
  assert.equal(pane.querySelector('.loading-message'),null);
  assert.equal(pane.querySelector('tr[data-entry-id]'),row);
  assert.equal(row.getAttribute('aria-selected'),'true');assert.equal(scroll.scrollTop,720);
  model.local.status='ready';model.local.entries=model.local.entries.map(e=>({...e,size:2}));await render();
  assert.equal(pane.querySelector('.pane-loading .codicon-loading'),null);
  assert.equal(pane.querySelector('tr[data-entry-id]'),row);assert.equal(scroll.scrollTop,720);assert.equal(row.getAttribute('aria-selected'),'true');
  model.local.status='loading';await render();model.local.status='ready';await render();
  await act(()=>new Promise(resolve=>setTimeout(resolve,340)));
  assert.equal(pane.querySelector('.pane-loading .codicon-loading'),null,'completed requests cancel delayed indicators');
  model.remote={path:'/first-open',status:'loading',entries:[]};await render();
  await act(()=>new Promise(resolve=>setTimeout(resolve,340)));
  assert.ok(doc.querySelector('.pane:last-child .loading-message'),'first load of an empty pane retains explanatory text');
});

test('excluded entries stay visible but cannot transfer; backups expose restore and settings actions',async t=>{
 const f=await polishFixture(t),{doc,dom,act,model,messages,render}=f;
 model.locale='en';model.local.entries=[{id:'/local/debug.log',path:'/local/debug.log',name:'debug.log',kind:'file',size:10,modified:0,mode:0o644,excluded:true}];
 model.remote.entries=[{id:'/remote/main.js.bak',path:'/remote/main.js.bak',name:'main.js.bak',kind:'file',size:10,modified:0,mode:0o644,excluded:true,backup:true}];await render();
 const local=doc.querySelector('.pane:first-child tr[data-entry-id]');await act(()=>local.click());
 assert.ok(doc.body.textContent.includes('debug.log'));assert.ok(doc.querySelector('.excluded-badge').textContent.includes('Excluded'));assert.ok(local.getAttribute('aria-label').includes('Excluded'));
 assert.equal([...doc.querySelectorAll('.pane:first-child button')].find(button=>button.textContent==='Upload →').disabled,true);
 const count=messages.filter(message=>message.type==='transfer').length;
 await act(()=>dom.window.dispatchEvent(new dom.window.CustomEvent('filetandem-copy',{detail:{side:'local'}})));assert.equal(messages.filter(message=>message.type==='transfer').length,count);
 const drag=new dom.window.Event('dragstart',{bubbles:true,cancelable:true});await act(()=>local.dispatchEvent(drag));assert.equal(drag.defaultPrevented,true);
 await act(()=>doc.querySelector('.pane:nth-child(2) tr[data-entry-id]').click());const restore=[...doc.querySelectorAll('button')].find(button=>button.textContent==='Restore backup');assert.ok(restore);await act(()=>restore.click());assert.equal(messages.at(-1).action,'restoreBackup');assert.deepEqual(JSON.parse(JSON.stringify(messages.at(-1).ids)),['/remote/main.js.bak']);
 await act(()=>doc.querySelector('button[aria-label="Open FileTandem settings"]').click());assert.equal(messages.at(-1).type,'settings');
 model.locale='de';await render();assert.ok(doc.body.textContent.includes('Ausgeschlossen'));assert.ok(doc.body.textContent.includes('Sicherung wiederherstellen'));
});

test('local Commander renders two local panes and copies in both directions without a connection',async()=>{
 const dom=new JSDOM('<html lang="en"><div id="root"></div></html>',{runScripts:'outside-only',url:'https://filetandem.test'});
 dom.window.MessageChannel=class {constructor(){this.port1={onmessage:null};this.port2={postMessage:()=>setTimeout(()=>this.port1.onmessage?.(),0)};}};
 dom.window.IS_REACT_ACT_ENVIRONMENT=true;dom.window.eval(result.outputFiles.find(f=>f.path.endsWith('.js')).text);
 const messages=[];await dom.window.testMountBrowser({postMessage:m=>messages.push(m)},'local-session');const act=fn=>dom.window.testAct(fn);
 const entry=path=>({id:path,path,name:path.split('/').at(-1),kind:'file',size:10,modified:0,mode:420});
 const model={version:1,type:'browserModel',sessionId:'local-session',mode:'local',locale:'en',connection:{state:'disconnected'},commanderKeys:true,local:{path:'/left',status:'ready',entries:[entry('/left/a.txt')]},remote:{path:'/right',status:'ready',entries:[entry('/right/b.txt')]}};
 await act(()=>dom.window.dispatchEvent(new dom.window.MessageEvent('message',{data:dom.window.JSON.parse(JSON.stringify(model))})));
 const doc=dom.window.document,panes=doc.querySelectorAll('.pane');assert.equal(panes[0].getAttribute('aria-label'),'Local · Left');assert.equal(panes[1].getAttribute('aria-label'),'Local · Right');assert.ok(!doc.body.textContent.includes('Connect a profile to view remote files.'));
 for(const [index,text,side] of [[0,'Copy →','local'],[1,'← Copy','remote']]) {
  await act(()=>panes[index].querySelector('tbody tr').click());const button=[...panes[index].querySelectorAll('button')].find(b=>b.textContent.trim()===text);assert.equal(button.disabled,false);await act(()=>button.click());assert.equal(messages.at(-1).type,'transfer');assert.equal(messages.at(-1).side,side);
 }
 panes[1].querySelector('tbody tr').focus();
 await act(()=>dom.window.dispatchEvent(new dom.window.MessageEvent('message',{data:{version:1,type:'commanderCopy',sessionId:'local-session',id:'local-copy-key'}})));
 assert.equal(messages.at(-1).type,'transfer');assert.equal(messages.at(-1).side,'remote');assert.equal(messages.at(-1).destinationPath,'/left');
 const rightInput=panes[1].querySelector('.pathbar input');assert.equal(rightInput.value,'/right');await act(()=>panes[1].querySelector('.pathbar').dispatchEvent(new dom.window.Event('submit',{bubbles:true,cancelable:true})));assert.equal(messages.at(-1).side,'remote');assert.equal(messages.at(-1).path,'/right');
 await act(()=>panes[1].querySelector('tbody tr').dispatchEvent(new dom.window.MouseEvent('dblclick',{bubbles:true})));assert.equal(messages.at(-1).action,'open');assert.equal(messages.at(-1).side,'remote');
 dom.window.close();
});

test('compact transfer updates preserve file panes and retry jobs outside the visible history',async t=>{
 const {dom,doc,act,model,messages}=await polishFixture(t,{saved:{version:1,queueOpen:true}});
 const row=doc.querySelector('.pane tr[data-entry-id]');
 const data={version:1,type:'transferModel',sessionId:'polish',queuePaused:false,queue:[{id:'latest',source:'/local/file',target:'/remote/file',direction:'upload',state:'completed',bytes:4,rate:0}],queueSummary:{total:1500,active:400,failures:1,retryIds:['old-failed'],progress:{total:500,settled:100,completed:99,failed:1,skipped:0,cancelled:0,running:4,bytes:1048576,rate:1024}},autoUpload:{active:false}};
 await act(()=>dom.window.dispatchEvent(new dom.window.MessageEvent('message',{data:dom.window.JSON.parse(JSON.stringify(data))})));
 assert.equal(doc.querySelector('.pane tr[data-entry-id]'),row);assert.ok(doc.querySelector('.queue-toggle').textContent.includes('1500'));assert.ok(doc.querySelector('.queue-summary').textContent.includes('400'));
 const retry=[...doc.querySelectorAll('.queue button')].find(b=>b.classList.contains('queue-retry'));
 assert.ok(retry);await act(()=>retry.click());assert.deepEqual(Array.from(messages.at(-1).ids),['old-failed']);
 await act(()=>dom.window.dispatchEvent(new dom.window.MessageEvent('message',{data:dom.window.JSON.parse(JSON.stringify({...data,sessionId:'foreign',queueSummary:{...data.queueSummary,total:9999}}))})));
 assert.ok(doc.querySelector('.queue-toggle').textContent.includes('1500'));assert.equal(model.local.path,'/local');
 assert.equal(doc.querySelector('.queue-progress progress').max,500);assert.equal(doc.querySelector('.queue-progress progress').value,100);assert.ok(doc.querySelector('.queue-progress').textContent.includes('20%'));
 await act(()=>doc.querySelector('.queue-toggle').click());assert.equal(doc.querySelector('.queue-content'),null);assert.ok(doc.querySelector('.queue-progress'));assert.ok(doc.querySelector('.queue-progress .queue-failures').textContent.includes('1'));
});

test('history controls use full-profile totals and disable after cleared updates',async t=>{
 const {dom,doc,act}=await polishFixture(t,{saved:{version:1,queueOpen:true}});
 const data={version:1,type:'transferModel',sessionId:'polish',queuePaused:false,queue:[],queueSummary:{total:400,active:200,failures:0,successful:200,settled:200,retryIds:[]}};
 const render=()=>act(()=>dom.window.dispatchEvent(new dom.window.MessageEvent('message',{data:dom.window.JSON.parse(JSON.stringify(data))})));
 await render();let buttons=doc.querySelectorAll('.queue-history-panel button');assert.equal(buttons[0].disabled,false);assert.equal(buttons[1].disabled,false);
 data.queueSummary={total:200,active:200,failures:0,successful:0,settled:0,retryIds:[]};await render();buttons=doc.querySelectorAll('.queue-history-panel button');assert.equal(buttons.length,0);
});

test('transfer toolbar follows state and history actions remain keyboard accessible',async t=>{
 const {dom,doc,act,messages}=await polishFixture(t,{saved:{version:1,queueOpen:true}});
 const job={id:'done',source:'/local/a',target:'/remote/a',direction:'upload',state:'completed',bytes:41943040,rate:0};
 const data={version:1,type:'transferModel',sessionId:'polish',queuePaused:false,queue:[job]};
 const render=()=>act(()=>dom.window.dispatchEvent(new dom.window.MessageEvent('message',{data:dom.window.JSON.parse(JSON.stringify({...data,...transferView(data.queue)}))})));
 await render();
 assert.equal(doc.querySelector('.queue-progress'),null);
 assert.equal(doc.querySelector('.queue-pause'),null);
 assert.equal(doc.querySelector('.queue-retry'),null);
 assert.equal(doc.querySelector('.queue-toggle .count-badge').textContent,'0');
 assert.equal(doc.querySelector('.queue-scroll'),null);
 assert.equal(doc.querySelector('.queue-footer'),null);
 assert.match(doc.querySelector('.queue-outcome').textContent,/1 erfolgreich.*40.0 MiB/);
 const menu=doc.querySelector('.queue-history');menu.open=true;
 await act(()=>menu.dispatchEvent(new dom.window.KeyboardEvent('keydown',{key:'Escape',bubbles:true})));
 assert.equal(menu.open,false);assert.equal(doc.activeElement,menu.querySelector('summary'));
 menu.open=true;await act(()=>menu.querySelector('button').click());
 assert.equal(menu.open,false);assert.equal(messages.at(-1).type,'queueClear');assert.equal(messages.at(-1).mode,'successful');
 menu.open=true;await act(()=>doc.body.dispatchEvent(new dom.window.Event('pointerdown',{bubbles:true})));assert.equal(menu.open,false);
 data.queuePaused=true;await render();assert.match(doc.querySelector('.queue-pause').getAttribute('aria-label'),/fortsetzen/);
 await act(()=>doc.querySelector('.queue-pause').click());assert.equal(messages.at(-1).paused,false);
 data.queuePaused=false;data.queue=[{...job,state:'running',rate:1024}];await render();
 assert.ok(doc.querySelector('.queue-progress progress'));assert.ok(doc.querySelector('.queue-pause'));assert.equal(doc.querySelector('.queue-history'),null);
 data.queue=[{...job,state:'failed'}];data.autoUpload={active:true};await render();
 assert.ok(doc.querySelector('.queue-retry').disabled);assert.match(doc.querySelector('.queue-outcome').textContent,/fehlgeschlagen/);
 dom.window.close();
});

test('Pane divider resizes, clamps, resets and persists in demo and file manager',async () => {
  for (const mount of ['testMount','testMountBrowser']) {
    const dom=new JSDOM('<html lang="de"><div id="root"></div></html>',{runScripts:'outside-only',url:'https://filetandem.test'});
    dom.window.MessageChannel=class {constructor() {this.port1={onmessage:null};this.port2={postMessage:() => setTimeout(() => this.port1.onmessage?.(),0)};}};
    dom.window.IS_REACT_ACT_ENVIRONMENT=true;
    dom.window.eval(result.outputFiles.find(f => f.path.endsWith('.js')).text);
    let saved;
    await dom.window[mount]({getState:() => ({version:1,split:55}),setState:value => {saved=value;},postMessage:() => {}},'split-session');
    const act=action => dom.window.testAct(action),doc=dom.window.document;
    const divider=doc.querySelector('[role="separator"]'),container=doc.querySelector('.split-view');
    assert.equal(divider.getAttribute('aria-valuenow'),'55');
    assert.equal(doc.querySelector('.split-control'),null);
    Object.defineProperty(container,'clientWidth',{value:1000});
    Object.defineProperty(container,'clientLeft',{value:1});
    container.getBoundingClientRect=() => ({left:99});
    let captured;
    divider.setPointerCapture=id => {captured=id;};
    const pointer=(type,x,id=1,button=0) => {
      const event=new dom.window.MouseEvent(type,{bubbles:true,cancelable:true,clientX:x,button});
      Object.defineProperty(event,'pointerId',{value:id});
      return act(() => divider.dispatchEvent(event));
    };
    await pointer('pointerdown',650,1,2);await pointer('pointermove',700);
    assert.equal(saved.split,55,'secondary button never resizes');
    await pointer('pointerdown',650);assert.equal(captured,1);assert.equal(doc.activeElement,divider);
    await pointer('pointermove',700,2);assert.equal(saved.split,55,'other pointer ignored');
    await pointer('pointermove',700);assert.equal(saved.split,60);
    assert.equal(container.style.getPropertyValue('--local-width'),'60%');
    await pointer('pointermove',1200);assert.equal(saved.split,70);
    await pointer('pointermove',0);assert.equal(saved.split,30);
    await pointer('pointerup',740);assert.equal(saved.split,64);
    assert.equal(container.classList.contains('is-resizing'),false);
    await pointer('pointermove',700);assert.equal(saved.split,64,'movement after release ignored');
    await pointer('pointerdown',740);await pointer('pointercancel',740);
    await pointer('pointermove',700);assert.equal(saved.split,64);
    assert.equal(container.classList.contains('is-resizing'),false);
    await pointer('pointerdown',740);await pointer('lostpointercapture',740);
    assert.equal(container.classList.contains('is-resizing'),false);
    const key=(key,shiftKey=false) => act(() => divider.dispatchEvent(new dom.window.KeyboardEvent('keydown',{key,shiftKey,bubbles:true,cancelable:true})));
    await key('ArrowLeft');assert.equal(saved.split,63);
    await key('ArrowRight',true);assert.equal(saved.split,70);
    await key('Home');assert.equal(saved.split,30);
    await key('End');assert.equal(saved.split,70);
    await key('Enter');assert.equal(saved.split,50);
    await key('ArrowRight');
    await act(() => divider.dispatchEvent(new dom.window.MouseEvent('dblclick',{bubbles:true})));
    assert.equal(saved.split,50);
    assert.equal(divider.getAttribute('aria-valuenow'),'50');
    assert.equal(divider.getAttribute('aria-orientation'),'vertical');
    dom.window.close();
  }
});

test('Initial-letter navigation stays in the clicked pane and reaches virtualized files and folders',async t=>{
  const {dom,doc,act,model,render,messages}=await polishFixture(t);
  const entry=(name,kind='file')=>({id:'/local/'+name,path:'/local/'+name,name,kind,size:0,modified:0,mode:0o644});
  model.local.entries=[entry('Alpha','directory'),entry('alpha.txt'),entry('Äpfel.txt'),entry('9.txt'),...Array.from({length:300},(_,i)=>entry('middle-'+String(i).padStart(3,'0'))),entry('Zebra.txt')];
  model.remote.entries=[entry('Start'),entry('Ziel','directory'),entry('zwei.txt')];await render();
  const key=async (value,options={})=>{let event;await act(()=>{event=new dom.window.KeyboardEvent('keydown',{key:value,bubbles:true,cancelable:true,...options});doc.activeElement.dispatchEvent(event);});return event;};
  await act(()=>doc.querySelector('.pane:first-child tr[data-entry-id]').click());
  assert.equal(doc.activeElement.dataset.entryId,'/local/Alpha','click focuses the row');
  await key('a');assert.equal(doc.activeElement.dataset.entryId,'/local/alpha.txt');
  await key('A',{shiftKey:true});assert.equal(doc.activeElement.dataset.entryId,'/local/Alpha','same letter wraps through folders and files');
  await key('ä');assert.equal(doc.activeElement.dataset.entryId,'/local/Äpfel.txt');
  await key('9');assert.equal(doc.activeElement.dataset.entryId,'/local/9.txt');
  await key('z');assert.equal(doc.activeElement.dataset.entryId,'/local/Zebra.txt');
  assert.equal(doc.activeElement.getAttribute('aria-selected'),'true');
  assert.ok(doc.querySelector('.pane:first-child .file-scroll').scrollTop>0);
  assert.ok(doc.querySelectorAll('.pane:first-child tr[data-entry-id]').length<80);
  for (const options of [{ctrlKey:true},{metaKey:true},{altKey:true},{isComposing:true}]) {
    const event=await key('a',options);assert.equal(event.defaultPrevented,options.ctrlKey || options.metaKey || false);assert.equal(doc.activeElement.dataset.entryId,'/local/Zebra.txt');
  }
  const missing=await key('q');assert.equal(missing.defaultPrevented,false);assert.equal(doc.activeElement.dataset.entryId,'/local/Zebra.txt');
  await act(()=>doc.querySelector('.pane:last-child tr[data-entry-id="/local/zwei.txt"]').click());
  await key('z');assert.equal(doc.activeElement.dataset.entryId,'/local/Ziel');
  await key('z');assert.equal(doc.activeElement.dataset.entryId,'/local/zwei.txt');
  assert.equal(doc.querySelector('.pane:first-child tr[data-entry-id="/local/Zebra.txt"]').getAttribute('aria-selected'),'true');
  const filter=doc.querySelector('input[aria-label="Remote: Namensfilter"]');
  await act(()=>{Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype,'value').set.call(filter,'Ziel');filter.dispatchEvent(new dom.window.Event('input',{bubbles:true}));filter.focus();});
  await key('a');assert.equal(doc.activeElement,filter,'typing in filter does not navigate');
  await act(()=>doc.querySelector('.pane:last-child tr[data-entry-id]').click());
  await key('s');assert.equal(doc.activeElement.dataset.entryId,'/local/Ziel','filtered-out entries are skipped');
  assert.equal(messages.length,1,'letter navigation sends no file operations');
});

test('Demo initial-letter navigation follows a clicked row in either pane',async t=>{
  const dom=new JSDOM('<html lang="de"><div id="root"></div></html>',{runScripts:'outside-only',url:'https://filetandem.test'});
  t.after(()=>dom.window.close());dom.window.MessageChannel=class {constructor(){this.port1={onmessage:null};this.port2={postMessage:()=>setTimeout(()=>this.port1.onmessage?.(),0)};}};
  dom.window.IS_REACT_ACT_ENVIRONMENT=true;dom.window.eval(result.outputFiles.find(f=>f.path.endsWith('.js')).text);
  await dom.window.testMount({postMessage:()=>{}},'letters');const act=action=>dom.window.testAct(action),doc=dom.window.document;
  await act(()=>dom.window.dispatchEvent(new dom.window.MessageEvent('message',{data:dom.window.JSON.parse(JSON.stringify({version:1,type:'model',id:'response',sessionId:'letters',location:{local:true,remoteWindow:false},scenario:'ready'}))})));
  for (const pane of doc.querySelectorAll('.pane')) {
    await act(()=>pane.querySelector('tbody tr').click());
    await act(()=>doc.activeElement.dispatchEvent(new dom.window.KeyboardEvent('keydown',{key:'I',bubbles:true,cancelable:true})));
    assert.ok(pane.contains(doc.activeElement));assert.match(doc.activeElement.textContent,/index.html/);assert.equal(doc.activeElement.getAttribute('aria-selected'),'true');
  }
});

test('two folder uploads show independent feedback with the transfer queue collapsed',async () => {
  const dom=new JSDOM('<html lang="de"><div id="root"></div></html>',{runScripts:'outside-only',url:'https://filetandem.test'});
  dom.window.MessageChannel=class {constructor(){this.port1={onmessage:null};this.port2={postMessage:()=>setTimeout(()=>this.port1.onmessage?.(),0)};}};
  dom.window.IS_REACT_ACT_ENVIRONMENT=true;
  dom.window.eval(result.outputFiles.find(file=>file.path.endsWith('.js')).text);
  const messages=[],sessionId='browser-session';
  await dom.window.testMountBrowser({getState:()=>({version:1,queueOpen:false}),postMessage:message=>messages.push(message)},sessionId);
  const dispatch=payload=>dom.window.testAct(()=>dom.window.dispatchEvent(new dom.window.MessageEvent('message',{
    data:dom.window.JSON.parse(JSON.stringify({version:1,sessionId,...payload})),
  })));
  const folder=name=>({id:'/tmp/'+name,path:'/tmp/'+name,name,kind:'directory',size:0,modified:0,mode:0o755});
  const doc=dom.window.document;
  const model={type:'browserModel',locale:'de',connection:{state:'connected',protocol:'sftp'},
    local:{path:'/tmp',status:'ready',entries:[folder('Ordner A'),folder('Ordner B')]},
    remote:{path:'/target',status:'loading',entries:[]}};
  await dispatch(model);
  const upload=doc.querySelector('.pane:first-child .pane-transfer-button');
  const rows=doc.querySelectorAll('.pane:first-child tr[data-entry-id]');
  await dom.window.testAct(()=>{rows[0].click();});
  assert.equal(upload.disabled,true);
  model.remote.status='ready';
  await dispatch(model);
  assert.equal(upload.disabled,false);
  await dom.window.testAct(()=>{upload.click();});
  const first={id:messages.at(-1).id,name:'Ordner A',selected:1,status:'preparing',count:0};
  await dispatch({type:'transferSubmissions',submissions:[first]});
  await dom.window.testAct(()=>{rows[1].click();});
  assert.equal(upload.disabled,false);
  await dom.window.testAct(()=>{upload.click();});
  assert.equal(messages.at(-1).type,'transfer');
  assert.equal(messages.at(-1).ids[0],'/tmp/Ordner B');
  assert.equal(messages.at(-1).destinationPath,'/target');
  const second={id:messages.at(-1).id,name:'Ordner B',selected:1,status:'preparing',count:0};
  const text=()=>[...doc.querySelectorAll('.transfer-submission')].map(row=>row.textContent);
  await dispatch({type:'transferSubmissions',submissions:[first,second]});
  assert.match(text()[0],/Ordner A.*wird vorbereitet/);
  assert.match(text()[1],/Ordner B.*wird vorbereitet/);
  await dispatch({type:'transferSubmissions',submissions:[first,{...second,status:'added',count:1250}]});
  assert.match(text()[0],/Ordner A.*wird vorbereitet/);
  assert.match(text()[1],/Ordner B.*Zur Warteschlange hinzugefügt · 1\.250 Einträge/);
  await dispatch({type:'transferSubmissions',submissions:[first]});
  assert.equal(text().length,1);
  assert.match(text()[0],/Ordner A.*wird vorbereitet/);
  assert.equal(doc.querySelector('.queue-toggle').getAttribute('aria-expanded'),'false');
  dom.window.close();
});
