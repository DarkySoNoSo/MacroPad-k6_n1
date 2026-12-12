// Immutable event edits with bounded undo/redo history.
const copy=events=>events.map(e=>({...e}));
const eventValid=e=>e&&[1,2,3,4].includes(e.type)&&Number.isInteger(e.code)&&e.code>=0&&e.code<=255&&
  [1,2].includes(e.action)&&Number.isInteger(e.delay)&&e.delay>=0&&e.delay<=65535;
const indexValid=(i,n)=>Number.isInteger(i)&&i>=0&&i<n;
const check=(yes,msg)=>{if(!yes)throw new Error('Ungültige Makro-Bearbeitung: '+msg)};
const checkArray=events=>{
  check(Array.isArray(events)&&events.every(eventValid),'Ereignis');
  check(events.length<=1008,'Kapazitätsgrenze');
  return events;
};
export class MacroHistory {
  constructor(events=[],limit=50){
    check(Number.isInteger(limit)&&limit>0&&limit<=250,'Verlaufslimit');
    this.limit=limit;
    this.events=copy(checkArray(events));
    this.past=[];
    this.future=[];
  }
  apply(op){
    check(op&&typeof op.type==='string','Operation');
    const next=copy(this.events),n=next.length;
    switch(op.type){
      case 'insert':
        check(Number.isInteger(op.index)&&op.index>=0&&op.index<=n,'Index');
        check(eventValid(op.event),'Ereignis');
        next.splice(op.index,0,{...op.event});break;
      case 'remove':
        check(indexValid(op.index,n),'Index');
        next.splice(op.index,1);break;
      case 'move':
        check(indexValid(op.from,n)&&indexValid(op.to,n),'Index');
        next.splice(op.to,0,next.splice(op.from,1)[0]);break;
      case 'duplicate':{
        check(Array.isArray(op.indices)&&op.indices.length>0,'Auswahl');
        const indices=[...new Set(op.indices)].sort((a,b)=>a-b);
        check(indices.every(i=>indexValid(i,n)),'Index');
        next.push(...indices.map(i=>({...next[i]})));break;
      }
      case 'setDelay':
        check(indexValid(op.index,n),'Index');
        check(Number.isInteger(op.delay)&&op.delay>=0&&op.delay<=65535,'Zeitgrenze');
        next[op.index].delay=op.delay;break;
      case 'replace':
        check(Array.isArray(op.events),'Ereignisse');
        next.splice(0,n,...copy(checkArray(op.events)));break;
      case 'clear':next.length=0;break;
      default:throw new Error('Ungültige Makro-Bearbeitung: Operation '+op.type);
    }
    checkArray(next);
    if(JSON.stringify(next)===JSON.stringify(this.events))return this.events;
    this.past.push(copy(this.events));
    if(this.past.length>this.limit)this.past.shift();
    this.events=next;
    this.future=[];
    return copy(this.events);
  }
  undo(){
    if(!this.past.length)return copy(this.events);
    this.future.push(copy(this.events));
    this.events=this.past.pop();
    return copy(this.events);
  }
  redo(){
    if(!this.future.length)return copy(this.events);
    this.past.push(copy(this.events));
    this.events=this.future.pop();
    return copy(this.events);
  }
  get canUndo(){return this.past.length>0}
  get canRedo(){return this.future.length>0}
}
