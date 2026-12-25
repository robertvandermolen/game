import { paintUniform } from './uniforms.mjs?v=20261224-portraits';

let font;
const requests=new WeakMap();
const rgb=s=>s.slice(1).match(/../g).map(v=>parseInt(v,16));
async function read(url){
  const im=new Image();
  im.src=url;
  await im.decode();
  return im;
}
function line(g,b,t,ink,edge){
  g.save();
  g.translate(b.x,b.y);
  g.font='700 100px SM400Kit,sans-serif';
  g.textAlign='center';
  const q=g.measureText(t),s=b.h/(q.actualBoundingBoxAscent||75);
  g.scale(Math.min(b.w/q.width,s),s);
  if(b.stroke){
    g.lineJoin='round';g.lineWidth=b.stroke;g.strokeStyle=edge;
    g.strokeText(t,0,0);
  }
  g.fillStyle=ink;g.fillText(t,0,0);g.restore();
}
function loadFont(){
  if(!font)font=new FontFace('SM400Kit','url("'+new URL('./sport.ttf',import.meta.url).href+'")',{weight:'700'})
   .load().then(f=>document.fonts.add(f)).catch(()=>{font=null});
  return font;
}
function kitOnly(canvas,team,number){
  canvas.width=300;canvas.height=375;
  const g=canvas.getContext('2d');
  g.fillStyle='#e9eef5';g.fillRect(0,0,300,375);
  g.beginPath();
  for(const xy of [[52,78],[113,53],[150,80],[187,53],[248,78],[289,151],[246,174],[225,146],[225,319],[75,319],[75,146],[54,174],[11,151]])g.lineTo(...xy);
  g.closePath();g.fillStyle=team.primary;g.fill();g.lineWidth=6;g.strokeStyle=team.secondary;g.stroke();
  g.textAlign='center';g.fillStyle=team.lettering||'#fff';g.strokeStyle=team.lettering?team.secondary:'#172849';g.lineWidth=3;
  g.font='700 24px SM400Kit, sans-serif';
  const label=team.name.trim().toUpperCase();
  g.strokeText(label,150,151,146);g.fillText(label,150,151,146);
  g.font='700 96px SM400Kit, sans-serif';g.strokeText(number,150,264,133);g.fillText(number,150,264,133);
}
export function createKit(catalog,baseURL){
const pools=Object.freeze(Object.fromEntries(Object.entries(catalog).map(([s,rows])=>[s,Object.freeze(Object.keys(rows))])));
function poolFor(sport){
  if (!Object.hasOwn(pools,sport)) throw new RangeError('Unknown portrait sport');
  return pools[sport];
}
// This is a reproducible shuffle for fictional artwork, independent of simulation RNG.
function allocatePortraits(sport, seed, ids, saved={}, keeperIds=[]){
  const pool=poolFor(sport), result=Object.create(null), used=new Set();
  if(typeof seed!=='string'||!seed.length||!Array.isArray(ids))throw new TypeError('Supply a nonempty cosmetic seed and player ID array');
  const keepers=new Set(keeperIds), visible=new Set(ids);
  const needsKeeper=key=>sport==='womens-soccer'&&keepers.has(key);
  for(const [key,val] of Object.entries(saved)){
    if(val!==null&&(!pool.includes(val)||used.has(val))) throw new Error('Invalid or repeated saved portrait');
    if(val!==null&&visible.has(key)&&catalog[sport][val].keeper!==needsKeeper(key))throw new Error('Invalid goalkeeper portrait');
    result[key]=val;
    if(val!==null)used.add(val);
  }
  let h=2166136261;
  for(const c of sport+'|'+seed)h=Math.imul(h^c.codePointAt(0),16777619);
  const free=pool.filter(id=>!used.has(id));
  for(let i=free.length-1;i>0;i--){
    h=(Math.imul(h,1664525)+1013904223)>>>0;
    const j=Math.floor((h/4294967296)*(i+1));
    [free[i],free[j]]=[free[j],free[i]];
  }
  const field=free.filter(id=>!catalog[sport][id].keeper), goal=free.filter(id=>catalog[sport][id].keeper);
  for(const key of [...visible].sort()){
    if(typeof key!=='string'||!key.length)throw new TypeError('Expected fictional player ID strings');
    if(result[key]==null)result[key]=(needsKeeper(key)?goal:field).pop()??null;
  }
  return result;
}
async function renderPortrait(canvas,{sport,portraitId,team,number}){
  const pool=portraitId===null?[]:poolFor(sport);
  if(portraitId!==null&&!pool.includes(portraitId))throw new RangeError('Portrait does not belong to this sport');
  if(!team||typeof team.name!=='string'||!team.name.trim()||
    ![team.primary,team.secondary,team.keeper??'#ffffff',team.lettering??'#ffffff'].every(v=>/^#[0-9a-f]{6}$/i.test(v)))
     throw new TypeError('Expected team.name and #RRGGBB team colors');
  if(!/^[0-9]{1,2}$/.test(String(number)))throw new RangeError('Use a jersey number from 0 to 99 or 00');
  const ticket=Symbol(),kit={...team};
  requests.set(canvas,ticket);
  canvas.setAttribute('role','img');
  canvas.setAttribute('aria-label',kit.name+' jersey '+number);
  const rec=portraitId===null?null:catalog[sport][portraitId];
  const file=folder=>read(new URL('./'+folder+'/'+rec.asset+'.png'+(/^sb(?:03|10|13)$/.test(rec.asset)?'?v=20261225-shoulders':''),baseURL));
  let images;
  try{
    images=await Promise.all(rec?[file('photos'),file('masks'),loadFont()]:[loadFont()]);
  }catch{images=null}
  if(requests.get(canvas)!==ticket)return 'superseded';
  if(!rec||!images){kitOnly(canvas,kit,number);return 'jersey'}
  const [photo,mask]=images;
  canvas.width=300;canvas.height=rec.h;
  const g=canvas.getContext('2d',{willReadFrequently:true});
  g.drawImage(mask,0,0);
  const m=g.getImageData(0,0,300,rec.h).data;
  g.clearRect(0,0,300,rec.h);g.drawImage(photo,0,0);
  const frame=g.getImageData(0,0,300,rec.h),d=frame.data;
  const [r,v,b]=rgb(kit.primary),dark=.299*r+.587*v+.114*b<150;
  if(rec.fit){
    paintUniform(g,sport,rec,kit,String(number),!dark);
    const uniform=g.getImageData(0,0,300,rec.h).data;
    // Only the fitted cloth carries a tone. Preserve the original face, hair,
    // arms, background and alpha even when printing across the sleeve edges.
    for(let k=0;k<d.length;k+=4){
      if(!m[k])continue;
      const shade=m[k]/168;
      for(let j=0;j<3;j++)d[k+j]+=shade*uniform[k+j];
    }
    g.putImageData(frame,0,0);
    return 'photo';
  }
  const main=rec.keeper?rgb(kit.keeper||(dark?'#0ebda9':'#ffb735')):[r,v,b];
  const edge=rec.keeper?(dark?kit.primary:kit.secondary):kit.secondary;
  const trim=rgb(edge);
  for(let k=0;k<d.length;k+=4){
    if(!m[k]&&!m[k+1])continue;
    for(let j=0;j<3;j++)d[k+j]+=(m[k]*main[j]+m[k+1]*trim[j])/168;
  }
  g.putImageData(frame,0,0);
  const ink=rec.keeper?'#0a203d':kit.lettering||(dark?'#ffffff':'#10213a');
  const print=(box,text)=>line(g,box,text,ink,rec.keeper?'#fff':edge);
  const [label,num]=rec.box,name=kit.name.trim().toUpperCase().replace(/\s+/g,' ');
  if(name.length>11&&name.includes(' ')){
    const split=name.split('').map((c,i)=>c===' '?i:0).filter(Boolean).sort((a,b)=>Math.abs(a-name.length/2)-Math.abs(b-name.length/2))[0];
    print({...label,h:label.h*.44,y:label.y-label.h*.56},name.slice(0,split));
    print({...label,h:label.h*.44},name.slice(split+1));
  }else print(label,name);
  print(num,String(number));
  return 'photo';
}
return {pools,allocatePortraits,renderPortrait};
}
