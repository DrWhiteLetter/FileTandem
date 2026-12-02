import { isBackupPath } from '../application/file-policy.js';
import { planRemoteBackup, executeRemoteBackup } from '../application/remote-backup.js';
import { planRemoteDelete, executeRemoteDelete } from '../application/remote-delete.js';

export async function deleteBrowserEntries({vscode,adapter,isLocal,parent,selected,backupRemoteDeletes,permitted,alive,trash,maintain,refresh}) {
  const paths=selected.map(entry=>entry.path);
  const backupCount=paths.filter(isBackupPath).length;
  if (!isLocal && backupCount && backupCount!==paths.length) throw new Error('Delete backup files separately to remove them permanently.');
  const backup=!isLocal && backupRemoteDeletes && !backupCount;
  const checkPermission=()=>{if (!permitted()) throw new Error('Permission is no longer valid.');};
  const progress=(title,run)=>vscode.window.withProgress({
    location:vscode.ProgressLocation.Notification,title:`FileTandem: ${title}`,
  },run);
  const prepare=planner=>progress('Checking selected entries …',async () => {
    checkPermission();
    return planner(adapter,paths,checkPermission);
  });

  let plan=isLocal ? undefined:await prepare(backup ? planRemoteBackup:planRemoteDelete);
  checkPermission();
  const choice=isLocal ? 'Move to Trash':backup ? 'Create .bak backups':'Delete permanently';
  const count=plan?.length ?? paths.length;
  const title=isLocal ? `Local: Move ${count} selected entries to Trash?`:backup ? `Remote: Back up ${count} selected entries instead of deleting them?`:`Remote: Permanently delete ${count} entries?`;
  const detail=isLocal ? 'Includes subfolders. Trash errors do not trigger permanent deletion.':backup
    ? 'Selected files and folders are renamed beside the originals. Existing backups are kept with numbered names. Backups are excluded from transfers and automatic deletion. Backups beside website files may be publicly downloadable; block access on the web server.'
    : 'Includes subfolders; symlink targets are not deleted.';
  const lines=[parent,...selected.slice(0,10).map(entry=>entry.name),detail];
  if (backup) lines.push('Deleting without a backup permanently removes the selected entries, including subfolders. Symlink targets are not deleted.');
  const choices=backup ? [choice,'Delete without backup']:[choice];
  const confirmed=await vscode.window.showWarningMessage(title,{modal:true,detail:lines.join('\n')},...choices);
  if (!choices.includes(confirmed)) return;
  checkPermission();
  const createBackup=backup && confirmed===choice;
  if (backup && !createBackup) plan=await prepare(planRemoteDelete);

  const total=plan?.length ?? paths.length;
  const running=isLocal ? 'Moving to Trash …':createBackup ? 'Creating .bak backups …':'Deleting permanently …';
  const finished=isLocal ? 'Moved to Trash.':createBackup ? 'Backup creation finished.':'Deletion finished.';
  const waiting='Waiting for active file operations …';
  let completed=0,percent=0;
  try {
    await progress(running,async reporter => {
      const advance=()=>{
        completed++;
        const next=Math.floor(completed*100/total);
        if (next>percent) {
          reporter.report({increment:next-percent,message:`${completed} / ${total} entries processed`});
          percent=next;
        }
      };
      if (isLocal) {
        await trash(paths,permitted,advance);
        return;
      }
      const roots=paths.slice().sort().filter((path,index,all)=>!all.slice(0,index).some(parent=>path.startsWith(parent+'/')));
      const execute=createBackup ? executeRemoteBackup:executeRemoteDelete;
      const locked=async index=>{
        checkPermission();
        if (index<roots.length) return maintain(roots[index],()=>locked(index+1));
        reporter.report({message:`0 / ${total} entries processed`});
        await execute(adapter,plan,permitted,advance);
      };
      reporter.report({message:waiting});
      await locked(0);
    });
  } catch (error) {
    if (completed) throw new Error(`Operation stopped after ${completed} of ${total} entries.\n${error.message}`,{cause:error});
    throw error;
  } finally {
    await refresh();
  }
  if (alive()) void vscode.window.showInformationMessage(`FileTandem: ${finished}`);
}
