import { lstat,link,unlink,rename,open } from 'node:fs/promises';
import { constants,createReadStream } from 'node:fs';import { dirname,join,basename,extname } from 'node:path';import { createHash } from 'node:crypto';
import { localPath } from './files.js';
export const localTarget={
  atomicReplace:true,remove:path => unlink(localPath(path)),
  alternative:(path,index) => {const extension=extname(path),name=basename(path,extension);return join(dirname(path),`${name} (${index})${extension}`);},
  partial:(path,id) => join(dirname(localPath(path)),`.filetandem-${id}.part`),
  async stat(path) {const s=await lstat(localPath(path));return {kind:s.isSymbolicLink() ? 'symlink':s.isFile() ? 'file':s.isDirectory() ? 'directory':'other',size:s.size,modified:s.mtimeMs,mode:s.mode,ino:s.ino,dev:s.dev};},
  async hash(path,signal,limit=Infinity) {const hash=createHash('sha256');if (!limit) return hash.digest('hex');for await (const chunk of createReadStream(localPath(path),{flags:constants.O_RDONLY | constants.O_NOFOLLOW,highWaterMark:65536,signal,...(Number.isFinite(limit) ? {end:limit-1}:{})})) hash.update(chunk);return hash.digest('hex');},
  async prepare(part,metadata) {
    const handle=await open(localPath(part),constants.O_RDWR | constants.O_NOFOLLOW);
    try {
      if (metadata) {
        await handle.utimes(metadata.modified/1000,metadata.modified/1000);
        if (process.platform!=='win32') {
          const mask=metadata.remote ? 0o666 & ~process.umask() : 0o777;
          await handle.chmod(metadata.mode & mask);
        }
      }
      await handle.sync();
    } finally {await handle.close();}
  },
  async publish(part,path,replace) {
    part=localPath(part);path=localPath(path);
    if (replace) await rename(part,path);else {await link(part,path);await unlink(part).catch(() => {});}
  },
};
