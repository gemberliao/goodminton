const colors={
 orange_cat:['#ef874b','暖橘'],shiba:['#dfa75f','琥珀'],chick:['#d8ca61','金黃'],bunny:['#8ec77d','嫩綠'],
 red_fox:['#f07663','赤橘'],ice_penguin:['#8cc9ee','冰藍'],kungfu_panda:['#90ba71','竹青'],ghost_orb:['#ad89ea','幽紫'],
 inferno_dragon:['#ef694f','熔紅'],thunder_spirit:['#a69afe','雷紫'],aegis_turtle:['#a6c47d','岩綠'],moon_fox:['#d4a8f1','月紫'],
 holy_griffin:['#ebba74','曜金'],azure_dragon:['#7fdcf7','霜青'],nether_wolf:['#d177bf','冥紫'],forest_deer:['#a5ca76','森綠']
};
// Same geometry and opacity for all pets, including during sleep and flight.
export const HALO=Object.freeze({rx:67,ry:62,opacity:.60});
const linear=v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4;
const encoded=v=>v<=.0031308?12.92*v:1.055*v**(1/2.4)-.055;
const weights=[.2126,.7152,.0722];
export const luminance=h=>h.match(/[0-9a-f]{2}/gi).slice(0,3).map(hex=>linear(parseInt(hex,16)/255)).reduce((n,v,i)=>n+v*weights[i],0);
function balanceHue(hex){
 const rgb=hex.match(/[0-9a-f]{2}/gi).map(h=>linear(parseInt(h,16)/255));
 const y=luminance(hex), target=.48;
 const mix=y>target?(y-target)/y:(target-y)/(1-y);
 return '#'+rgb.map(v=>Math.round(encoded(y>target?v*(1-mix):v+(1-v)*mix)*255).toString(16).padStart(2,'0')).join('');
}
const tones=Object.fromEntries(Object.entries(colors).map(([id,[hue]])=>[id,balanceHue(hue)]));
export const titleFor=id=>colors[id]?colors[id][1]+'光暈':'';
export function haloPlan({id}){
 return tones[id]?{...HALO,color:tones[id]}:null;
}
const W=176;
export function createAura(canvas){
 const c=canvas.getContext('2d');c.imageSmoothingEnabled=false;
 // Rebuild the soft illumination only when its color or level changes,
 // then subtract the current cel matte on the visible layer.
 const soft=canvas.ownerDocument.createElement('canvas');soft.width=soft.height=W;
 const cloud=soft.getContext('2d');
 let last='';
 function clear(){c.clearRect(0,0,W,W);}
 function cache(f){
  const key=[f.rx,f.ry,f.color,f.opacity].join(':');
  if(key===last)return;last=key;
  cloud.clearRect(0,0,W,W);
  cloud.save();
  try{
   cloud.globalAlpha=f.opacity;
   cloud.translate(88,97);cloud.scale(f.rx,f.ry);
   const g=cloud.createRadialGradient(0,0,0,0,0,1);
   g.addColorStop(0,f.color+'f2');
   g.addColorStop(.46,f.color+'b2');
   g.addColorStop(.66,f.color+'6b');
   g.addColorStop(.84,f.color+'25');
   g.addColorStop(1,f.color+'00');
   cloud.fillStyle=g;cloud.fillRect(-1,-1,2,2);
  }finally{cloud.restore();}
 }
 function render(f,mask,row,frame){
  clear();if(!f||!mask)return;
  cache(f);
  c.save();try{
   c.drawImage(soft,0,0);
   c.globalCompositeOperation='destination-out';
   c.drawImage(mask,frame*W,row*W,W,W,0,0,W,W);
  }finally{c.restore();}
 }
 return {render,clear};
}

