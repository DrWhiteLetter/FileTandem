export const DEFAULT_EXCLUDED_NAMES=['.git','.vscode','.env','.env.*','node_modules'];
export const isBackupPath=path => /\.bak(?:\.\d+)?$/i.test(String(path).replaceAll('\\','/').split('/').filter(Boolean).at(-1) ?? '');
// Remember only the most recent star. No recursive backtracking or regex expansion.
function matches(pattern,name) {
  let index=0,token=0,star=-1,retry=0;
  while (index<name.length) {
    if (pattern[token]==='*') {
      star=token++;
      retry=index;
    } else if (pattern[token]==='?' || pattern[token]===name[index]) {
      token++;
      index++;
    } else if (star>=0) {
      token=star+1;
      index=++retry;
    } else return false;
  }
  while (pattern[token]==='*') token++;
  return token===pattern.length;
}
/** Name-based rules apply to descendants too; display filters never grant transfer permission. */
export function filePolicy({excludedExtensions=[],excludedNames=DEFAULT_EXCLUDED_NAMES,excludeHidden=false,backupRemoteDeletes=true}={}) {
  if (typeof excludeHidden!=='boolean' || typeof backupRemoteDeletes!=='boolean' || !Array.isArray(excludedExtensions) || !Array.isArray(excludedNames) || excludedExtensions.length>100 || excludedNames.length>100
    || [...excludedExtensions,...excludedNames].some(value => typeof value!=='string' || !value.trim() || value.length>256 || /[\\/\0\r\n]/.test(value))
    || excludedExtensions.some(value => !/^\*?\.?[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(value.trim()))) throw new Error('Invalid FileTandem exclusion settings.');
  const extensions=excludedExtensions.map(value => '.'+value.trim().replace(/^\*?\.?/,'').toLowerCase());
  const names=excludedNames.map(value => value.trim().toLowerCase());
  const excludes=(path,kind='file') => {
    const parts=String(path).replaceAll('\\','/').split('/').filter(Boolean);
    for (const name of parts) {
      const lower=name.toLowerCase();
      if (isBackupPath(name) || /^\.(?:filetandem|xscp)-[a-z0-9-]+\.part$/.test(lower)
        || (excludeHidden && name.startsWith('.')) || names.some(pattern=>matches(pattern,lower))) return true;
    }
    return kind!=='directory' && extensions.some(extension => (parts.at(-1) ?? '').toLowerCase().endsWith(extension));
  };
  return Object.freeze({excludes,backupRemoteDeletes:backupRemoteDeletes===true,signature:JSON.stringify([extensions,excludedNames,excludeHidden===true,backupRemoteDeletes===true])});
}
