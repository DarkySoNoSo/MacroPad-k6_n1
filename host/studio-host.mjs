#!/usr/bin/env node
// Windows-only, opt-in keyboard companion for the 36ae:246f macro pad.
// Default is a non-mutating dry-run. No firmware commands are ever sent.
import {readFileSync,existsSync} from 'node:fs';
import {resolve,dirname,join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {once} from 'node:events';
import {HostEngine} from './host-engine.mjs';
import {validateStudioProject,migrateStudioProject} from '../js/studio-project.js';

const here=dirname(fileURLToPath(import.meta.url));
const readJson=path=>JSON.parse(readFileSync(resolve(path),'utf8'));
function argsMap(argv){
  const map={};
  for(let i=0;i<argv.length;i++){
    const a=argv[i];
    if(!a.startsWith('--'))throw new Error('Ungültiges Argument '+a);
    if(['--execute','--self-test','--learn'].includes(a)){map[a]=true;continue;}
    const value=argv[++i];
    if(!value||value.startsWith('--'))throw new Error('Wert fehlt für '+a);
    map[a]=value;
  }
  return map;
}
function checkPermissions(p){
  if(!p||typeof p!=='object'||Array.isArray(p)||
     !Array.isArray(p.urls)||!Array.isArray(p.executables)||
     p.urls.some(x=>typeof x!=='string')||
     p.executables.some(x=>typeof x!=='string')){
    throw new Error('Ungültige Host-Berechtigungsdatei');
  }
  for(const key of ['input','text','http'])
    if(p[key]!==undefined && typeof p[key]!=='boolean')throw new Error('Ungültiges Berechtigungsfeld '+key);
  return p;
}

class InputBridge {
  constructor(){this.process=null;this.serial=0;this.pending=new Map();}
  async start(){
    const child=spawn('powershell.exe',[
      '-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass',
      '-File',join(here,'send-input.ps1')
    ],{stdio:['pipe','pipe','pipe'],windowsHide:true});
    this.process=child;
    child.stderr.on('data',chunk=>console.error('HOST_IO',String(chunk).trim()));
    child.on('exit',code=>{
      for(const pending of this.pending.values())pending.reject(new Error('Input-Bridge beendet: '+code));
      this.pending.clear();
    });
    let readyResolve,readyReject;
    const ready=new Promise((res,rej)=>{readyResolve=res;readyReject=rej});
    const timeout=setTimeout(()=>readyReject(new Error('Input-Bridge Startzeitüberschreitung')),15000);
    createInterface({input:child.stdout}).on('line',line=>{
      if(line==='READY'){clearTimeout(timeout);readyResolve();return;}
      try{
        const response=JSON.parse(line),pending=this.pending.get(response.id);
        if(!pending)return;
        this.pending.delete(response.id);clearTimeout(pending.timeout);
        response.ok?pending.resolve():pending.reject(new Error(response.error||'Unbekannter Host-Inputfehler'));
      }catch(error){console.error('HOST_IO',line,error.message);}
    });
    child.on('error',error=>{clearTimeout(timeout);readyReject(error)});
    await ready;
  }
  send(action){
    if(!this.process)throw new Error('Windows Input-Bridge nicht gestartet');
    const id=++this.serial;
    return new Promise((resolve,reject)=>{
      const timeout=setTimeout(()=>{this.pending.delete(id);reject(new Error('Host-Input-Zeitüberschreitung'))},80000);
      this.pending.set(id,{resolve,reject,timeout});
      this.process.stdin.write(JSON.stringify({id,...action})+'\n');
    });
  }
  close(){
    if(!this.process)return;
    this.process.stdin.end();
    this.process.kill();
    this.process=null;
  }
}

export async function run(argv=process.argv.slice(2)){
  const opt=argsMap(argv);
  const learn=!!opt['--learn'],execute=!!opt['--execute'];
  if(execute&&!opt['--permissions'])throw new Error('Aktive Ausführung erfordert eine explizite --permissions Datei');
  if(execute&&learn)throw new Error('--learn und --execute dürfen nicht kombiniert werden');
  if(!opt['--project']&&!learn)throw new Error('--project mit Studio-Export erforderlich');
  if(!opt['--keymap']&&!learn)throw new Error('Host-Tastenbelegung fehlt: --keymap');

  let project,keyMap={},permissions={urls:[],executables:[],text:false,input:false,http:false};
  if(!learn)project=validateStudioProject(migrateStudioProject(readJson(opt['--project'])));
  if(opt['--keymap'])keyMap=readJson(opt['--keymap']);
  if(opt['--permissions'])permissions=checkPermissions(readJson(opt['--permissions']));
  const profile=opt['--profile']===undefined?0:Number(opt['--profile']);
  if(!Number.isInteger(profile)||profile<0||profile>=6)throw new Error('Profil muss 0 bis 5 sein');
  if(!existsSync(join(here,'rawinput.ps1'))||!existsSync(join(here,'send-input.ps1')))
    throw new Error('Windows Host-Hilfsprogramme fehlen');

  const bridge=new InputBridge();
  const dispatch=async action=>{
    switch(action.type){
      case 'text':case 'keyboard.tap':case 'keyboard.chord':case 'mouse.click':case 'mouse.wheel':
        return bridge.send(action);
      case 'url.open':{
        const child=spawn('explorer.exe',[action.url],{shell:false,windowsHide:true,stdio:'ignore'});
        await once(child,'spawn');child.unref();return;
      }
      case 'app.launch':{
        const child=spawn(action.path,action.args??[],{shell:false,detached:true,windowsHide:true,stdio:'ignore'});
        await once(child,'spawn');child.unref();return;
      }
      case 'http.request':{
        const res=await fetch(action.url,{
          method:action.method??'GET',
          redirect:'error',signal:AbortSignal.timeout(5000),
          headers:{'content-type':'application/json'},
          body:action.method==='POST'?JSON.stringify(action.body??{}):undefined
        });
        if(!res.ok)throw new Error('HTTP '+res.status);
        return;
      }
      default:throw new Error('Unbekannte Host-Aktion '+action.type);
    }
  };
  const engine=learn?null:new HostEngine({
    project,keyMap,permissions,dispatch,dryRun:!execute,
    onLog:entry=>console.log(JSON.stringify(entry))
  });
  if(engine)engine.setProfile(profile);
  console.log('HOST CONFIG VALID'+(execute?' · armed':' · dry-run')+
    ' · profile '+profile+(learn?' · learn':''));

  if(opt['--self-test'])return 'HOST CONFIG VALID';
  if(process.platform!=='win32')throw new Error('Raw Input ist nur unter Windows verfügbar');
  if(execute)await bridge.start();

  console.log(learn?'LEARN: Taste am k6_n1 drücken; vKey:scan notieren':'HOST: RawInput-Geräteüberwachung gestartet; STRG+C beendet');
  const raw=spawn('powershell.exe',[
    '-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass',
    '-File',join(here,'rawinput.ps1')
  ],{stdio:['ignore','pipe','pipe'],windowsHide:true});
  raw.stderr.on('data',chunk=>console.error('RAW_INPUT',String(chunk).trim()));
  raw.on('error',error=>console.error('RAW_INPUT_ERROR',error.message));
  const stop=()=>{raw.kill();bridge.close();process.exit(0)};
  process.on('SIGINT',stop);
  process.on('SIGTERM',stop);
  let queue=Promise.resolve();
  createInterface({input:raw.stdout}).on('line',line=>{
    let event;
    try{event=JSON.parse(line)}catch{console.error('RAW_INPUT_INVALID',line);return}
    if(event.device!=='36ae_246f'||event.type!=='key')return;
    if(learn){
      if(event.isDown)console.log('LEARN',event.vKey+':'+event.scan);
      return;
    }
    queue=queue.then(()=>engine.handle(event)).catch(error=>console.error('HOST_ACTION_ERROR',error.message));
  });
  const [code]=await once(raw,'exit');
  bridge.close();
  if(code && code!==0)process.exitCode=1;
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  run().catch(error=>{console.error('HOST_START_ERROR',error.message);process.exitCode=1});
}
