import {readStudioProject,writeStudioProject,validateStudioProject,migrateStudioProject,DEVICE_CAPABILITIES,
  StudioProjectHistory,batchSetBindings,compareProfiles,duplicateProfile} from './studio-project.js';
import {validateAction,requiredExecutor,compileDeviceAction} from './action-model.js';
import {makeRgbScene} from './rgb-scenes.js';
import {saveBackupJson} from './file-backup.js';
import {captureKeyboardToDraft,transferDraftToKeyboard} from './draft-transfer.js';
import {programStudioKey} from './studio-device.js';

export class StudioController {
  constructor({storage,getConnection,onMacroDraft,onProfileNamesChanged,onRefresh,onToast=()=>{}}){
    this.storage=storage;
    this.getConnection=getConnection;
    this.onMacroDraft=onMacroDraft;
    this.onProfileNamesChanged=onProfileNamesChanged;
    this.onRefresh=onRefresh;
    this.onToast=onToast;
    this.project=readStudioProject(storage);
    this.history=new StudioProjectHistory(this.project);
    this.profile=0;
    this.bind();
  }
  $(id){return document.getElementById(id)}
  persist(){
    this.project=this.history.commit(this.project);
    writeStudioProject(this.storage,this.project);
    this.onToast('Studio-Projekt lokal gespeichert');
    this.$('studioUndo').disabled=!this.history.canUndo;
    this.$('studioRedo').disabled=!this.history.canRedo;
  }
  fail(error){
    console.error('STUDIO_ERROR',error);
    this.onToast(error.message,true);
  }
  run(callback){
    Promise.resolve().then(callback).catch(error=>this.fail(error));
  }
  bind(){
    const $=id=>this.$(id);
    $('studioProfile').onchange=()=>{
      this.profile=Number($('studioProfile').value);
      this.render();
    };
    $('studioKeyIndex').onchange=()=>this.renderBinding();
    $('studioActionType').onchange=()=>this.showActionFields();
    $('studioSaveProfile').onclick=()=>this.run(()=>{
      this.project.profiles[this.profile].name=$('studioProfileName').value.trim().slice(0,64);
      this.persist();
      this.onProfileNamesChanged?.(this.project.profiles.map(p=>p.name));
      this.render();
      $('studioProfileStatus').textContent='Profilname gespeichert';
    });
    $('studioCloneProfile').onclick=()=>this.run(()=>{
      const target=Number($('studioCloneTarget').value);
      this.project=duplicateProfile(this.project,this.profile,target);
      this.persist();
      this.onProfileNamesChanged?.(this.project.profiles.map(p=>p.name));
      this.render();
      $('studioProfileStatus').textContent='Profil '+(this.profile+1)+' in '+(target+1)+' dupliziert';
    });
    $('studioCompareProfile').onclick=()=>{
      const other=Number($('studioCloneTarget').value);
      const diff=compareProfiles(this.project,this.profile,other);
      $('studioProfileStatus').textContent='Profilvergleich: '+diff.bindingSlots.length+
        ' abweichende Aktionen'+(diff.bindingSlots.length?' (Slots '+diff.bindingSlots.join(', ')+')':'')+
        ' / Name '+(diff.nameChanged?'abweichend':'gleich')+
        ' / RGB '+(diff.rgbChanged?'abweichend':'gleich');
    };
    $('studioSaveBinding').onclick=()=>this.run(()=>{
      const action=this.actionFromFields();
      validateAction(action);
      this.project.profiles[this.profile].bindings[$('studioKeyIndex').value]=action;
      this.persist();
      this.renderBinding();
    });
    $('studioCompile').onclick=()=>this.run(()=>this.compile());
    $('studioProgramKey').onclick=()=>this.run(async()=>{
      const connection=this.getConnection();
      if(!connection?.kb)throw new Error('Kein k6_n1 oder Offline-Entwurf geöffnet');
      const slot=Number($('studioKeyIndex').value);
      const action=this.project.profiles[this.profile].bindings[String(slot)];
      if(!action)throw new Error('Zuerst die gewünschte Tastenaktion lokal speichern');
      const label='Profil '+(this.profile+1)+', Slot '+slot;
      const target=connection.transport?.isDraft?'Offline-Entwurf':'angeschlossenes k6_n1';
      if(!confirm(label+' auf '+target+' übertragen? Die bisherige Belegung wird lokal gesichert und danach zurückgelesen. Das physische Tastenmapping muss anschliessend geprüft werden.'))return;
      $('studioProgramKey').disabled=true;
      try{
        const result=await programStudioKey({
          keyboard:connection.kb,storage:this.storage,layout:connection.layout,
          profile:this.profile,slot,action
        });
        await this.onRefresh?.();
        const resultLabel=result.mode==='offline-draft'
          ?'Offline-Entwurf gespeichert und zurückgelesen – keine USB-Übertragung'
          :result.mode==='simulator'
            ?'Simulator gespeichert und zurückgelesen – keine echte Hardware bestätigt'
            :'USB-Belegung geschrieben und zurückgelesen – jetzt physische Taste in Profil '+(this.profile+1)+' prüfen';
        $('studioHardwareStatus').textContent=label+': '+resultLabel;
        this.onToast(resultLabel);
      }finally{this.renderBinding();}
    });
    $('studioUseMacro').onclick=()=>this.run(async()=>{
      const action=this.actionFromFields();
      const compiled=compileDeviceAction(action);
      await this.onMacroDraft(Number($('studioMacroSlot').value),compiled.events);
      $('studioCompileStatus').textContent='Makro-Entwurf M'+$('studioMacroSlot').value+
        ' übernommen ('+compiled.events.length+' Ereignisse), noch nicht auf Hardware geschrieben';
      this.onToast('Makro-Entwurf erstellt');
    });
    $('studioRgbPreset').onchange=()=>this.renderRgb();
    $('studioRgbColor').oninput=()=>this.renderRgb();
    $('studioSaveRgb').onclick=()=>this.run(()=>{
      const marker=$('studioRgbPreset').value+':'+$('studioRgbColor').value;
      this.project.profiles[this.profile].rgbScene=marker;
      this.persist();
      $('studioRgbStatus').textContent='RGB-Szene lokal gespeichert';
    });
    $('studioApplyRgb').onclick=()=>this.run(async()=>{
      const connection=this.getConnection(),kb=connection.kb;
      if(!kb)throw new Error('Kein Makropad oder Offline-Entwurf geöffnet');
      const colors=makeRgbScene($('studioRgbPreset').value,$('studioRgbColor').value,28);
      if(!confirm('28 interne RGB-Farbspeicherplätze überschreiben? Der Ausgangszustand wird vorab gesichert und anschliessend zurückgelesen.'))return;
      const current=await kb.getConfig();
      const temp=new Map();
      const ephemeral={getItem:k=>temp.get(k)??null,setItem:(k,v)=>temp.set(k,v)};
      const draft=await captureKeyboardToDraft(kb,{
        storage:ephemeral,hardwareConfig:current,keyCount:28,onProgress:msg=>this.onToast(msg)
      });
      draft.colors=colors.flat();
      await transferDraftToKeyboard(kb,draft,{
        storage:this.storage,hardwareConfig:current,keyCount:28,onProgress:msg=>this.onToast(msg)
      });
      await this.onRefresh?.();
      $('studioRgbStatus').textContent='28 RGB-Farbspeicherplätze übertragen und vollständig zurückgelesen';
      this.onToast('RGB-Szene bestätigt');
    });
    $('studioExportProject').onclick=()=>this.run(()=>{
      validateStudioProject(this.project);
      saveBackupJson(this.project,'MacroPad_Studio_Projekt_v2.json');
    });
    $('studioImportProject').onclick=()=>$('studioProjectFile').click();
    $('studioProjectFile').onchange=event=>this.run(async()=>{
      const file=event.target.files?.[0];event.target.value='';
      if(!file)return;
      const imported=validateStudioProject(migrateStudioProject(JSON.parse(await file.text())));
      if(!confirm('Gespeichertes Studio-Projekt durch diese Datei ersetzen? Die Hardware wird nicht verändert.'))return;
      this.project=imported;this.profile=0;this.persist();this.render();
      $('studioProfileStatus').textContent='Studio-Projekt importiert';
    });
    $('studioBatchBinding').onclick=()=>this.run(()=>{
      const slots=$('studioBatchSlots').value.split(',').map(value=>value.trim()).filter(Boolean).map(Number);
      this.project=batchSetBindings(this.project,this.profile,slots,this.actionFromFields());
      this.persist();this.renderBinding();
      $('studioBindingStatus').textContent='Aktion auf '+[...new Set(slots)].length+' Batch-Slots gespeichert';
    });
    $('studioUndo').onclick=()=>this.run(()=>{
      if(!this.history.canUndo)return;
      this.project=this.history.undo();
      writeStudioProject(this.storage,this.project);this.render();
      $('studioProfileStatus').textContent='Letzte Studio-Aenderung rueckgaengig gemacht';
      this.onProfileNamesChanged?.(this.project.profiles.map(p=>p.name));
    });
    $('studioRedo').onclick=()=>this.run(()=>{
      if(!this.history.canRedo)return;
      this.project=this.history.redo();
      writeStudioProject(this.storage,this.project);this.render();
      $('studioProfileStatus').textContent='Studio-Aenderung wiederholt';
      this.onProfileNamesChanged?.(this.project.profiles.map(p=>p.name));
    });
  }
  showActionFields(){
    const type=this.$('studioActionType').value;
    const visible={
      studioCodeField:['keyboard.tap','keyboard.chord'],
      studioModsField:['keyboard.chord'],
      studioHoldField:['keyboard.tap','keyboard.chord','mouse.click'],
      studioMouseField:['mouse.click'],
      studioWheelField:['mouse.wheel'],
      studioTextField:['text'],
      studioUrlField:['url.open'],
      studioPathField:['app.launch'],
    };
    for(const [id,types] of Object.entries(visible))
      this.$(id).classList.toggle('hidden',!types.includes(type));
    this.$('studioUseMacro').disabled=['text','url.open','app.launch'].includes(type);
    this.$('studioCompileStatus').textContent='';
  }
  actionFromFields(){
    const $=id=>this.$(id),type=$('studioActionType').value;
    if(type==='keyboard.tap')return {type,key:Number($('studioCode').value),holdMs:Number($('studioHold').value)};
    if(type==='keyboard.chord')return {type,key:Number($('studioCode').value),
      modifiers:$('studioModifiers').value.split(',').map(s=>s.trim()).filter(Boolean).map(Number),
      holdMs:Number($('studioHold').value)};
    if(type==='mouse.click')return {type,button:Number($('studioMouseButton').value),holdMs:Number($('studioHold').value)};
    if(type==='mouse.wheel')return {type,direction:$('studioWheelDirection').value};
    if(type==='text')return {type,text:$('studioText').value};
    if(type==='url.open')return {type,url:$('studioUrl').value.trim()};
    if(type==='app.launch')return {type,path:$('studioPath').value.trim(),args:[]};
    throw new Error('Unbekannte Studio-Aktion');
  }
  compile(){
    const action=this.actionFromFields(),executor=requiredExecutor(action);
    if(executor==='host'){
      this.$('studioCompileStatus').textContent='Host erforderlich – keine Firmware-Übertragung. Auf GAME muss der Windows-Host gestartet sein.';
      this.$('studioUseMacro').disabled=true;
      return;
    }
    const result=compileDeviceAction(action);
    this.$('studioCompileStatus').textContent=result.events.length+
      ' Ereignisse · '+result.bytes+' Byte · Gerätemakro geeignet (vor Speicherprüfung)';
    this.$('studioUseMacro').disabled=false;
  }
  renderBinding(){
    const slot=Number(this.$('studioKeyIndex').value);
    const action=this.project.profiles[this.profile].bindings[String(slot)];
    this.$('studioBindingStatus').textContent=action
      ?'Gespeichert: '+action.type+' · '+requiredExecutor(action)
      :'Keine lokale Aktion für diese Position';
    const connection=this.getConnection();
    const isButton=connection?.layout?.layouts?.keys?.some(key=>key.index===slot&&key.state===1);
    this.$('studioProgramKey').disabled=!connection?.kb||!isButton||
      !action||!['keyboard.tap','keyboard.chord'].includes(action.type);
  }
  renderRgb(){
    const $=id=>this.$(id);
    const colors=makeRgbScene($('studioRgbPreset').value,$('studioRgbColor').value,28);
    const strip=$('studioRgbPreview');
    strip.replaceChildren();
    for(const rgb of colors.slice(0,12)){
      const sw=document.createElement('span');
      sw.style.background='rgb('+rgb.join(',')+')';
      sw.title=rgb.join(',');
      strip.appendChild(sw);
    }
    $('studioRgbStatus').textContent='Vorschau: 28 interne Farbspeicherplätze; nicht 28 nachgewiesene physische LEDs.';
  }
  render(){
    const $=id=>this.$(id),project=this.project;
    const profileSelect=$('studioProfile'),cloneSelect=$('studioCloneTarget');
    const previousKey=$('studioKeyIndex').value;
    profileSelect.replaceChildren();
    cloneSelect.replaceChildren();
    project.profiles.forEach((p,i)=>{
      const opt=document.createElement('option');opt.value=String(i);opt.textContent=(i+1)+' · '+p.name;
      profileSelect.appendChild(opt);
      const clone=opt.cloneNode(true);cloneSelect.appendChild(clone);
    });
    profileSelect.value=String(this.profile);
    cloneSelect.value=String(this.profile===0?1:0);
    $('studioProfileName').value=project.profiles[this.profile].name;
    const visible=this.getConnection()?.layout?.layouts?.keys??[];
    const keySelect=$('studioKeyIndex');
    keySelect.replaceChildren();
    for(const key of visible.filter(k=>k.state!==201)){
      const opt=document.createElement('option');opt.value=String(key.index);
      opt.textContent='Slot '+key.index+' · '+(key.state===0?'Regleraktion (unverifiziert)':'Tastenposition');
      keySelect.appendChild(opt);
    }
    if([...keySelect.options].some(o=>o.value===previousKey))keySelect.value=previousKey;
    $('studioMacroSlot').replaceChildren();
    for(let i=0;i<16;i++){
      const opt=document.createElement('option');opt.value=String(i);opt.textContent='M'+i;
      $('studioMacroSlot').appendChild(opt);
    }
    const scene=project.profiles[this.profile].rgbScene;
    if(scene&&scene.includes(':')){
      const [preset,hex]=scene.split(':');
      if(['solid','gradient','rainbow'].includes(preset)&&/^#[0-9a-fA-F]{6}$/.test(hex)){
        $('studioRgbPreset').value=preset;$('studioRgbColor').value=hex;
      }
    }
    this.showActionFields();
    this.renderBinding();
    this.renderRgb();
    const info=$('studioCapabilities');
    info.replaceChildren();
    const config=this.getConnection()?.config;
    const rows=[
      ['Gerät',DEVICE_CAPABILITIES.target],
      ['Physische Tasten',DEVICE_CAPABILITIES.physicalButtons],
      ['Drehregler','nicht verifiziert'],
      ['Interne Belegungsslots',DEVICE_CAPABILITIES.storageSlots],
      ['Hardwareprofile',config?.profileCount??DEVICE_CAPABILITIES.profiles],
      ['Hardwareebenen',config?.layerCount??DEVICE_CAPABILITIES.firmwareLayers],
      ['Makroplätze',DEVICE_CAPABILITIES.macroSlots],
      ['Makro-Nutzbereich',DEVICE_CAPABILITIES.usableMacroBytes+' Byte'],
      ['Host-Aktionen','nur mit Windows-Host'],
    ];
    for(const [label,value] of rows){
      const dt=document.createElement('dt');dt.textContent=label;
      const dd=document.createElement('dd');dd.textContent=String(value);
      info.append(dt,dd);
    }
    $('studioUndo').disabled=!this.history.canUndo;
    $('studioRedo').disabled=!this.history.canRedo;
  }
}
