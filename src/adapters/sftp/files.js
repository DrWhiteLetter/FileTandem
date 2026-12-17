import { onSessionClose } from '../ssh/session-close.js';
import { posix } from 'node:path';
export function remotePath(value) {
  if (typeof value !== 'string' || !value.startsWith('/') || value.includes('\0') || value.length > 4096) throw new Error('Remote-Pfad muss ein absoluter POSIX-Pfad sein.');
  return posix.normalize(value).replace(/\/$/,'') || '/';
}
const entry=(path,attrs,target='') => ({id:path,path,name:posix.basename(path),kind:attrs.isSymbolicLink() ? 'symlink':attrs.isDirectory() ? 'directory':attrs.isFile() ? 'file':'other',size:attrs.size,...(Number.isSafeInteger(attrs.uid) && attrs.uid>=0 ? {uid:attrs.uid}:{}),...(Number.isSafeInteger(attrs.gid) && attrs.gid>=0 ? {gid:attrs.gid}:{}),modified:attrs.mtime*1000,mode:attrs.mode & 0o777,linkTarget:target});
export class RemoteFiles {
  #pending=new Set(); #closed=false; #ended=false;
  constructor(channel,session) {
    this.channel=channel;this.session=session;this.capabilities={browse:true,mkdir:true,rename:true,delete:true,chmod:true,symlinks:true,pipelinedDelete:true};
    const close=() => {this.unsubscribe();this.#closed=true;for (const reject of this.#pending) reject(Object.assign(new Error('SFTP-Verbindung geschlossen.'),{code:'NOT_CONNECTED'}));this.#pending.clear();};
    channel.on('error',close);channel.once('close',close);this.unsubscribe=onSessionClose(session,close);
  }
  static async open(session,{signal}={}) {
    const channel=await new Promise((resolve,reject) => {
      signal?.throwIfAborted();
      let unsubscribe,settled=false;const abort=() => finish(signal.reason);
      const finish=(error,value) => {if (settled) {value?.end();return;}settled=true;unsubscribe?.();clearTimeout(timer);signal?.removeEventListener('abort',abort);error ? reject(error):resolve(value);};
      const timer=setTimeout(() => {finish(Object.assign(new Error('SFTP-Zeitlimit überschritten.'),{code:'NOT_CONNECTED'}));},15000);
      signal?.addEventListener('abort',abort,{once:true});
      unsubscribe=onSessionClose(session,() => {if (!settled) finish(Object.assign(new Error('Nicht verbunden.'),{code:'NOT_CONNECTED'}));});
      try {session.sftp(finish);} catch(error) {finish(error);}
    });
    return new RemoteFiles(channel,session);
  }
  get closed() {return this.#closed;}
  call(method,...args) {
    if (this.#closed) return Promise.reject(Object.assign(new Error('Nicht verbunden.'),{code:'NOT_CONNECTED'}));
    return new Promise((resolve,reject) => {
      let done=false;const finish=(error,value) => {if (done) return;done=true;clearTimeout(timer);this.#pending.delete(fail);error ? reject(error) : resolve(value);};
      const fail=error => finish(error);const timer=setTimeout(() => {finish(Object.assign(new Error('SFTP-Zeitlimit.'),{code:'NOT_CONNECTED'}));this.close();},15000);
      this.#pending.add(fail);
      try {this.channel[method](...args,finish);} catch(error) {finish(error);}
    });
  }
  async stat(value) {const path=remotePath(value);const attrs=await this.call('lstat',path);return entry(path,attrs,attrs.isSymbolicLink() ? await this.call('readlink',path) : '');}
  async list(value,{follow=true}={}) {
    const path=remotePath(value);const attrs=await this.call(follow ? 'stat':'lstat',path);if (!attrs.isDirectory()) throw Object.assign(new Error('Kein Ordner.'),{code:'ENOTDIR'});
    const handle=await this.call('opendir',path);
    const values=[];
    try {
      while (true) {
        let page;
        try {page=await this.call('readdir',handle,{full:true});}
        catch (error) {if (error.code===1) break;throw error;}
        if (!page.length) throw new Error('Invalid SFTP directory response.');
        for (const item of page) {
          if (item.filename==='.' || item.filename==='..') continue;
          if (values.length>=10000) throw new Error('Ordner enthält mehr als 10.000 Einträge.');
          values.push(item);
        }
      }
    } finally {await this.call('close',handle).catch(()=>{});}
    const entries=[],names=new Set();let next=0;
    await Promise.all(Array.from({length:Math.min(8,values.length)},async () => {while (next < values.length) {
      const value=values[next++];
      if (typeof value.filename !== 'string' || !value.filename || /[\\/\0]/.test(value.filename) || names.has(value.filename)) throw new Error('Ungültiger SFTP-Dateiname.');
      names.add(value.filename);
      const full=posix.join(path,value.filename);const target=value.attrs.isSymbolicLink() ? await this.call('readlink',full).catch(() => '?') : '';
      entries.push(entry(full,value.attrs,target));
    }}));return {path,entries};
  }
  listNoFollow(path) {return this.list(path,{follow:false});}
  async chmod(path,mode) {if ((await this.stat(path)).kind === 'symlink') throw new Error('Symlink-Rechte werden nicht geändert.');return this.call('chmod',remotePath(path),mode);}
  mkdir(path) {return this.call('mkdir',remotePath(path),{mode:0o755});}
  rename(source,target) {return this.call('rename',remotePath(source),remotePath(target));}
  close() {if(this.#ended) return;this.#ended=true;this.unsubscribe();this.#closed=true;for (const reject of this.#pending) reject(Object.assign(new Error('SFTP-Kanal geschlossen.'),{code:'NOT_CONNECTED'}));this.#pending.clear();this.channel.end();}
}
