/** One explicit modal decision; closing it never authorizes a write. */
export async function chooseTransferConflict({direction,path,safeReplace,allowReplaceAll=false,signal},showWarningMessage) {
  if (signal?.aborted) return {choice:'cancel'};
  const choices={Ersetzen:{choice:'replace',apply:false},'Alle ersetzen':{choice:'replace',apply:true},Überspringen:{choice:'skip',apply:false},'Beide behalten':{choice:'keep',apply:false}};
  const buttons=[];
  if (safeReplace) {
    buttons.push({title:'Ersetzen'});
    if (allowReplaceAll) buttons.push({title:'Alle ersetzen'});
  }
  if (allowReplaceAll) buttons.push({title:'Überspringen'});
  buttons.push({title:'Beide behalten'});
  buttons.push({title:'Abbrechen',isCloseAffordance:true});
  const details=[`Tatsächliches Ziel: ${path}`];
  if (!safeReplace) details.push('Sichere Ersetzung ist hier nicht verfügbar; Alternativname oder Abbruch verwenden.');
  else if (allowReplaceAll) details.push('Ersetzen gilt sofort für diese Datei. Alle ersetzen gilt zusätzlich für weitere Dateikonflikte dieses Sammelauftrags. Die Veröffentlichung erfolgt erst nach Prüfung der Teil-Datei.');
  else details.push('Die Zieldatei wird erst nach Prüfung der Teil-Datei ersetzt.');
  if (allowReplaceAll) details.push('Überspringen und Beide behalten gelten nur für diese Datei.');
  const answer=await showWarningMessage(`${direction === 'local' ? 'Lokale Kopie':direction === 'upload' ? 'Upload':'Download'}: Ziel existiert`,{
    modal:true,
    detail:details.join('\n'),
  },...buttons);
  const selected=answer?.title ?? answer;
  if (signal?.aborted || !buttons.some(button => !button.isCloseAffordance && button.title===selected)) return {choice:'cancel'};
  return choices[selected];
}
