// Offline project for the physical k6_n1, not a mock of its current settings.
// Each firmware-compatible send updates localStorage; no HID device is involved.
import {DemoTransport} from './demo.js';
export const DRAFT_KEY='macropad:workspace:36ae_246f';
export const TARGET='36ae_246f';
const VALID_MUTATIONS=new Set([9,11,13,15,16,18,20,251,252]);
const asBytes=(input,n,label)=>{
  if(!Array.isArray(input) || input.length!==n || input.some(x=>!Number.isInteger(x)||x<0||x>255)) {
    throw new Error('Beschädigter Arbeitsentwurf ('+label+')');
  }
  return Uint8Array.from(input);
};
export function readDraftSnapshot(storage) {
  const raw=storage.getItem(DRAFT_KEY);
  if(!raw)return null;
  const v=JSON.parse(raw);
  if(!v || v.version!==1 || v.key!==TARGET || !Array.isArray(v.keys) ||
    v.keys.length!==6 || v.keys.some(p=>!Array.isArray(p)||p.length!==1)) {
    throw new Error('Arbeitsentwurf hat ein unpassendes Format');
  }
  v.keys.forEach((p,i)=>asBytes(p[0],112,'Profil '+(i+1)));
  asBytes(v.colors,84,'Farbe');
  asBytes(v.macros,4096,'Makros');
  asBytes(v.light,11,'Licht');
  if(!Number.isInteger(v.profile)||v.profile<0||v.profile>=6||
    !Number.isInteger(v.sleep)||v.sleep<0||v.sleep>65535) {
    throw new Error('Arbeitsentwurf enthält ungültige Einstellungen');
  }
  return v;
}
export class DraftTransport extends DemoTransport {
  constructor(storage) {
    super(TARGET,{
      keySlots:28,profileCount:6,layerCount:1,firmware:100,
      blankKeys:true,delayMs:0,productName:'k6_n1 · Vorbereitung'
    });
    this.storage=storage;
    this.isDraft=true;
    const saved=readDraftSnapshot(storage);
    if(saved) {
      this.keys=saved.keys.map(p=>p.map(a=>Uint8Array.from(a)));
      this.colors=Uint8Array.from(saved.colors);
      this.macros=Uint8Array.from(saved.macros);
      this.light=saved.light.slice();
      this.profile=saved.profile;
      this.sleep=saved.sleep;
    } else this.persist();
  }
  persist() {
    const data={
      version:1,key:TARGET,profile:this.profile,sleep:this.sleep,
      keys:this.keys.map(p=>p.map(a=>Array.from(a))),
      colors:Array.from(this.colors),macros:Array.from(this.macros),
      light:Array.from(this.light)
    };
    this.storage.setItem(DRAFT_KEY,JSON.stringify(data));
  }
  async send(cmd,payload=[]) {
    const result=await super.send(cmd,payload);
    if(cmd===6 && VALID_MUTATIONS.has(payload[0])) {
      if(payload[0]===13) {
        // Transaction: persist a 4096-byte macro block only after its last chunk.
        const offset=(payload[2]??0)|((payload[3]??0)<<8);
        if(offset+(payload[1]??0)>=4096)this.persist();
      } else this.persist();
    }
    return result;
  }
}
