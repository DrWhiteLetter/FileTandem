export async function trashPaths(paths,allowed,deleteFile,onEntry=()=>{}) {
  for (const path of paths) {
    if (!allowed()) throw new Error('Löschfreigabe wurde zurückgenommen.');
    await deleteFile(path,{recursive:true,useTrash:true});
    onEntry();
  }
}
