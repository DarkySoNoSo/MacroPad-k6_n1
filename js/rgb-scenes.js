// Deterministic lighting preview for the firmware's 28 color storage slots.
function hsv(h,s,v){
  const c=v*s,x=c*(1-Math.abs(((h/60)%2)-1)),m=v-c;
  const sectors=[[c,x,0],[x,c,0],[0,c,x],[0,x,c],[x,0,c],[c,0,x]];
  return sectors[Math.floor(h/60)%6].map(a=>Math.round((a+m)*255));
}
export function makeRgbScene(preset,hex,count=28){
  if(!/^(#[0-9a-fA-F]{6})$/.test(hex))throw new Error('Ungültige RGB-Farbe');
  if(!Number.isInteger(count)||count<1||count>256)throw new Error('Ungültige RGB-Slotanzahl');
  if(!['solid','gradient','rainbow'].includes(preset))throw new Error('Ungültiges RGB-Farbmuster');
  const base=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
  return Array.from({length:count},(_,i)=>{
    if(preset==='solid')return [...base];
    if(preset==='rainbow')return hsv(360*i/count,1,1);
    const alpha=count===1?0:i/(count-1);
    return base.map(n=>Math.round(n*(1-alpha)+(255-n)*alpha));
  });
}
