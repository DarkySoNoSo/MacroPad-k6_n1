import fs from 'node:fs';
const path='js/app.js';
const original=fs.readFileSync(path,'utf8');
const begin=original.indexOf('async function importConfig(file) {');
const end=original.indexOf('// ------------------------------------------------------------------- arranque',begin);
if(begin<0||end<0||end<=begin)throw Error('Import function boundary not found');
const replacement=`async function importConfig(file) {
  await guard(async () => {
    const data=validateImport(JSON.parse(await file.text()), {
      key:state.transport.key,
      keyCount:state.layout.layouts.key_index_max,
      profileCount:state.config.profileCount,
      layerCount:state.config.layerCount
    });
    if(!confirm('Konfiguration vollständig importieren? Vor der ersten Änderung wird der ursprüngliche Gerätezustand gesichert. Bei einem Fehler wird eine Rücksicherung versucht.'))return;
    const current=await state.kb.getConfig();
    await importValidatedConfig(state.kb,data,{
      storage:localStorage,hardwareConfig:current,
      keyCount:state.layout.layouts.key_index_max,
      onProgress:message=>toast(message)
    });
    if(data.profileNames){
      state.profileNames=saveProfileNames(localStorage,state.transport.key,data.profileNames,state.config.profileCount);
    }
    state.config=await state.kb.getConfig();
    state.profile=state.config.profile;
    await reloadKeys();
    state.light=await state.kb.getLight();
    state.macrosLoaded=false;
    state.macroTimingUndo=null;
    renderProfiles();renderBoard();renderLight();renderSettings();
    toast('Konfiguration transaktionsgesichert übertragen und zurückgelesen');
  }, 'den Import');
}

`;
const result=original.slice(0,begin)+replacement+original.slice(end);
fs.writeFileSync(path,result,'utf8');
console.log('PATCH_OK importConfig function replaced');
