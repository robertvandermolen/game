/* Week 7 • Baseball and softball. The shared engine chooses the ruling before
 * painting. All gameplay samples come from G.rand. Seeded grass and wood
 * grain affect only cached artwork. */
function liveDiamond(register,createCanvas){
'use strict';
// Rebuilding recorded events must not regenerate two 1648 × 1280 surfaces.
// Only the empty playing surfaces are shared across films. All uniforms,
// overlays, counts and player data remain local to each film.
let surfaces;
if(createCanvas){
 const cache=liveDiamond.surfaces||(liveDiamond.surfaces=new WeakMap());
 if(!cache.has(createCanvas))cache.set(createCanvas,{});
 surfaces=cache.get(createCanvas)
}
// fieldView
const fieldView=(()=>{
'use strict';
// Sunlit ballfield. Geometry is in lockstep with the play overlay.
return function diamond(ctx){
 if(!surfaces.field)surfaces.field=paint();
 ctx.drawImage(surfaces.field,0,0,824,640);
};
function paint(){
 const w=824,h=640,D=2,canvas=createCanvas(w*D,h*D),c=canvas.getContext('2d');
 c.scale(D,D);
 let seed=119177; const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const rad=(x,y,r,stops)=>{const g=c.createRadialGradient(x,y,0,x,y,r);for(let [p,k] of stops)g.addColorStop(p,k);return g};
 const grad=(x,y,u,v,stops)=>{const g=c.createLinearGradient(x,y,u,v);for(let [p,k] of stops)g.addColorStop(p,k);return g};
 const fill=k=>{c.fillStyle=k;c.fill()};
 const stroke=(k,t)=>{c.strokeStyle=k;c.lineWidth=t;c.stroke()};
 const circle=(x,y,r,k)=>{c.beginPath();c.arc(x,y,r,0,2*Math.PI);if(k)fill(k)};
 const rect=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h)};
 const line=(x,y,u,v,k,a)=>{c.beginPath();c.moveTo(x,y);c.lineTo(u,v);stroke(k,a)};
 const poly=(pts,k,a)=>{c.beginPath();c.moveTo(...pts[0]);for(let p of pts.slice(1))c.lineTo(...p);if(a)stroke(k,a);else fill(k)};
 const shade=(x,y,r,k)=>circle(x,y,r,rad(x,y,r,[[0,k],[1,k.slice(0,7)+'00']]));
 function lawn(x,y,local=false){
  c.save();c.translate(x,y);
  rect(-1000,-1000,2000,2000,local?'#207c46':'#18794c');
  for(let j of [-1,1]){
   c.save();c.rotate(j*Math.PI/4);
   let d=local?31:43;
   for(let i=-20;i<20;i++){
     let a=d*i;
     let l=i%2===0;
     rect(a,-800,d+.1,1600,grad(a,0,a+d,0,[[0,l?'#b8da653b':'#033f342b'],[.09,l?'#a4ce5a2a':'#003d3215'],[.94,l?'#d5f28821':'#003f3315'],[1,l?'#00382107':'#0228162a']]));
     for(let f=0;f<6;f++)rect(a+rnd()*d,-800,rnd()*2+.25,1600,rnd()<.5?'#052d1f07':'#feffb706');
   }
   c.restore();
  }
  c.restore();
 }
 lawn(412,424);
 rect(0,0,w,h,grad(92,7,686,674,[[0,'#e9ff9821'],[.5,'#8cef7905'],[1,'#002f3e36']]));
 const X=412,Y=434,C=572,H=Math.PI/4,clay='#c47a4c',chalk='#fffef1';
 function footprint(){
  c.beginPath();c.moveTo(187.2,363.1);
  c.bezierCurveTo(212,278,297,198,412,198);
  c.bezierCurveTo(527,198,612,278,636.8,363.1);
  c.lineTo(583.7,416.2);
  c.bezierCurveTo(591,438,570,456,549.2,450.7);
  c.lineTo(444,556);c.arc(X,C,36,-.46,Math.PI+.46);
  c.lineTo(274.8,450.7);c.bezierCurveTo(254,456,233,438,240.3,416.2);c.closePath();
 }
 c.save();c.translate(0,2);footprint();stroke('#032b2360',2.75);c.restore();
 footprint();fill(grad(356,207,522,557,[[0,'#cb8053'],[.37,'#d68c58'],[.68,'#d59060'],[1,'#c47948']]));
 c.save();c.clip();
 stroke('#78351f40',3.6);
 stroke('#6930184a',1.25);
 // Grooming lines follow the infield arc.
 for(let i=120;i<239;i+=.58+rnd()*.92){
  circle(X,Y,i);stroke(rnd()>.48?'#6d301510':'#ffdd9d19',.48+rnd()*.5);
 }
 for(let i=0;i<720;i++){
  let x=180+470*rnd(),y=190+424*rnd();
  shade(x,y,4+rnd()*16,rnd()<.45?'#8c392219':'#ffe1ae15');
 }
 for(let side of [-1,1]) {
  c.save();c.translate(X,C);c.rotate(side*H);
  rect(-11.7,-244,23.4,244,grad(-11.7,0,11.7,0,[[0,'#71341014'],[.36,'#ffe39b50'],[.5,'#ffe1a548'],[.8,'#eedc9114'],[1,'#662e1c18']]));
  for(let i=0;i<54;i++)rect((rnd()-.5)*21,-217+170*rnd(),.4,12+rnd()*42,'#8844251e');
  c.restore();
 }
 for(let [x,y] of [[X,C],[267,427],[557,427],[412,282]]){
  shade(x,y,35,'#8b381c75');shade(x,y,19,'#ffddb39d');
  for(let i=0;i<110;i++){
   let f=rnd()*6.283,r=25*rnd(),g=1+rnd()*4,a=x+Math.cos(f)*r,b=y+Math.sin(f)*r;
   line(a,b,a+Math.cos(f)*g,b+Math.sin(f)*g,rnd()>.5?'#8b3c191f':'#ffdba825',.4+rnd()*1.2)
  }
 }
 c.restore();
 // Infield apron and turf.
 c.beginPath();c.moveTo(402,309);c.quadraticCurveTo(412,299,422,309);
 c.lineTo(531,418);c.quadraticCurveTo(540,427,531,436);
 c.lineTo(426,541);c.quadraticCurveTo(412,556,398,541);
 c.lineTo(293,436);c.quadraticCurveTo(284,427,293,418);c.closePath();
 stroke('#72411f51',3.5);
 c.save();c.clip();lawn(412,427,true);c.restore();
 // Pitcher's mound.
 circle(X+1.6,Y+1.8,25.5,'#1637176b');
 circle(X,Y,25,rad(X-4,Y-4,30,[[0,'#e3a46a'],[.63,'#d8915d'],[.88,'#c87c50'],[1,'#a66237']]));
 stroke('#ecc481a2',.75);
 circle(X,Y,21);stroke('#ad592c50',.8);
 shade(X,Y,14,'#a14e2d91');shade(X,Y+12,9,'#ae51296e');
 rect(X-6.5,Y+1,14,4,'#6f321b80');rect(X-7,Y-1.9,14,3.8,'#fffef6');
 // plate, chalk lines and running lane
 for(let f of [-1,1]){
  line(X+f*11,C-11,X+f*455,C-455,chalk,2.5);
  c.save();c.translate(X,C);c.rotate(f*H);
  if(f===1)line(9,-104,9,-202,'#fffceded',1.45);
  poly([[f*57,-220],[f*41,-220],[f*41,-158],[f*57,-158]],'#fefbeccc',1.8);
  c.restore();
 }
 for(let f of [-1,1]){
  const x=X+(f===1?6.8:-20.8);
  rect(x,C-11,14,24,'#b9653c59');shade(x+7,C,12,'#86412689');
  rect(x+3,C-8,6,4,'#773d223b');rect(x+3,C+4,6,4,'#753c203f');
  // The path to the plate cuts through the batters' boxes.
  c.beginPath();c.rect(x,C-11,14,24);stroke('#fffcdfd9',1.4);
 }
 poly([[X-6,C+14],[X-6,C+24],[X+6,C+24],[X+6,C+14]],'#fffce69e',1.3);
 poly([[X-4.5,C-3],[X+4.5,C-3],[X+4.5,C+1],[X,C+5],[X-4.5,C+1]],'#fffff6');
 for(let [x,y] of [[267,427],[557,427],[412,282]]){
  c.save();c.translate(x,y);c.rotate(H);
  rect(-3.2,-5,10.1,10,'#64361962');rect(-4.2,-5,10.1,10,'#7e442964');
  rect(-5,-5,10,10,'#eee4d7');rect(-4.8,-4.65,8.6,9.3,'#fffef4');c.restore();
 }
 // Very fine grass grain and infield dust.
 const img=c.getImageData(0,0,w*D,h*D),p=img.data;
 for(let y=0;y<h*D;y++)for(let x=0;x<w*D;x++){
  let i=4*(y*w*D+x), green=p[i+1]>p[i], k=(rnd()+rnd()+rnd()-1.5)*(green?16:12),m=(rnd()-.5)*6;
  p[i]+=k+m;p[i+1]+=k;p[i+2]+=k-m;
 }
 c.resetTransform();c.putImageData(img,0,0);
 return canvas;
}

})();

;
// pitchView
const pitchView=(()=>{
'use strict'

const W=824,H=640,clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v)),ss=v=>clamp(v)**2*(3-2*clamp(v)),PI=Math.PI
const grad=(c,x,y,X,Y,...stops)=>{
 const g=c.createLinearGradient(x,y,X,Y);stops.forEach((s,i)=>typeof s==='string'?g.addColorStop(i/(stops.length-1),s):g.addColorStop(...s));return g
}
const d=(c,path,f,s,w=1)=>{const p=typeof path==='string'?new Path2D(path):path;if(f){c.fillStyle=f;c.fill(p)}if(s){c.strokeStyle=s;c.lineWidth=w;c.stroke(p)}}
const oval=(c,x,y,rx,ry,f,s,w)=>{const p=new Path2D();p.ellipse(x,y,rx,ry,0,0,Math.PI*2);d(c,p,f,s,w)}
const circle=(c,x,y,r,...rest)=>oval(c,x,y,r,r,...rest)
const rect=(c,x,y,w,h,f)=>{c.fillStyle=f;c.fillRect(x,y,w,h)}
const gold='#FDBF51',ice='#61AEE1'
const makeBG=()=>{
 let seed=45;const r=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 const bg=createCanvas(W*2,H*2);const c=bg.getContext('2d');c.scale(2,2)
 rect(c,0,0,W,H,grad(c,0,0,0,154,'#65B6E7','#9AD6F1','#F8F4DF'))
 // Distant summer sky
 for(const [x,y,scale] of [[600,42,.95],[73,27,.72],[302,71,.49],[739,93,.61]]){
  c.save();c.translate(x,y);c.scale(scale,scale);d(c,'M-118 8 Q-109 5 -97 5 L-75 5 Q-72 -3 -66 -4 Q-51 -11 -41 -8 C-34 -29 -13 -29 0 -24 Q13 -22 16 -10 Q27 -15 36 -8 Q46 -15 54 -6 Q71 -8 79 0 L112 2 L165 6Z',grad(c,0,-30,0,8,'#ffffffce','#ffffff3c'));c.restore()
 }
 d(c,'M0 85L56 88L180 62L223 70L286 80L335 69L393 88L479 80L535 72L600 89L690 76L737 69L824 72V120H0Z','#7EAAC0')
 for(let layer=0;layer<2;layer++){
  for(let x=-12;x<850;x+=4+r()*4){
    const y=93+layer*5+9*Math.sin(.028*x)+4*Math.cos(.077*x)+r()*6;let rad=7+8*r()
    circle(c,x,y,rad,layer?'#3b7278':'#538594');rect(c,x-6,y,12,42,layer?'#3b7278':'#538594')
  }
 }
 for(const [x,y,scale] of [[90,39,1.15],[557,58,.78],[760,33,1.10]]){
  c.save();c.translate(x,y);c.scale(scale,scale)
  d(c,'M-1 0L-2.4 115H3L1 0Z','#587584')
  rect(c,-22,-4,44,14,'#5b7685')
  for(let j=0;j<8;j++)for(let k=0;k<2;k++){
   circle(c,-18.65+j*5.3,-.6+6.1*k,2.1,'#cee5e9')
   circle(c,-19+j*5.3,-1+6.1*k,1.58,'#F6F8EA')
  }
  c.restore()
 }
 // A dark outfield wall and gold home-run rail
 rect(c,0,118,W,522,grad(c,0,137,0,467,'#62A34A','#63A33B','#2E783F'))
 const groundY=x=>129+(x-320)**2*.000105;
 c.beginPath();c.moveTo(-40,0);for(let x=-40;x<865;x+=4)c.lineTo(x,groundY(x));c.lineTo(880,0);c.closePath();c.save();c.clip()
 let path='';for(let x=-8;x<=836;x+=2)path+=(x===-8?'M':'L')+x+' '+(groundY(x)-22)
 d(c,path+' V207 H-8Z',grad(c,0,109,0,154,'#20456A','#153452','#11334E'))
 for(let x=-10;x<880;x+=19+Math.abs(320-x)*.064){
  rect(c,x,groundY(x)-22,1,26,'#0A2C4788');rect(c,x+1,groundY(x)-22,.9,26,'#44607A66')
 }
 d(c,path,null,'#e9b139',3)
 c.restore()
 // Perspective mowing pattern
 c.save();c.beginPath();c.moveTo(-10,670);for(let x=-10;x<840;x+=4)c.lineTo(x,groundY(x));c.lineTo(840,670);c.closePath();c.clip()
 for(let k=-18;k<=18;k+=2){const a=240+k*194,b=a+194;d(c,'M216 74L'+a+' 605L'+b+' 605Z','#D7EA801C')}
 for(let i=0;i<10;i++){let a=81+52*Math.pow(1.37,i);rect(c,0,a,W,a*.04+1,'#f5ff750b')}
 c.restore()
 // Perimeter clay path and infield grass
 const dirt=grad(c,0,160,0,640,'#c58854','#c37847','#c67f53','#b56d40')
 d(c,'M-35 220Q70 159 258 155Q548 151 850 260L840 302Q547 209 266 190Q91 213 -10 258Z',dirt)
 d(c,'M-20 223Q200 68 829 252',null,'#ad71451a',1.2)
 d(c,'M-14 218Q104 148 292 155Q533 156 859 260',null,'#f3c78344',2.2)
 d(c,'M232 175L258 172L284 175L259 180Z','#734326AA')
 d(c,'M233 173L257 170L282 173L259 177Z','#F5F2DE')
 // home plate cutout
 d(c,'M-28 500C79 345 232 300 433 300Q674 300 854 449L850 680H-12Z',dirt)
 d(c,'M0 460L16 419L271 526L268 549ZM631 519L838 415V453L635 534Z','#b97140')
 // Pitcher's mound, worn foot marks and pitching rubber
 oval(c,314,244,108,14,'#285b3277')
 oval(c,314,241,109,15,dirt)
 d(c,'M226 233Q309 219 396 233Q318 223 226 233Z','#e8bb8277')
 oval(c,321,244,36,4.6,'#8A493C44')
 rect(c,296,237,38,3,'#EFE6CD')
 // Turf and clay fleck detail in perspective
 for(let i=0;i<23000;i++){
  let x=r()*W,y=147+r()*493, t=(y-106)/520
  rect(c,x,y,.4+r()*3.9*t,.4+r()*.9*t,r()<.47?'#FFF5CF1C':'#371E1A18')
 }
 // Chalk boxes and foul lines
 for(const s of [-1,1]){
  c.save();c.translate(441,0);c.scale(s,1)
  const chalk='#FFF2D7EB'
  d(c,'M93 526L500 398',null,chalK(),7)
  d(c,'M121 663L88 429L357 429L524 675',null,chalK(),6.8)
  for(let j=0;j<250;j++){
   let x=88+r()*349;rect(c,x,526-(x-93)*.315+(r()-.5)*9,3,r()+.6,'#7137182b')
  }
  function chalK(){return chalk}
  c.restore()
 }
 // Home plate
 d(c,'M357 533L525 533L532 559L441 600L350 559Z','#5B361FBF','#9E633D',4)
 d(c,'M358 531L524 531L530 556L441 593L352 556Z',grad(c,0,531,0,593,'#F4E9CF','#F4EDDA','#DFCEAA'),'#FFFCED',2.4)
 for(let i=0;i<350;i++){let x=361+r()*158,y=533+r()*54;if(y<590-Math.abs(x-441)*.45)rect(c,x,y,.5+r()*3,.6,'#6D4C343D')}
 const shade=c.createRadialGradient(415,324,205,415,320,515)
 shade.addColorStop(0,'#101D2D00');shade.addColorStop(1,'#16203747')
 rect(c,0,0,W,H,shade)
 return bg
}
function marker(c,x,y,r,n,f,ring){
 const ink=[1,3,5].reduce((v,k,i)=>v+[.2126,.7152,.0722][i]*(parseInt(f.slice(k,k+2),16)/255)**2.2,0)>.18?'#061323':'#fff';
 c.save();c.translate(x,y)
 oval(c,5,r*.97,r*.98,r*.20,'#101E3255');oval(c,3,r*.97,r*.7,r*.12,'#07192766')
 c.shadowColor='#18223866';c.shadowBlur=6;c.shadowOffsetY=4
 circle(c,0,0,r+2,'#fdfdfd');c.shadowColor='transparent'
 circle(c,0,0,r,f,ring,3)
 circle(c,0,0,r-4,null,'#FFFFFF33',1.2)
 c.fillStyle=ink;c.textAlign='center';c.textBaseline='middle';c.font='900 '+r*1.1+'px "Arial Black"';c.fillText(''+n,0,-r*.035);c.restore()
}
// Build each team's bat once at double resolution. The tape and rings
// follow the hitting side throughout the swing and follow-through.
const batsBySide=Object.create(null);
function shade(color,factor,white=0){
 const rgb=parseInt(color.slice(1),16)
 return 'rgb('+[16,8,0].map(n=>Math.round(((rgb>>n)&255)*factor*(1-white)+255*white)).join(',')+')'
}
function batArt(home,soft,band){
 const key=[home,soft,band].join();
 if(batsBySide[key])return batsBySide[key];
 const skin=createCanvas(1360,148),c=skin.getContext('2d');
 c.scale(2,2);c.translate(11,37);
 const trim=home?'#77d9ff':'#ffce57';
 const colors=[shade(band,.42),shade(band,.80),shade(band,1,.24),band,shade(band,.77),shade(band,.38)];
 const body=soft?
  'M8 -10.3L247 -10.3Q264 -10.3 291 -14L389 -24Q410 -26 434 -26.5H645Q655 -26.5 655 -20V20Q655 26.5 645 26.5H434Q410 26 389 24L291 14Q264 10.3 247 10.3L8 10.3Z':
  'M6 -11Q43 -9 122 -9.8C265 -10.1 323 -12.5 410 -21.7C481 -28.4 573 -28.5 632 -27.5Q653 -27 654 -15Q656 0 654 15Q653 27 632 27.5C573 28.5 481 28.4 410 21.7C323 12.5 265 10.1 122 9.8Q43 9 6 11Z';
 c.save();c.clip(new Path2D(body));
 // A simple cylindrical finish with a fine grain on the maple barrel.
 const finish=soft?['#212f46','#70859b','#e5edf4','#c3d6e5','#87a2b8','#3a536b','#1a283c']:
 ['#6a391e','#b87541','#f3c98e','#f9d89c','#df9e59','#a86030','#673419'];
 rect(c,0,-30,660,60,grad(c,0,-28,0,28,...finish));
 if(!soft){
  for(let i=0;i<27;i++){
   const y=-28+2.12*i,delta=Math.sin(i*11.38)*3.1;
   d(c,'M128 '+y*.33+' Q284 '+y*.25+' 416 '+y*.87+' C490 '+(y+delta)+' 580 '+(y-delta*.52)+' 658 '+(y+delta*.5),null,i%4===0?'#ffedd375':'#7b431833',.55+(i%3)*.26)
  }
  for(const y of [-15,-6,12]){
   d(c,'M390 '+y+'q38 -6 89 0t96 0q-55 9 -102 2t-83 -2',null,'#77390022',1)
  }
  d(c,'M633 -27 Q646 -13 643 10T632 28',null,'#622f1340',1.2)
 }else{
  rect(c,245,-24,29,48,'#162639');
  rect(c,256,-24,5,48,trim);
  rect(c,642,-30,15,60,'#19263b');
  rect(c,637,-30,5,60,trim)
 }
 // The thin band meets the barrel at an angle.
 c.save();c.transform(1,0,-.26,1,0,0);
 const mark=soft?411:367;
 rect(c,mark,-32,soft?48:15,64,band);
 rect(c,mark+4,-32,3,64,trim);
 rect(c,mark-9,-32,4,64,band);
 if(soft)rect(c,mark+39,-32,5,64,trim);
 c.restore();
 d(c,'M265 -4Q368 -5 470 -11L615 -11Q649 -11 645 -8L472 -6Q357 -4 265 -4','#fffce948');
 rect(c,255,-31,403,62,grad(c,0,-27,0,27,'#00091730','#fffde827','#fffef100','#1b0d2140'));
 c.restore();d(c,body,null,soft?'#243342':'#6b3f25',1.25);
 // Overlapping, diagonally wound tape with a high-contrast finishing band.
 const grip='M3 -15Q24 -12 45 -12L233 -12Q238 -12 238 -9V9Q238 12 233 12L45 12Q24 12 3 15Z';
 d(c,grip,grad(c,0,-13,0,13,...colors),home?'#051f4b':'#311556',1.5);
 c.save();c.clip(new Path2D(grip));
 for(let i=12;i<220;i+=17){
  d(c,'M'+i+' -14q7 13 16 28',null,'#06112899',2.9);
  d(c,'M'+(i+2)+' -14q7 13 16 28',null,'#ffffff55',1.4);
  for(let j=-6;j<=7;j+=6)circle(c,i+15+j*.54,j,.88,'#07112b90')
 }
 rect(c,214,-14,25,28,band);rect(c,218,-14,12,28,trim);rect(c,233,-14,2,28,'#f8fbff');
 rect(c,3,-14,239,28,grad(c,0,-13,0,13,'#00123226','#ffffff48','#ffffff00','#030c2c55'));
 c.restore();
 const knob='M-4 -14Q-3 -21 3 -21H11Q16 -21 17 -14L17 14Q16 21 11 21H3Q-3 21 -4 14Z';
 d(c,knob,grad(c,0,-21,0,21,...colors),'#111a37',1.7);
 d(c,'M10 -19L10 19',null,trim,3.7);
 batsBySide[key]=skin;return skin
}
function drawBat(c,p,home,soft,band){
 const load=ss((p-.32)/.4),s=ss((p-.73)/.27),follow=ss((p-1)/.24);
 const x=158-66*load-89*s+102*follow,y=606+40*load-69*s-22*follow;
 const tx=70-264*load+823*s-128*follow,ty=145-146*load+466*s+274*Math.sin(PI*s)-210*follow;
 const length=Math.hypot(tx-x,ty-y);
 c.save();c.translate(x,y);c.rotate(Math.atan2(ty-y,tx-x));
 c.scale(length/655,1-.18*Math.sin(PI*s));
 c.shadowColor='#08112059';c.shadowBlur=9;c.shadowOffsetY=6;c.shadowOffsetX=3;
 c.drawImage(batArt(home,soft,band),-11,-37,680,74);
 c.restore()
}
function drawBall(c,x,y,r,p,soft){
 c.save();c.translate(x,y);c.scale(r,r);c.rotate(7*p+.6)
 c.shadowColor='#30180377';c.shadowOffsetY=3;c.shadowBlur=3;circle(c,0,0,1,soft?'#effc35':'#fffef6');c.shadowColor='transparent'
 for(let side of [-1,1]){c.save();c.scale(side,1);d(c,'M.60 -.80Q.07 0 .60 .80',null,'#ae2227',.046)
 for(let k=-5;k<=5;k++){let h=.136*k,xx=.335+.414*h*h;d(c,'M'+(xx-.08)+' '+(h+.04)+'l.08 -.07 .08 .07',null,'#c63a34',.036)}
 c.restore()}
 c.rotate(-7*p-.6);let sh=c.createRadialGradient(-.27,-.45,.30,-.28,-.36,1.3);sh.addColorStop(0,'#FFFFFF04');sh.addColorStop(.49,'#EFD9B41A');sh.addColorStop(.78,'#857C7945');sh.addColorStop(1,'#333341B8');circle(c,0,0,1,sh,'#47281A62',.032);c.restore()
}
return function(c,{colors:[blue,purp],pitcher,p=0,selected=false,batting=false,runners=[],soft=false,x=505,y=473,kind=1,swing=true,hit=false}={}){
 if(!surfaces.pitch)surfaces.pitch=makeBG()

 c.save();c.beginPath();c.rect(0,0,W,H);c.clip();c.drawImage(surfaces.pitch,0,0,W,H)
 c.lineCap='round';c.lineJoin='round'
 for(const [i,q] of runners.entries())if(q)marker(c,[678,232,35][i],[228,153,207][i],19,q,batting?blue:purp,batting?ice:gold)
 let sx=344,sy=soft?238:200;
 let ax=sx+(x-sx)*(kind===1?-.12:.34),ay=sy+(y-sy)*(kind===1?.06:.31);
 let bx=sx+(x-sx)*(kind===1?.36:.75),by=sy+(y-sy)*(kind===2?.28:kind===0?.71:soft?.54:.38);
 let X=Math.round((x-377)/64)*64+345,Y=Math.round((y-313)/80)*80+273;
 let trail='M'+sx+' '+sy+' C'+ax+' '+ay+' '+bx+' '+by+' '+x+' '+y;

 let wind=ss(p/.24)-ss((p-.24)/.35)
 marker(c,314-5*wind+ss(p/.3)*5,208-6*wind,31,pitcher,batting?purp:blue,batting?gold:ice)
 c.save();c.globalAlpha=1-.64*ss((p-.73)/.28)
 c.shadowColor='#43291a70'; c.shadowBlur=7
 rect(c,345,273,192,240,'#301c280E')
 if(selected){rect(c,X,Y,64,80,'#FFB52D40');d(c,'M'+X+' '+Y+'h64v80h-64Z',null,'#FFCF59',2.5)}
 d(c,'M409 273V513M473 273V513M345 353H537M345 433H537',null,'#FFFFFF9A',1.5)
 d(c,'M345 273H537V513H345Z',null,'#FFF',2.5)
 c.shadowColor='transparent'
 if(selected){
  c.lineWidth=2.5;c.setLineDash([6,7]);d(c,trail,null,'#FFDD74D5',2.5);c.setLineDash([])
  c.shadowColor='#30190580';c.shadowBlur=4;circle(c,x,y,17,'#ffd3484a','#FFE166',3)
  d(c,'M'+x+' '+(y-22)+'v10m0 24v10m-22 -22h10m24 0h10',null,'#FFFCC7',2)
  circle(c,x,y,4,'#FFE16D')
 }
 c.restore()
 c.save();if(swing){c.translate((x-505)*ss((p-.68)/.32),(y-473+(hit?0:-64))*ss((p-.68)/.32));drawBat(c,hit?p:p*1.08,batting,soft,batting?blue:purp)}else drawBat(c,0,batting,soft,batting?blue:purp);c.restore()
 if(p>0 && (hit||p<1.15)){
 const path=pp=>{let t=clamp(pp)/(2.15-1.15*clamp(pp)),u=1-t,fly=Math.max(0,pp-1)
 return [sx*u*u*u+3*ax*u*u*t+3*bx*u*t*t+x*t*t*t+(hit?323:0)*fly,sy*u*u*u+3*ay*u*u*t+3*by*u*t*t+y*t*t*t+(hit?-1136:1600)*fly,6.9+t*11+(hit?-53:190)*fly]}
 let [uX,uY,r]=path(p)
 if(p<.994 || p>1.025){
 let last=path(Math.max(.001,p-.08));d(c,'M'+last[0]+' '+last[1]+'L'+uX+' '+uY,null,grad(c,last[0],last[1],uX,uY,'#FFFEF300','#FFE6BFA0'),r)
 }
 drawBall(c,uX,uY,r,p,soft)
 }
 c.restore()
}

})();

;
// diamond
(function(){
'use strict';
register('baseball',function(G,variant){
 const {marker,ball,arrow,line,circle,rect,label,mix,clamp,lerp,ease,rand,pick,sky,gold,mint}=G;
 const soft=variant==='softball',regulation=soft?7:9,accent=soft?'#e9ff47':'#fff';
 const colors=[G.color(true),G.color(false)],home=G.home,plan=G.plan;
 // Slots P, C, 1B, 2B, 3B, SS, LF, CF, RF are the managed defensive
 // lineup. Softball bats the pitcher ninth. Baseball uses a separate DH.
 const teams=[true,false].map(ours=>{
  const players=G.lineup(ours),reserves=G.bench(ours);
  const use=ours&&plan;
  const rotation=ours?(G.rotation||[]):[];
  const available=reserves.filter(p=>!(use&&use.direction==='less'&&p.id===use.reserveId)&&
   !rotation.some(r=>r.index!==0&&r.sub===p));
  const preferred=use&&use.direction==='more'&&available.find(p=>p.id===use.reserveId);
  const dh=soft?null:preferred&&preferred.position!=='P'?preferred:available.find(p=>p.position!=='P');
  const relief=rotation.find(r=>r.index===0)?.sub||
   (preferred&&preferred.position==='P'?preferred:available.find(p=>p.position==='P'));
  const backup=soft&&preferred&&preferred.position!=='P'&&
   !players.some(p=>p.id===use.starterId&&p.workload===3)?preferred:null;
  if(dh)players.push(dh);
  const moundPlan=use&&use.starterId===players[0].id;
  const level=players[0].workload;
  const relieveAt=level===1?(soft?2:3):level===3?regulation-1:
   Math.ceil(regulation*.61)+(moundPlan?(use.direction==='more'?-1:use.direction==='less'?1:0):0);
  // Batting order belongs to slots. A replacement inherits exactly the
  // same turn, even in extras. The DH cannot also serve as a reserve.
  const sequence=[1,2,3,4,5,6,7,8,dh?9:0];
  const first=i=>i!==0&&players[i].workload===3;
  sequence.sort((a,b)=>Number(first(b))-Number(first(a)));
  return {players,dh,relief,backup,relieveAt,sequence,rotation,
   limit:level===1?(soft?29:40):level===3?(soft?94:110):null,count:0};
 });
 const batting=()=>teams[bat?0:1],defense=()=>teams[bat?1:0],bottom=()=>bat===home;
 const order=()=>batting().sequence.map(i=>batting().players[i]);
 const byNumber=n=>order().find(p=>p.number===n);
 const field=i=>defense().players[i],pitcher=()=>field(0);
 const slot=[0,0],lines=[[],[]],hits=[0,0],errors=[0,0];
 const detail=G.details;
 Object.assign(detail,{regulationInnings:regulation,designatedHitter:!soft,lineScore:{home:lines[+!home],away:lines[+home]}});
 let inning=1,us=0,them=0,bat=!home,outs=0,B=0,S=0,r=[0,0,0];
 let batter,nums,aim=null,consecutive=0,prev=-1,loc=-1;
 let missed=0,unearned=new Set(),inherited=new Map();
 function startHalf(){
  const fielders=defense(),previous=fielders.players.slice();
  const replacements=[];
  function replace(index,sub){
   const old=fielders.players[index];
   fielders.players[index]=sub;
   replacements.push('#'+sub.number+' replaces #'+old.number+' at '+sub.position+'.')
  }
  if(inning===fielders.relieveAt+1&&fielders.relief&&fielders.relief!==previous[0])replace(0,fielders.relief);
  if(inning===(soft?4:5))for(const {index,sub} of fielders.rotation){
   if(index!==0)replace(index,sub);
  }
  if(inning===5&&fielders.backup){
   const i=previous.findIndex(p=>p.id===plan.starterId);
   if(i>0&&previous[i].position===fielders.backup.position)replace(i,fielders.backup)
  }
  fielders.players.forEach(p=>G.stat(p,{}));
  missed=0;unearned.clear();inherited.clear();
  detail.innings=inning;
  lines[bat?0:1][inning-1]=0;
  nums=fielders.players.map(p=>p.number);
  batter=order()[slot[+bat]%9].number;
  return replacements.join(' ')
 }
 const walkoff=()=>bottom()&&inning>=regulation&&(bat?us>them:them>us);
 const ordinal=n=>n+((n%100>=11&&n%100<=13)?'th':(['th','st','nd','rd'][n%10]||'th'));
 const names=['first','second','third','home'],D=[[557,427],[412,282],[267,427],[412,572]],H=D[3];
 const pitches=soft?['Fastball inside','Rise ball','Low changeup']:['Fastball inside','Slider away','Low changeup'];
 const swings=['Swing for contact','Swing for power','Take the pitch'];
 const tips=['A quick pitch near the hands. A miss can drift over the plate.',soft?'Attack high. Try to get a swing underneath it.':'Bend it away from the bat. They may let it go for a ball.','Slow it down to draw an early swing. It may dip too low.'];
 const bats=['Short swing. Easier to connect, less distance.','Drive it deep. More misses and fly outs.','Let it pass. An outside pitch helps, a strike hurts.'];
 const zones=[[377,393],soft?[505,313]:[505,473],[441,473]];
 function score(role=bat?'You bat':'You pitch',phase=(bottom()?'Bottom ':'Top ')+inning,detail=outs+' out'+(outs===1?'':'s')+'  /  '+B+'–'+S+' count'){G.score(us,them,phase,detail,role,{hits:hits.slice(),errors:errors.slice()})}
 function who(){return G.name(bat)}
 function number(){return pitcher().number}
 function plate(result){
  const hitter=byNumber(batter),batStats={plateAppearances:1},pitchStats={battersFaced:1};
  if(result==='walk'){batStats.walks=1;pitchStats.walksAllowed=1}
  else batStats.ab=1;
  if(result==='strike'){batStats.battingStrikeouts=1;pitchStats.strikeouts=1}
  if(result==='hit'||result==='homer'){batStats.hits=1;pitchStats.hitsAllowed=1;hits[hitterSide()]++}
  if(result==='homer')batStats.hr=1;
  G.stat(hitter,batStats);G.stat(pitcher(),pitchStats)
 }
 function scoreRun(id,rbi=true,error=false){
  const unearnedRun=error||outs+missed>=3||unearned.has(id);
  if(bat)us++;else them++;
  lines[hitterSide()][inning-1]++;
  G.stat(byNumber(id),{runs:1});
  if(rbi)G.stat(byNumber(batter),{rbi:1});
  G.stat(inherited.get(id)||pitcher(),unearnedRun?{unearnedRuns:1}:{earnedRuns:1})
 }
 function bases(){let a=names.slice(0,3).filter((v,i)=>r[i]);return !a.length?'Bases empty':a.length===3?'Bases loaded':(a.length===1?'Runner on ':'Runners on ')+a.join(' and ')}
 function box(c,txt,x,y,color='#fff',size=16){
  c.save();c.font='700 '+size+'px Arial';let w=c.measureText(txt).width+32;rect(c,x-w/2,y-18,w,36,'#06182eea',7);label(c,txt,x,y+1,size,color);c.restore()
 }
 function baseHUD(c,balls=B,strikes=S){
  rect(c,20,19,254,106,'#071a31f5',10);
  for(let i=0;i<3;i++){c.save();c.translate(65+22*(1-i),83-(i===1?22:0));c.rotate(Math.PI/4);rect(c,-9,-9,18,18,r[i]?gold:'#314b68',1,r[i]?gold:'#9cb6ce',1.5);c.restore()}
  const counts=[balls,strikes,outs],keys=['BALLS','STRIKES','OUTS'],colors=[sky,gold,'#fff'];
  for(let i=0;i<3;i++){
   label(c,keys[i],121,44+i*29,15,colors[i],'left',800);
   for(let j=0;j<(i===1?2:3);j++)circle(c,206+22*j,43+29*i,7,j<counts[i]?colors[i]:'#344962',j<counts[i]?colors[i]:'#6e87a2',1)
  }
 }
 function icon(c,n,def=false){
  if(def){
   const pts=[[57,31],[38,12],[19,31],[38,50]];
   pts.forEach((p,i)=>line(c,...p,...pts[(i+1)%4],'#698eab',2));
   arrow(c,66,4,...pts[n%4],gold,3);circle(c,...pts[n%4],4,'#fff')
  }else if(!bat){
   for(let i=0;i<4;i++){line(c,17+14*i,9,17+14*i,54,'#658bab',1.1);line(c,17,9+15*i,59,9+15*i,'#658bab',1.1)}
   let x=38+(target(n)[0]-441)/64*14,y=31.5+(target(n)[1]-393)/80*15;
   c.beginPath();c.moveTo(34,2);c.quadraticCurveTo(n===1?25:40,n===2?7:24,x,y);c.strokeStyle=gold;c.lineWidth=2.8;c.stroke();circle(c,x,y,5,accent)
  }else{
   c.beginPath();c.moveTo(19,15);c.lineTo(57,15);c.lineTo(57,36);c.lineTo(38,50);c.lineTo(19,36);c.closePath();c.strokeStyle='#7898bb';c.lineWidth=1.8;c.stroke();
   if(n===2){line(c,17,24,59,24,gold,3);circle(c,37,36,5,'#fff')}
   else{arrow(c,31,44,n?60:39,6,gold,3.6);line(c,13,40,55,30,'#deb77b',5);circle(c,n?50:38,21,5,'#fff')}
  }
 }
 function target(i){return aim||zones[i]}
 function location(){
  if(!aim)return '';
  const [x,y]=aim;
  const row=y===313?'high':y===473?'low':'middle';
  const column=x===377?'inside':x===505?'away':'center';
  return row+' '+column
 }
 function view(c,hover){
  const i=hover===-1?0:hover;
  const [x,y]=target(i);
  pitchView(c,{colors,pitcher:number(),batting:bat,soft,runners:r,selected:!bat&&(hover>=0||!!aim),x,y,kind:i});
  baseHUD(c);
  if(!bat)box(c,aim?'Custom target  •  Click again to reset':'Optional  /  Click a square to aim',617,58,aim?gold:'#fff',16);
  else if(hover>=0)box(c,['Watch the center of the zone','Look for a pitch you can drive','Hold your swing'][i],562,62,gold,18);
  box(c,who()+'  /  #'+batter+' batting',683,596,bat?'#91ddff':'#ffcf69',17)
 }
 // One set of rates for the simulator and the pre-call comparison.
 const rateText=p=>(100*clamp(p)).toFixed(1).replace(/\.0$/,'')+'%';
 // Build one matchup at the plate. Strikeout rates model contact, batting
 // average models hits, and HR/H allocates carry within those hits.
 // Each rate uses actual opportunities with prior counts for small samples.
 let matchup;
 const limit=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));
 const form=(p,i)=>p?.form?.[i]||0;
 function matchupForPitch(){
  const arm=pitcher(),hitter=byNumber(batter);
  const k=G.rate(arm,'strikeouts','outs',.285,75);
  const discipline=G.rate(hitter,'battingStrikeouts','plateAppearances',.205,65);
  const walks=G.rate(arm,'walksAllowed','battersFaced',.085,100);
  const patience=G.rate(hitter,'walks','ab',.105,75);
  const hitRate=G.rate(hitter,'hits','ab',.265,70);
  const allowed=G.rate(arm,'hitsAllowed','battersFaced',.214,90);
  const power=G.rate(hitter,'hr','hits',.085,23)+.064*form(hitter,1);
  const pressure=limit((hitRate-.265)*.82+(allowed-.214)*.62,-.10,.10)+.042*form(hitter,0)-.027*form(arm,2);
  const command=limit((walks-.085)*1.48,-.075,.075)-.021*form(arm,2);
  const touch=limit((.285-k)*.58+(.205-discipline)*.44,-.105,.105)+.028*form(hitter,0)-.041*form(arm,2);
  const gloves=defense().players.map(p=>{
   const f=p.stats||{};
   const handling=1-.36*form(p,3)-.27*form(p,5);
   if(!Number.isFinite(f.errors)||!Number.isFinite(f.putouts)||!Number.isFinite(f.fieldingAssists))return handling;
   const baseline=p.position==='IF'?.034:.020;
   return limit((f.errors+baseline*70)/(f.errors+f.putouts+f.fieldingAssists+70)/baseline,.45,1.7)*handling
  });
  return {power,pressure,touch,command,patience,gloves}
 }
 const outsideRate=(kind,xy)=>limit((bat?.39:xy[0]===441&&xy[1]===393?.035:[.23,.37,.445][kind])+matchup.command,.01,.57);
 // A rise ball stays in the hard group. A baseball slider changes
 // speed and shape. Each pitch keeps its normal target and movement.
 const groups=soft?[[0,1],[2]]:[[0],[1,2]];
 const speed=i=>+(i>(soft?1:0));
 const timing=(kind,read)=>!G.tactics||bat?0:speed(kind)===read?1:-1;
 const swingRate=(i,outside,strikes=S,read)=>{
  if(bat&&i===2)return 0;
  if(!outside)return bat?1:strikes===2?.92:.75;
  // A check swing on a clear miss leaves the pitch a ball.
  const chase=bat?(i===0?.45:.77):.27;
  return limit(chase-(matchup.patience-.105)*1.45-.11*timing(i,read),.09,.95)
 }
 const touchRate=(i,kind,repeated,outside,center,read)=>clamp(
  (bat?(i===0?.885:.655):.67+(kind===0?.08:0)+(repeated?.13:0))-
  (outside?.36:0)+(center&&!outside?.12:0)+matchup.touch+
  timing(kind,read)*(soft&&kind===2?.21:.175));
 const foulRate=n=>n<3?(bat?.18:.16):0;
 const loftRate=deep=>deep?.59:.245,catchRate=deep=>limit((deep?.665:.795)-matchup.pressure,.5,.92);
 const homeRate=()=>limit(.37+(matchup.power-.085)*1.9,.12,.64);
 const fieldedRate=deep=>limit((deep?.595:.68)-matchup.pressure,.36,.88);
 const carryRate=(i,kind,repeat,read)=>{
  if(bat)return i===1?1:.135;
  if(!G.tactics)return repeat||kind===0?1:.135;
  return clamp((speed(kind)?.35:.48)+(repeat?.16:0)+timing(kind,read)*.26)
 };
 const fieldSpot=(f,loft)=>{
   const dest=[[182,193],[435,124],[645,196]][f-6].slice();
   if(!loft)dest[1]+=35;
   return dest;
 };
 function directRate(distance,deep,loft){
  const edge=(distance-290)/460+(deep?.14:-.02)+(loft?.08:0);
  return Math.max(.16,Math.min(.88,.59-edge*.63+(soft?.035:0)));
 }
 const secondOut=.83,tagDelay=.38,tagRange=.90,plateTime=.81;
 const stopAtSecond=()=>outs<2?0:Math.min(secondOut,clamp((plateTime-tagDelay)/tagRange));
 // A ground force at second always originates at shortstop. Other
 // grounders split evenly between second and short. Fly balls are
 // distributed left / center / right with weights 1 / 1 / 2.
 function errorRates(deep,occupied){
  const middle=(occupied&3)===1?[5]:[3,5];
  let gloves=0,throws=0;
  for(const i of middle){
   const bobble=groundRisk(deep,i);
   gloves+=bobble/middle.length;
   throws+=(1-bobble)*throwRisk(occupied,i)/middle.length
  }
  const fly=(dropRisk(deep,6)+dropRisk(deep,7)+2*dropRisk(deep,8))/4;
  const ground=(1-loftRate(deep))*fieldedRate(deep);
  return [loftRate(deep)*catchRate(deep)*fly+ground*gloves,ground*throws]
 }
 const baseMask=()=>r.reduce((mask,id,k)=>mask|(id?1<<k:0),0);
 const battingPitches=[0,0,1,2];
 const battingTargets=[...zones,[441,393]];
 function pitchRates(i,n,balls=B,strikes=S,occupied=baseMask(),read){
  if(!bat&&G.tactics&&read==null){
   const p=G.tactics.rate();
   const a=pitchRates(i,n,balls,strikes,occupied,0),b=pitchRates(i,n,balls,strikes,occupied,1);
   for(const k of Object.keys(a))a[k]=p*a[k]+(1-p)*b[k];
   return a
  }
  const xy=target(i),center=xy[0]===441&&xy[1]===393;
  const repeat=!bat&&prev===i&&loc===xy.join();
  const outside=outsideRate(i,xy),carry=carryRate(i,i,repeat,read);
  let ball=0,strike=0,foul=0,hit=0,home=0,fieldError=0,badThrow=0,wild=0,passed=0,strayStrike=0;
  for(const miss of [false,true]){
   const p=miss?outside:1-outside;
   const swing=swingRate(i,miss,strikes,read);
   const touch=middle=>touchRate(i,i,repeat,miss,middle,read);
   // Three of the four opposing targets are off-center. The two fastball
   // entries give that pitch twice the weight of each other pitch.
   const contact=swing*(bat?mix(touch(false),touch(true),1/battingTargets.length):touch(center));
   const fair=contact*(1-foulRate(n));
   const strikeMass=p*(swing-contact+(miss?0:1-swing)),ballMass=p*(miss?1-swing:0);
   ball+=ballMass;
   strike+=strikeMass;
   foul+=p*contact*foulRate(n);
   for(const deep of [true,false]){
    const mass=p*fair*(deep?carry:1-carry);
    if(!mass)continue;
    const errors=errorRates(deep,occupied);
    fieldError+=mass*errors[0];badThrow+=mass*errors[1];
    hit+=mass*(1-loftRate(deep)*catchRate(deep)-(1-loftRate(deep))*fieldedRate(deep));
    if(deep)home+=mass*loftRate(deep)*(1-catchRate(deep))*homeRate()
   }
   if(occupied){
    const missKind=bat?battingPitches:[i];
    for(const pitch of missKind){
     const lostStrike=strikeMass/missKind.length*looseRisk(pitch,miss,true,balls,strikes,true);
     const loose=lostStrike+ballMass/missKind.length*looseRisk(pitch,miss,false,balls,strikes,true);
     strayStrike+=lostStrike;
     if(miss)wild+=loose;else passed+=loose
    }
   }
  }
  return {ball,strike,foul,hit,home,miscue:fieldError+badThrow,fieldError,badThrow,wild,passed,strayStrike}
 }
 // A hit or a walk puts the batter on safely, before any extra-base attempt.
 function reachForecast(){
  const memo=new Map();
  function reach(i,b,s,n,occupied,need){
   if(b===4)return 1;if(s===3)return 0;
   const id=((((i*4+b)*3+s)*4+Math.min(n,3))*8+occupied)*5+need;
   if(memo.has(id))return memo.get(id);
   const rates=pitchRates(i,n,b,s,occupied);
   let p=rates.hit+rates.miscue;
   const shift=(occupied*2)&7;
   function tail(ball){
    const inc=+(ball),follow=(mask,required=need)=>reach(0,b+inc,s+1-inc,n+1,mask,required)
    if(!occupied)return follow(occupied)
    const rate=battingPitches.reduce((v,k)=>v+looseRisk(k,true,false,b,s,true)/battingPitches.length,0)
    // Called strikes on a take are in the zone. An uncaught slider on
    // a swing can be outside, so use the exact strike mixture below.
    const lost=ball?rate:rates.strike?rates.strayStrike/rates.strike:0
    if(!lost)return follow(occupied)
    const remaining=need-Number(!!(occupied&4));
    return (1-lost)*follow(occupied)+lost*(remaining===0?0:follow(shift,remaining))
   }
   if(rates.ball)p+=rates.ball*tail(true)
   if(rates.strike)p+=rates.strike*tail(false)
   if(rates.foul)p+=rates.foul*reach(0,b,Math.min(2,s+1),n+1,occupied,need);
   memo.set(id,p);return p
  }
  const need=bottom()&&inning>=regulation?Math.min(4,1+them-us):4;
  return i=>reach(i,B,S,consecutive,baseMask(),need)
 }
 function pitchForecast(choices){
  const reach=bat&&reachForecast();
  choices.forEach((o,i)=>{
   const a=pitchRates(i,consecutive);
   o.p=bat?reach(i):a.strike+(S<2?a.foul:0);
   o.detail=bat?(i===2?rateText(a.ball)+(B===3?' walk':' ball')+'  •  '+rateText(a.strike)+(S===2?' strikeout':' called strike')+' on this pitch':rateText(a.hit)+' hit  •  '+rateText(a.home)+' home run on this pitch'):(rateText(a.hit)+' hit  •  '+rateText(a.ball)+(B===3?' walk':' ball')+' on this pitch')
   if(a.miscue>0)o.detail+=' · '+rateText(a.fieldError)+' fielding error · '+rateText(a.badThrow)+' infield throwing error'
   if(a.wild>0)o.detail+=' · '+rateText(a.wild)+' wild pitch'
   if(a.passed>0)o.detail+=' · '+rateText(a.passed)+' passed ball'
  });
  if(bat)return {metric:'Reach base this at-bat',note:'Chance of a hit, walk or reaching on an error. A hitter can check a swing on a pitch outside the zone. A force out on a teammate does not count. The estimate assumes a contact swing on later pitches. It ends before an extra-base decision.'};
  return S===2?{metric:'Strikeout on this pitch',note:'A called strike or a swing and miss ends the at-bat. A foul keeps the hitter alive. A catch can also get an out but does not count as a strikeout.'}:{metric:'Strike on this pitch',note:'A called strike, a swing and miss or a foul adds a strike. Pitch type, location and repeating the same pitch affect the odds.'}
 }
 function strategy(state){
  const running=!!state;
  let plans,urgent='';
  if(bat){
   const watch=B===3&&S<2||B===0&&S===0;
   plans=[
    {name:'Work the count',desc:running?'Hold the runner for the next hitter.':'Take the first pitch. Swing for contact and hold at the next base.',index:running?1:watch?2:0},
    {name:'Push for a run',desc:running?'Try for the extra base, even if the throw is close.':'Swing for power and send the lead runner on a hit.',index:running?0:1}
   ];
   if(running&&state.home)urgent='A runner is rounding third. You decide whether to send them home.';
   else if(!running&&S===2&&outs===2)urgent='Two outs and two strikes. A strikeout ends this half-inning.'
  }else{
   const heat=prev===0?1:0;
   plans=[
    {name:'Protect the plate',desc:running?'Go straight to the lead runner. Stop the run first.':'Change speeds, start low and throw to the lead runner.',index:running?0:prev===2?1:2},
    {name:'Get the out',desc:running?(state.trail?'Try to tag the batter at second. The lead run might count.':'Relay through an infielder to get the tag.'):'Start with speed. Mix pitches and try for the out at second.',index:running?1:heat}
   ];
   if(running&&state.home)urgent='A runner is going home. You decide where to throw.';
   else if(!running&&S===2&&outs===2)urgent='Two outs and two strikes. A strikeout ends this half-inning.'
  }
  const intro=(home?G.name(false)+' bat first. You pitch the top of the first.':G.name(true)+' bat first. You pitch the bottom of the first.')+' Tied after '+regulation+' innings? Play continues in extras.';
  const left=Math.max(0,(regulation-inning)*6+(bottom()?0:3)+3-outs);
  return {plans,urgent,intro,closeLate:inning>=regulation-1&&Math.abs(us-them)<=2,unit:'at-bat',half:(bottom()?'Bottom ':'Top ')+inning,key:[inning,+bat,slot[+bat]].join('-'),remaining:Math.max(1,left-3)}
 }
 // This scene belongs to the third out. A new hitter alone never changes sides.
 function switchSides(phase){
  const hitting=bat,up=batter,pitcher=number(),teamColor=f=>f?sky:gold;
  const side=bottom()?'Bottom':'Top',next=side+' '+inning;
  return {type:'inning',ours:hitting,phase,next,up,pitcher,inning,extra:inning>regulation,draw(c,p){
   rect(c,0,0,824,640,'#06172c');
   c.save();c.translate(97,-4);c.scale(.765,.765);fieldView(c);if(soft)circle(c,412,434,30,null,"#ffffffcd",2);c.restore();
   // The shaded wings are the two dugouts. Each team runs in from its own side.
   for(const left of [true,false]){
    const x=left?49:775,t=teamColor(left);
    rect(c,x-49,0,98,490,left?'#0b2754':'#301f50');
    c.save();c.translate(x,265);c.rotate((left?-1:1)*Math.PI/2);
    label(c,G.name(left).toUpperCase(),0,0,20,'#fff','center',900);
    label(c,left===hitting?'AT BAT':'FIELDING',0,25,14,t);
    c.restore();G.crest(c,left,x,59,67);
    rect(c,left?95:725,0,4,488,t);
    const dir=left?1:-1,go=left!==hitting?1:-1;
    for(let j=0;j<3;j++) {
     const xx=x+dir*go*(j*14-14+6*ease(p/.75));
     line(c,xx,397,xx+dir*go*8,408,t,4);line(c,xx,419,xx+dir*go*8,408,t,4)
    }
   }
   c.save();c.beginPath();c.rect(99,0,626,490);c.clip();
   for(const entering of [false,true])fielders.forEach(([fx,fy],i)=>{
    const own=entering?!hitting:hitting,tx=97+.765*fx,ty=-4+.765*fy;
    const offset=((i*7)%9)*.013;
    const t=entering?ease((p-.23-offset)/.47):1-ease((p-offset)/.4);
    if(t<=0)return;
    const x=mix(own?71:753,tx,t),y=mix(259+i*16,ty,t)+Math.sin(t*Math.PI)*(i%2?-22:22);
    const length=Math.sin(t*Math.PI)*52;
    if(length>1)line(c,x,y,x+length*(own===entering?-1:1),y,own?'#89deffab':'#ffd46aab',5);
    const num=teams[own?0:1].players[i].number;
    marker(c,x,y,num,own,14,entering&&!hitting&&i===0&&p>.75)
   });
   const u=ease((p-.57)/.30);
   if(u)marker(c,mix(hitting?78:746,383,u),mix(367,433,u),up,hitting,15,hitting&&u>.82);
   if(p>.75)ball(c,429,331,soft?'softball':'baseball',6,0);
   c.restore();
   rect(c,231,5,362,36,'#05172cf2',9,'#ffffff44');
   label(c,phase.toUpperCase(),308,24,18,'#c2d7ef');
   arrow(c,384,23,427,23,teamColor(hitting),3.5);
   label(c,next.toUpperCase(),510,24,19,teamColor(hitting),'center',900)
  }}
 }
 function grid(actor=bat?byNumber(batter):pitcher()){
  return {us:bat,batterId:byNumber(batter).id,pitcherId:pitcher().id,actorId:actor.id,
   inning,outs,balls:B,strikes:S,bases:r.map(id=>id?byNumber(id).id:null)}
 }
 function turn(last='',change=null){
  matchup=matchupForPitch();
  score();
  const firstPitch=inning===1&&!bottom()&&slot[+bat]===0&&!consecutive;
  const info=last||(bat?'You’re visiting. Face '+fieldTeam()+' pitcher #'+number()+'. After three outs, it’s your turn to pitch.':'You’re home. Pitch to the '+who()+' leadoff hitter. After three outs, it’s your turn to bat.');
  const num=number();
  const choices=(bat?swings:pitches).map((name,i)=>({name:aim?['Fastball',soft?'Rise ball':'Slider','Changeup'][i]:name,desc:bat?bats[i]:aim?['Use speed. A pitch in the middle is easier to hit.',soft?'Make the ball climb toward your target.':'Make the ball bend toward your target.','Throw a slower pitch to draw an early swing.'][i]:tips[i],icon:c=>icon(c,i),run:()=>advance(i)}));
  const kicker=(bat?'Your batter #'+batter:'Your pitcher #'+num)+(aim?' · '+location():'')+'  /  '+bases();
  G.turn({grid:grid(),tactics:G.tactics&&!bat?groups:null,change,coach:strategy(),...pitchForecast(choices),kicker,title:firstPitch?'First pitch':bat?'Read the pitch':S===2?'One strike away':'Choose a pitch',body:info,choices,draw:view,
   snapshot:()=>aim,restore:a=>{aim=a;turn(last)},aim:bat?null:(x,y)=>{if(x<345||x>=537||y<273||y>=513)return;let tx=377+Math.floor((x-345)/64)*64,ty=313+Math.floor((y-273)/80)*80;aim=aim&&aim[0]===tx&&aim[1]===ty?null:[tx,ty];turn(last)}
  })
 }
 // A fast pitch gets a live call in the empty space above the strike zone.
 // Use a frozen copy of the count. The pitch itself has not advanced yet.
 function pitchCall(c,call,p){
  const t=quiet?.matches?1:ease((p-.55)/.105);
  if(!t)return;
  const ink=call.tone==='good'?mint:'#ff9b84';
  c.save();c.globalAlpha*=t;c.translate(548,72-13*(1-t));
  const z=1+.026*Math.sin(Math.PI*t);c.scale(z,z);
  rect(c,-256,-53,512,106,'#061931f7',10,'#a4cdec88',1.3);
  rect(c,-256,-43,6,86,ink,2);
  c.save();c.transform(1,0,-.07,1,0,0);
  c.font='46px Impact,"Arial Black",sans-serif';c.textBaseline='middle';c.textAlign='center';
  c.fillStyle=ink;c.fillText(call.headline,0,-12,385);c.restore();
  label(c,call.tag,0,30,17,'#f4faff','center',800);
  c.restore()
 }
 // Keep the scoring runner visible as the score changes, including on a
 // walk-off. A player coming home on a throw has a separate tag animation.
 function crossPlate(c,id,p){
  const color=bat?mint:'#ffad99',t=quiet?.matches?1:ease(p);
  c.save();c.globalAlpha*=t;
  circle(c,...H,24+21*(1-t),null,'#07182c',6);
  circle(c,...H,24+21*(1-t),null,color,3);
  marker(c,...H,id,bat,16);
  line(c,438,572,474,572,'#07182c',5);
  line(c,438,572,474,572,color,2);
  box(c,'#'+id+'   /   +1 RUN',542,572,color,17);c.restore()
 }
 // A walk advances the hitter and only runners who are forced over.
 // Snapshot the runners before the bases change so replay shows the same path.
 function walkFrame(c,p,starts){
  fieldView(c);
  if(soft)circle(c,412,434,30,null,'#ffffffcd',2);
  for(let j=0;j<9;j++)marker(c,...fielders[j],j===0?number():nums[j],!bat,15);
  const runners=[],ink=bat?sky:gold;
  let forced=true;
  for(let j=0;j<4;j++){
   if(!starts[j]){forced=false;continue}
   const a=j?D[j-1]:H,b=D[j],t=forced?ease((p-.04)/.67):0;
   const pt=lerp(a,b,t);
   if(forced){
    line(c,...a,...pt,'#06244db3',7);
    line(c,...a,...pt,ink,3);
    if(t>.88)circle(c,...b,24+(1-t)*50,null,ink,3)
   }
   runners.push([pt,starts[j]])
  }
  for(const [pt,id] of runners)marker(c,...pt,id,bat,16);
  if(forced&&p>.71)crossPlate(c,starts[3],(p-.71)/.16);
  if(p>.63){
   c.save();c.globalAlpha*=ease((p-.63)/.14);
   box(c,'SAFE AT FIRST',652,482,ink,17);c.restore()
  }
 }
 function advance(i){
  G.stat(pitcher(),{pitches:1});
  defense().count++;
  const kind=bat?pick(battingPitches):i;
  const xy=bat?pick(battingTargets):target(i);
  let [x,y]=xy;
  const outside=rand()<outsideRate(kind,xy);
  if(outside){if(y===473)y+=60;else if(y===313)y-=65;else x=x<441?318:568}
  const repeated=!bat&&prev===kind&&loc===xy.join();prev=kind;loc=xy.join();
  const swing=rand()<swingRate(i,outside,S,G.tactics?.response);
  const chance=touchRate(i,kind,repeated,outside,xy.join()==='441,393',G.tactics?.response);
  const touch=swing&&rand()<chance;
  const foul=touch&&rand()<foulRate(consecutive);
  const fair=touch&&!foul;
  const choice=(bat?swings:aim?['Fastball',soft?'Rise ball':'Slider','Changeup']:pitches)[i]+(aim?' · '+location():'');
  const strike=swing||!outside;
  const finalStrike=!fair&&!foul&&strike&&S===2;
  if(G.tactics&&!bat)G.tactics.record(speed(kind),+(!fair&&strike&&(!foul||S<2)));
  let title=fair?'In play!':foul?'Foul ball':!strike?(B===3?'Ball four':'Ball '+(B+1)):finalStrike?'Strike three':'Strike '+(S+1);
  const reason=foul?'The ball goes foul.':!strike?(bat&&i!==2?'The hitter checks the swing outside the zone.':'The pitch misses the zone.'):swing?'The swing misses.':'It crossed the strike zone.';
  const walk=!strike&&B===3,livePitch=!touch&&!finalStrike&&!walk;
  const nextB=B+Number(!strike),nextS=S+Number(strike);
  const count=nextB+'–'+nextS;
  const cause=!strike?'OUTSIDE THE ZONE':swing?'SWING AND MISS':'CALLED STRIKE';
  const cue=livePitch?{headline:title.toUpperCase(),tone:strike!==bat?'good':'bad',
   tag:cause+'   /   '+count+' COUNT',detail:reason+' '+(count==='3–2'?'Full count.':nextB===3?'One more ball means a walk.':nextS===2?'One more strike means an out.':'Count is '+count+'.')}:null;
  function draw(c,p){
   let q=Math.min(touch?1.045:1.26,p*(touch?1.045:1.94));
   pitchView(c,{colors,pitcher:number(),soft,batting:bat,p:q,kind,x,y,hit:touch,swing,runners:r,selected:!bat&&q<.74});
   if(cue&&p>.55){baseHUD(c,nextB,nextS);pitchCall(c,cue,p)}
   else baseHUD(c)
  }
  const eventKind=fair?'contact':foul?'foul':walk?'walk':finalStrike?'strikeout':strike?'strike':'ball';
  G.animate({eventKind,eventSide:bat,kicker:who()+'  /  #'+batter+' at bat',title:choice,body:bat?bats[i]:aim?'Watch where the pitch crosses the plate.':tips[i],duration:(touch?1.07:finalStrike||walk?1.33:1.82)*(kind===2?1.16:kind===0?.96:1),draw,done(){
   aim=null;consecutive++;
   if(fair)return contact(i,kind,repeated);
   if(foul)return foulPlay(x);
   if(strike&&++S===3)return takeOut('Strikeout. '+reason,c=>draw(c,1),{kind:'strike',swing,id:batter})
   if(!strike&&++B===4){
    const starts=[batter,...r];
    let carry=batter;for(let j=0;j<3&&carry;j++){let q=r[j];r[j]=carry;carry=q}
    plate('walk');
    if(carry)scoreRun(carry);
    const detail=carry?'#'+carry+' scores on the walk. Bases stay loaded.':'#'+batter+' takes first. '+bases()+'.';
    const call={top:true,headline:walkoff()?'WALK-OFF WALK!':carry?'WALK SCORES A RUN':'BALL FOUR',tag:who().toUpperCase()+'   /   WALK   /   '+outText().toUpperCase(),detail,tone:bat?'good':'bad',duration:1.8};
    score(carry?(bat?'You score':G.name(false)+' score'):'Walk',undefined,outText()+'  /  Ball four');
    return G.result(call,(c,p)=>walkFrame(c,p,starts),()=>wrap('Ball four. #'+batter+' walks to first.'+(carry?' A run scores.':''),c=>walkFrame(c,1,starts)))
   }
   const escape=looseRisk(kind,outside,strike,nextB-Number(!strike),nextS-Number(strike))
   if(escape&&rand()<escape)return looseBall(outside,x<441?-1:1)
   G.note(cue);
   G.report?.(reason+' The count is '+B+'–'+S+'.');
   turn(title+'. '+reason)
  }})
 }
 // Capture the result before the count clears or the teams change sides.
 // An out and a run can both count on one play. Keep both in the call.
 function takeOut(result,draw,play){
  outs++;
  const {kind,id,base,swing,zone,erased}=play;
  if(kind!=='tag')plate(kind);
  G.stat(pitcher(),{outs:1});
  G.stat(field(kind==='strike'?1:play.putout),{putouts:1});
  for(const i of play.assists||[])G.stat(field(i),{fieldingAssists:1});
  const scored=play.runs||0,atPlate=base===3,third=outs===3,down=them-us;
  const tone=scored?'trade':bat?'bad':'good';
  const runner=kind==='tag'||(kind==='force'&&base!==0);
  const badge=scored?(bat?'YOU SCORE  /  RUNNER OUT':'YOU GET THE OUT  /  '+G.name(false).toUpperCase()+' SCORE'):bat?(runner?'YOUR RUNNER IS OUT':'YOUR BATTER IS OUT'):'YOU GOT THE OUT';
  const count=outs+(outs===1?' out':' outs');
  const threatened=bat?down:-down;
  const run=threatened===0?(bottom()&&inning>=regulation?'winning run':'go-ahead run'):threatened===1?'tying run':'run';
  const where=names[base],n=r.filter(Boolean).length;
  let title,line;
  if(scored){
   title=bat?'YOU SCORE!':'RUN SCORES!';
   line=bat?'You score before #'+id+' is out at '+where+'.':'You get #'+id+' at '+where+'. The '+G.name(false)+' score.'
  }else if(atPlate||erased){
   title=bat?'OUT AT HOME!':'RUN SAVED!';
   line=erased?'Your tag at second beats the run home.':bat?'They stop your '+run+' at the plate.':'You stop the '+run+' at home.'
  }else if(kind==='strike'){
   title=bat?'STRUCK OUT!':'STRIKEOUT!';
   line=bat?(swing?'Your batter swings through strike three.':'Your batter watches strike three go by.'):(swing?'You get #'+id+' swinging.':'You freeze #'+id+' with strike three.')
  }else if(kind==='catch'){
   title=bat?'FLY OUT!':'CAUGHT!';
   line=bat?'The '+G.name(false)+' catch your drive in '+zone+' field.':'Your '+zone+' fielder puts #'+id+' away.'
  }else{
   title='OUT AT '+where.toUpperCase()+'!';
   line=kind==='tag'?(bat?'Their tag costs you the extra base.':'Your throw beats #'+id+' to the bag.'):(bat?(base?'They force out your lead runner.':'Their throw beats your batter to first.'):(base?'You force out the lead runner.':'You beat #'+id+' to first.'))
  }
  if(!scored&&!atPlate&&!erased&&third){
   if(n)line=bat?(n===3?'You leave the bases loaded.':'You leave '+(n===1?'a runner':'two runners')+' on base.'):(n===3?'You escape with the bases loaded!':'You strand '+(n===1?'a runner':'two runners')+' on base.');
   else if(!bat&&inning>=regulation&&us>them)line='The final out seals your win!';
   else if(bottom()&&bat&&inning>=regulation&&us<them)line='The last out ends your comeback bid.';
   else if(us===them)line=bat?'Your turn at bat ends with the score tied.':'You keep the game tied.'
  }
  const beat={tone,title,line,outs,bat,runs:scored,badge,count,kind,base,erased:!!erased,critical:atPlate||!!scored||!!erased};
  wrap(result,draw,beat)
 }
 function wrap(result,draw,beat=null){
  const third=outs===3,lead=us>them,tied=us===them,walk=walkoff();
  const done=walk||(third&&inning>=regulation&&(bottom()?!tied:home?lead:them>us));
  const phase=(bottom()?'Bottom ':'Top ')+inning,nextInning=inning+Number(bottom());
  const nextPhase=(bottom()?'Top ':'Bottom ')+nextInning;
  if(done&&!bottom())lines[home?0:1][inning-1]=null;
  const nextRole=bat?'You pitch':'You bat';
  const event=result.replace('You held','Held')+(third?' Third out.':'')+(third&&!done?' '+nextPhase+'. '+nextRole+' next.':'');
  if(beat)G.note({headline:beat.title,tag:phase.toUpperCase()+'   /   '+beat.count.toUpperCase(),detail:beat.line,tone:beat.tone});
  G.report?.(event,beat);
  B=S=consecutive=0;prev=loc=-1;aim=null;
  slot[+bat]++;
  const ending=done?(lead?G.name(true)+' win!':G.name(false)+' win'):'Side retired';
  const situation=(bottom()&&inning>=regulation?'Extra innings. ':'')+(tied?'Tied '+us+'–'+them+'.':G.name(lead)+' lead '+Math.max(us,them)+'–'+Math.min(us,them)+'.');
  const msg=result+' '+(done?walk?'The winning run is home.':!bottom()?'The home team leads. No need to bat again.':'The last out ends it.':'Three outs. '+nextRole+' next.');
  function finishView(c,p){
   draw(c);
   const t=quiet?.matches?1:ease(p/.42);
   c.save();c.translate(0,-153*(1-t));
   rect(c,24,16,776,121,'#05172bf5',14,'#8eacbf80',1.25);
   rect(c,412-318*t,134,636*t,4,mint,2);
   G.crest(c,true,101,76,100);G.crest(c,false,723,76,100);
   label(c,walk?'WALK-OFF WIN!':ending.toUpperCase(),412,55,41,'#fff','center',900);
   label(c,'FINAL    /    '+G.name(true).toUpperCase()+' '+us+'    •    '+G.name(false).toUpperCase()+' '+them,412,105,22,mint,'center',900);
   c.restore()
  }
  function resume(){
   if(done)return G.end({kicker:phase+'  /  Final',title:ending,body:msg,draw:beat?c=>outFrame(c,beat,draw,1,true):c=>finishView(c,1)});
   if(third){
    if(G.tactics&&bottom()&&inning===(soft?3:4))G.tactics.pause=true;
    bat=!bat;inning=nextInning;r=[0,0,0];outs=0;
    const changes=startHalf();
    return turn((beat?.kind==='catch'?'Fly out ends the half. ':'')+(bottom()?'Bottom':'Top')+' of the '+ordinal(inning)+'. '+situation+' #'+batter+' is up. '+changes,switchSides(phase))
   }
   batter=order()[slot[+bat]%9].number;
   unearned.delete(batter);
   inherited.delete(batter);
   const club=defense();
   if(club.limit&&club.count>=club.limit&&club.relief&&pitcher()!==club.relief){
    // Finish the plate appearance. Charge runners already aboard to
    // their original pitcher, even after the next call or a reload.
    const outgoing=pitcher();
    r.filter(Boolean).forEach(id=>inherited.set(id,outgoing));
    club.players[0]=club.relief;
    nums[0]=club.relief.number;
    G.stat(club.relief,{});
    return turn(result+' #'+club.relief.number+' replaces #'+outgoing.number+' on the mound.')
   }
   const last=beat?.kind==='catch'?result:beat?.line;
   turn(beat?last+' '+outText()+'.':result)
  }
  if(beat){
   beat.next=done?ending.toUpperCase():third?nextRole.toUpperCase()+' NEXT':'';
   beat.final=done;
   score(done?'Final':third?'Switch sides':bat?'You bat':'You pitch',done?'Final':phase,done?phase:beat.count);
   const body=beat.line+(third&&!done?' '+nextPhase+'. '+situation:'');
   const reaction=beat.tone==='trade'?(bat?'You score a run':'The '+G.name(false)+' score'):beat.tone==='good'?'You got the out':beat.badge.includes('RUNNER')?'Your runner is out':'Your batter is out';
   return G.animate({beat,kicker:phase+'  /  '+beat.count,title:done?ending:third?(bat?'You pitch next':'You bat next'):reaction,
    body,duration:third&&!done?1.5:third?2.44:beat.critical?1.89:1.43,draw:(c,p)=>outFrame(c,beat,draw,p),done:resume})
  }
  if(done){
   score('Final','Final',phase);
   return G.animate({kicker:phase+'  /  Final',title:ending,body:msg,duration:1.25,breakCard:true,draw:finishView,done:resume})
  }
  resume()
 }
 // All motion is driven by the playback clock, with no random draws.
 // The final frame of the play remains visible behind the broadcast graphic.
 const quiet=typeof window!=='undefined'&&window.matchMedia?.('(prefers-reduced-motion: reduce)');
 const finishColors={
  good:['#64ffce','#00b693','#063e45','#0e746f'],
  bad:['#ff9079','#fd514f','#4f1c36','#9e3145'],
  trade:['#ffda64','#ff9f1e','#4c321d','#985014']
 };
 function outFrame(c,b,back,p,still=false){
  const [accent,edge,dark,shade]=finishColors[b.tone],calm=still||quiet?.matches;
  const time=calm?1:p,into=calm?1:ease(p/.15),exit=calm||b.final?0:ease((p-.905)/.095);
  const appear=(offset,len)=>calm?1:1-Math.pow(1-clamp((time-offset)/len),3);
  const impact=calm?0:Math.sin(Math.PI*clamp((time-.06)/.19));
  c.save();
  const z=1+into*.035+impact*.021;
  c.translate(412,320);c.scale(z,z);c.translate(-412,-320);back(c);c.restore();
  if(exit===1||time===0)return;
  c.save();
  c.globalAlpha=1-exit;
  const alpha=c.globalAlpha;
  function slab(x,y,w,h,dx,fill){
   c.beginPath();c.moveTo(x+dx,y);c.lineTo(x+w+dx,y);c.lineTo(x+w,y+h);c.lineTo(x,y+h);c.closePath();c.fillStyle=fill;c.fill()
  }
  function gradient(x,y,u,v,...colors){
   const g=c.createLinearGradient(x,y,u,v);colors.forEach((a,i)=>g.addColorStop(i/(colors.length-1),a));return g
  }
  const dim=gradient(0,0,0,640,'#02112631','#00091bcc','#06102288');
  c.globalAlpha=alpha*into;rect(c,0,0,824,640,dim);
  c.translate(412,311);c.rotate(-.052);
  if(!calm){
   // A few short streaks, then a clear, still hold for reading.
   for(let j=0;j<22;j++){
    const t=clamp((time-(j%5)*.018)/.36);
    const x=-685+((j*107)%380)+1130*t, y=(j%2?-1:1)*(94+(j*41)%130);
    c.globalAlpha=alpha*Math.sin(Math.PI*t)*.72;
    slab(x,y,35+(j*47)%176,2+j%4,3,j%4?accent:'#fff')
   }
  }
  const wipe=appear(0,.175);
  c.globalAlpha=alpha*wipe;
  c.save();c.translate(-960*(1-wipe)+exit*680,0);
  slab(-436,-87,888,190,58,'#020c1ec9');
  slab(-476,-96,920,182,55,gradient(-412,0,412,0,edge,accent,edge));
  slab(-471,-90,930,171,54,gradient(-420,0,420,0,dark,'#081931','#041327','#081931',dark));
  for(const direction of [-1,1]){
   c.save();c.scale(direction,1);
   for(let j=0;j<3;j++){
    c.globalAlpha=alpha*wipe*(.18+.23*j);
    slab(327+22*j,-90,10+7*j,171,54*direction,j===2?accent:edge)
   }
   c.restore()
  }
  c.restore();
  const show=appear(.038,.135);
  c.globalAlpha=alpha*show;
  c.save();
  c.translate((1-show)*196+exit*450,-7);
  c.transform(1,0,-.14,1,0,0);
  const w=1+.075*impact;
  c.scale(w,w);
  c.font='119px Impact, "Arial Black", "Avenir Next Condensed", sans-serif';
  if(c.measureText('I').width<c.measureText('H').width*.42)c.font='900 119px "Arial Black", sans-serif';
  c.textAlign='center';c.textBaseline='alphabetic';
  const m=c.measureText(b.title);
  const height=(m.actualBoundingBoxAscent||89)+(m.actualBoundingBoxDescent||1);
  c.scale(Math.min(1.32,636/Math.max(m.width,1)),91/height);
  const baseline=((m.actualBoundingBoxAscent||89)-(m.actualBoundingBoxDescent||1))/2;
  c.lineJoin='round';c.strokeStyle='#020c1b';c.lineWidth=9;c.strokeText(b.title,-3,baseline+6);
  c.fillStyle=shade;c.fillText(b.title,-3,baseline+7);
  c.fillStyle=accent;c.fillText(b.title,-1.5,baseline+4);
  c.fillStyle=gradient(0,-48,0,55,'#ffffff','#ffffff','#dce8f2');c.fillText(b.title,0,baseline);
  c.restore();
  const badge=appear(.017,.155);
  c.globalAlpha=alpha*badge;c.save();
  c.translate(-99*(1-badge),-105);
  c.font='900 23px Arial,sans-serif';
  const bw=Math.min(570,c.measureText(b.badge).width+92);
  slab(-bw/2-12,-26,bw+5,54,18,'#041124');
  slab(-bw/2-9,-23,bw,47,17,accent);
  const iconX=-bw/2+28;
  circle(c,iconX,0,14,'#07192d');
  if(b.tone==='good'){
   line(c,iconX-7,0,iconX-2,5,accent,3.8);line(c,iconX-2,5,iconX+7,-5,accent,3.8)
  }else if(b.tone==='bad'){
   line(c,iconX-5,-5,iconX+5,5,accent,3.8);line(c,iconX-5,5,iconX+5,-5,accent,3.8)
  }else{
   line(c,iconX-6,-3,iconX+6,-3,accent,3.3);line(c,iconX-6,3,iconX+6,3,accent,3.3)
  }
  c.textBaseline='middle';c.textAlign='center';c.fillStyle='#07182d';c.fillText(b.badge,18,1,bw-68);c.restore();
  const cap=appear(.095,.125);
  c.globalAlpha=alpha*cap;c.save();c.translate(0,16*(1-cap));
  c.font='700 25px Arial,sans-serif';
  const sw=Math.min(747,c.measureText(b.line).width+72);
  slab(-sw/2-9,86,sw,52,17,'#06152af7');
  c.textBaseline='middle';c.textAlign='center';c.fillStyle='#fff';c.fillText(b.line,0,113,sw-46);
  c.restore();
  c.rotate(.052);
  // The new out lights up on the third beat. Keep the handoff onscreen.
  const row=appear(.13,.14),lit=appear(.175,.105);
  c.globalAlpha=alpha*row;
  c.translate(0,195+(1-row)*16);
  c.font='900 22px Arial,sans-serif';
  const more=b.next?Math.min(332,c.measureText(b.next).width+55):0,span=218+more;
  slab(-span/2-8,-26,span,52,16,'#041327fa');
  const left=-span/2+31;
  for(let j=0;j<3;j++){
    const x=left+j*31,fresh=j===b.outs-1,u=fresh?lit:j<b.outs?1:0;
    circle(c,x,0,9.5,'#203955','#7892aa',1.7);
    if(u>0)circle(c,x,0,10*u+(fresh?Math.sin(u*Math.PI)*5:0),accent);
    if(fresh&&u>0&&u<1){c.globalAlpha=alpha*(1-u);circle(c,x,0,12+u*22,null,accent,3);c.globalAlpha=alpha*row}
  }
  label(c,b.count.toUpperCase(),left+88,1,21,'#ffffff','left',900);
  if(b.next){
   line(c,left+180,-13,left+180,13,'#547087',2);
   label(c,b.next,left+201,1,22,b.final?accent:gold,'left',900)
  }
  c.restore()
 }
 // Short, field-side calls for balls that did not produce an out.
 // These never use an out beat and never request another decision.
 const outText=()=>outs+(outs===1?' out':' outs');
 function contactCard(c,time,title,detail,ink=sky,still=false){
  if(time<=0)return;
  const t=quiet?.matches?1:ease(time);
  c.save();c.globalAlpha*=t;
  c.translate(22-58*(1-t),505);
  const w=336;
  rect(c,0,0,w,113,'#05172bf5',10,'#8eacbf80',1.25);
  rect(c,0,8,5,97,ink,2);
  c.save();c.translate(19,30);c.transform(1,0,-.105,1,0,0);
  c.font='32px Impact,"Arial Black",sans-serif';c.textAlign='left';c.textBaseline='middle';
  c.fillStyle=ink;c.fillText(title,0,1,w-40);c.restore();
  c.font='700 18px Arial,sans-serif';c.textAlign='left';c.textBaseline='middle';
  c.fillStyle='#fff';c.fillText(detail,19,63,w-35);
  for(let j=0;j<3;j++)circle(c,26+21*j,91,6.5,j<outs?'#fff':'#314961','#88a1b8',1);
  label(c,outText().toUpperCase()+(still?'   /   NO CHANGE':''),86,92,15,'#c2def4','left',800);
  c.restore()
 }
 // Ground position and height are separate. On a hit the shadow meets
 // the ball on the grass, then the ball skips up to the waiting fielder.
 function hitFlight(c,from,to,t,high,hop){
  function point(v){
   const base=lerp(from,to,v);
   let height;
   if(!hop)height=high*Math.sin(Math.PI*v);
   else if(v<hop)height=high*4*(v/hop)*(1-v/hop);
   else{
    const k=(v-hop)/(1-hop);
    height=k<.62?high*.32*4*(k/.62)*(1-k/.62):high*.115*4*((k-.62)/.38)*(1-(k-.62)/.38)
   }
   return [base[0],base[1]-height,height]
  }
  const pos=point(t),floor=lerp(from,to,t),radius=8.3+.023*pos[2];
  if(t<.995){
   c.save();c.translate(...floor);c.scale(1,.52);
   circle(c,0,0,9.5,'#04192faf');c.restore()
  }
  for(let j=1;j<=7&&t<1;j++){
   const a=point(clamp(t-j*.013)),b=point(clamp(t-(j-1)*.013));
   line(c,a[0],a[1],b[0],b[1],'rgba(255,245,178,'+(.75-j*.091)+')',8-j*.65)
  }
  if(hop&&t>=hop&&t<hop+.19){
   const pt=lerp(from,to,hop),q=(t-hop)/.19;
   c.save();c.translate(...pt);c.scale(1,.66);c.globalAlpha*=1-q;
   circle(c,0,0,9+29*q,null,gold,3.5);c.restore()
  }
  ball(c,pos[0],pos[1],variant,radius,t*13)
 }
 function foulPlay(x){
  const same=S===2,side=x<=441?-1:1,at=[412+side*338,386],num=batter;
  S=Math.min(2,S+1);
  const detail=(same?'Still two strikes. ':'Strike '+S+'. ')+'#'+num+' stays at bat.';
  const count=B+'–'+S;
  const info='Foul ball. '+detail;
  score(bat?'You bat':'You pitch',undefined,outText()+'  /  '+count+' count');
  G.animate({contact:'foul',kicker:who()+'  /  #'+num+' batting',title:'Foul ball',body:detail+' The out count stays at '+outs+'.',duration:1.8,draw(c,p){
   fieldView(c);if(soft)circle(c,412,434,30,null,'#ffffffcd',2);
   const q=clamp(p/.69);
   for(let j=0;j<9;j++){
    const from=fielders[j],chase=j===(side<0?4:2);
    const move=chase?16*ease(q):0;
    marker(c,from[0]+side*move,from[1],j===0?number():nums[j],!bat,15)
   }
   for(let j=0;j<3;j++)if(r[j])marker(c,...D[j],r[j],bat,16);
   marker(c,412+16*Math.sin(q*Math.PI),565-14*Math.sin(q*Math.PI),num,bat,15);
   hitFlight(c,H,at,q,58,.68);
   contactCard(c,(p-.43)/.13,'FOUL BALL','Same batter  /  '+count+' count',gold,true)
  },done(){
   G.note({headline:'FOUL BALL',tag:who().toUpperCase()+'   /   '+count+' COUNT',detail,tone:same?'neutral':bat?'bad':'good'});
   G.report?.('Foul ball. The count is '+count+'. #'+num+' stays at bat. Outs stay at '+outs+'.');
   turn(info)
  }})
 }
 const fielders=[[412,434],[412,607],[562,378],[486,277],[249,383],[329,285],[148,166],[405,86],[695,163]];
 // Credit the hit once, at contact. An error on a later throw does not
 // erase it. A passed ball or a wild pitch never goes in the E column.
 const fieldTeam=()=>G.name(!bat)
 const hitterSide=()=>bat?0:1
 const groundRisk=(deep,f)=>((soft?.034:.029)+(deep?.015:0))*matchup.gloves[f]
 const throwRisk=(occupied,f)=>(((occupied&1)===0?.019:.032)+(soft?.004:0))*matchup.gloves[f]
 const dropRisk=(deep,f)=>((deep?.029:.015)+(soft?.003:0))*matchup.gloves[f]
 const tossRisk=(distance,relay,base,f)=>clamp((relay?.022:.026+distance*.000137+(base===3?.018:0))*matchup.gloves[f])
 function looseRisk(kind,out,strike,balls=B,strikes=S,loaded=r.some(Boolean)){
  if(!loaded||(strike?strikes===2:balls===3))return 0
  return out?[.052,soft?.10:.086,.15][kind]*(1+matchup.command*4)*(1-.32*form(field(1),5)):[.014,.024,.037][kind]*matchup.gloves[1]
 }
 // A short arc, a collision ring and a hop mark the instant control is lost.
 function skipBall(c,a,b,p,height=21){
  const t=clamp(p),q=lerp(a,b,t),pop=Math.abs(Math.sin(2.25*Math.PI*t))*(1-t)
  if(t<.76){
   c.save();c.globalAlpha=1-t/.76
   circle(c,...a,12+45*t,null,'#07182c',7);circle(c,...a,12+45*t,null,gold,4);c.restore()
  }
  for(let i=1;i<=3;i++){
   const f=clamp(t-.035*i),u=lerp(a,b,f)
   circle(c,u[0],u[1]-height*Math.abs(Math.sin(2.25*Math.PI*f))*(1-f),7-i,'#ffdb8680')
  }
  circle(c,q[0]+2,q[1]+4,7,'#05132160');ball(c,q[0],q[1]-height*pop,variant,8.6,p*15)
 }
 function errorCue(headline,f,detail,draw,code,scored,top=true){
  errors[1-hitterSide()]++;G.stat(field(f),{errors:1})
  const badge='E'+(f+1),tag=fieldTeam()+'  /  #'+nums[f]+'  /  '+badge+'  /  '+outText()
  score('Error',undefined,badge+'  /  '+outText())
  const message=fieldTeam()+' #'+nums[f]+', '+headline.toLowerCase()+' ('+badge+'). '+detail
  const cue={headline,tag,top,detail,summary:message+' '+bases()+'.',tone:bat?'good':'bad',duration:1.65}
  G.result(cue,c=>draw(c,1),()=>wrap(message,c=>draw(c,1)))
 }
 // The pitch counts. Only the runners move unless it ends the game.
 function looseBall(wild,side){
  const runners=r.slice(),id=batter,origin=[412,592],end=wild?[412+side*125,617]:[412-side*72,622]
  const name=wild?'WILD PITCH':'PASSED BALL',club=fieldTeam(),gains=runners.filter(Boolean).length
  const msg=wild?'The pitch skips past the catcher.':'The catcher drops a playable pitch.'
  const body=(runners[2]?'#'+runners[2]+' scores. ':gains>1?'The runners move up. ':'The runner advances. ')+(runners[2]&&bottom()&&inning>=regulation&&us===them?'Winning run!':'#'+id+' stays up at '+B+'–'+S+'.')
  const draw=(c,p)=>{
   fieldView(c);if(soft)circle(c,412,434,30,null,'#ffffffcd',2)
   const u=ease((p-.16)/.69)
   for(let j=0;j<9;j++){
    const xy=j===1?lerp(fielders[1],[end[0],end[1]-16],ease((p-.19)/.76)):
      j===0?lerp(fielders[j],runners[2]?[428,548]:[415,469],u):fielders[j]
    marker(c,...xy,j?nums[j]:number(),!bat,15,j===1)
   }
   marker(c,374-28*u,562,id,bat,15)
   for(let j=0;j<3;j++)if(runners[j]){
    const pt=lerp(D[j],D[j+1],u)
    line(c,...D[j],...pt,'#061729a8',7);line(c,...D[j],...pt,bat?sky:gold,3)
    marker(c,...pt,runners[j],bat,16,true)
   }
   if(p<.14)hitFlight(c,fielders[0],origin,p/.14,wild?16:7,wild?.64:0)
   else skipBall(c,origin,end,ease((p-.14)/.43),wild?23:38)
   if(p>.81&&runners[2])crossPlate(c,runners[2],(p-.81)/.15)
   if(p>.25)box(c,wild?'Pitch gets away':'Off the glove',412,196,gold,20)
  }
  G.animate({eventKind:wild?'wild-pitch':'passed-ball',eventSide:!bat,kicker:club+'  /  Catcher #'+nums[1],title:'Ball gets away',body:msg,duration:2.06,draw,done(){
   G.stat(wild?pitcher():field(1),wild?{wildPitches:1}:{passedBalls:1});
   r=[0,runners[0],runners[1]];if(runners[2])scoreRun(runners[2],false,!wild)
   score(wild?'Wild pitch':'Passed ball')
   const detail=club+' · '+name.toLowerCase()+'. '+body
   G.result({headline:name,top:true,tag:club+'  /  '+B+'–'+S+' COUNT  /  '+outText(),detail:body,tone:bat?'good':'bad',duration:1.6},c=>draw(c,1),()=>{
    if(walkoff())return wrap(detail,c=>draw(c,1))
    G.report(detail);turn(body)
   })
  }})
 }
 // A routine out is lost. The batter gets first with no hit. On a
 // grounder advance only forced runners. On a dropped fly everyone runs.
 function missedOut(kind,f,spot,base=3,cover=1){
  const fly=kind==='dropped-fly',bad=kind==='infield-throw',lineup=[batter,...r],bag=D[base],side=spot[0]>412?1:-1
  const chase=bad?[bag[0]+[108,67,-109,-92][base],bag[1]+[31,-81,30,41][base]]:[spot[0]+side*(fly?47:57),spot[1]+(fly?58:-32)]
  const from=bad?bag:spot,delay=bad?.67:fly?.59:.39
  const heads=fly?'DROPPED FLY!':bad?'THROWING ERROR':'BOBBLED GROUNDER'
   const draw=(c,p)=>{
   fieldView(c);if(soft)circle(c,412,434,30,null,'#ffffffcd',2)
   const gather=ease(p/(fly?.55:.38)),scramble=ease((p-delay-.03)/(1-delay-.04))
   for(let j=0;j<9;j++){
    let pt=fielders[j]
    if(j===f)pt=lerp(lerp(pt,[spot[0]-15,spot[1]-10],gather),bad?[spot[0]-15,spot[1]-10]:[chase[0]-15,chase[1]-10],scramble)
    if(bad&&j===cover)pt=lerp(lerp(pt,[bag[0]+12,bag[1]-13],ease(p/.6)),[chase[0]-13,chase[1]-12],scramble)
    marker(c,...pt,j?nums[j]:number(),!bat,15,j===(bad&&p>.52?cover:f))
   }
   for(let j=0;j<4;j++)if(lineup[j]){
    const a=j?D[j-1]:H,u=j>base?0:fly&&j>0?.10*ease(p/.52)+.90*ease((p-.55)/.4):ease(p/.94)
    const pt=lerp(a,D[j],u)
    if(j<=base)line(c,...a,...pt,'#ffecae9c',3)
    marker(c,...pt,lineup[j],bat,16,j===0)
   }
   if(p<(fly?.59:.39))hitFlight(c,H,spot,p/(fly?.59:.39),fly?94:28,fly?0:.54)
   else if(p<delay)hitFlight(c,spot,bag,clamp((p-.42)/.25),29,0)
   else{
    skipBall(c,from,chase,clamp((p-delay)/((1-delay)*.79)),fly?58:bad?18:32)
    box(c,fly?'Off the glove':bad?'Off target':'Loose ball',Math.max(120,Math.min(704,from[0])),Math.max(48,from[1]-74),gold,17)
   }
   if(p>.86&&base===3&&lineup[3])crossPlate(c,lineup[3],(p-.86)/.12)
  }
  score(bat?'You run':'You field',undefined,outText()+'  /  In play')
  G.animate({eventKind:kind,eventSide:!bat,kicker:fieldTeam()+'  /  #'+nums[f],title:fly?'Fly ball':'Ground ball',body:fly?'Watch the fielder’s glove.':bad?'Watch the throw to '+names[base]+'.':'Watch the pickup in the infield.',duration:fly?2.75:2.37,draw,done(){
   for(let i=0;i<=Math.min(2,base);i++)r[i]=lineup[i]
   const scored=base===3&&lineup[3]
   plate('error');missed++;unearned.add(batter);
   if(scored)scoreRun(scored,false,true)
   errorCue(heads,f,'#'+lineup[0]+' reaches first on the error. '+(scored?'#'+scored+' scores.':'No hit or out.'),draw,kind,scored,!fly)
  }})
 }
 function infield(i,deep){
  // Go for the lead force. Unforced runners stay at their bases.
  const firstOpen=r.findIndex(v=>!v),k=firstOpen<0?3:firstOpen;
  const lineup=[batter,...r],target=D[k],cover=[2,3,4,1][k];
  const f=k===1?5:pick([3,5]),spot=f===3?[480,351]:[346,349];
  const name=f===3?'second base':'shortstop';
  if(rand()<groundRisk(deep,f))return missedOut('bobble',f,spot,k,cover)
  if(rand()<throwRisk(baseMask(),f))return missedOut('infield-throw',f,spot,k,cover)
  const hitBy=lineup[0];
  const summary=k?'#'+lineup[k]+' is forced out at '+names[k]+'.':'#'+hitBy+' grounds out at first.';
  function field(c,p){
   fieldView(c);
   if(soft)circle(c,412,434,30,null,'#ffffffcd',2);
   const pickup=ease(p/.43),arrive=ease(p/.65);
   for(let n=0;n<9;n++){
    const from=fielders[n];
    const to=n===cover?[target[0]+(k===2?-10:10),target[1]+(k===3?10:-10)]:n===f?spot:n===0?[411,455]:from;
    marker(c,...lerp(from,to,n===cover?arrive:pickup),n===0?number():nums[n],!bat,15,n===(p<.51?f:cover))
   }
   for(let n=0;n<4;n++){
    if(!lineup[n])continue;
    const a=n?D[n-1]:H,b=D[n];
    const t=n>k?.065*Math.sin(Math.PI*p):n===k?Math.min(.85,p*1.02):Math.min(1,p*1.07);
    marker(c,...lerp(a,b,t),lineup[n],bat,16,n===k&&bat)
   }
   let pos;
   if(p<.43){
    const t=p/.43;pos=lerp(H,spot,t);
    pos[1]-=Math.abs(Math.sin(3*Math.PI*t))*19*(1-t)
   }else{
    const t=clamp((p-.51)/.245);
    pos=lerp(spot,target,t);pos[1]-=Math.sin(Math.PI*t)*28
   }
   ball(c,...pos,variant,8,p*14);

  }
  score(bat?'You run':'You field',undefined,outs+' out'+(outs===1?'':'s')+'  /  In play');
  G.animate({eventKind:'force',eventSide:!bat,kicker:bat?swings[i]:pitches[i],title:'Ground ball',body:'A grounder to '+name+'. Watch the throw to '+names[k]+'.',duration:1.81,draw:field,done(){
   for(let j=0;j<k;j++)r[j]=lineup[j];
   takeOut(summary,c=>field(c,1),{kind:'force',base:k,id:lineup[k],putout:cover,assists:[f]})
  }})
 }
 function contact(i,kind,repeated){
  const deep=rand()<carryRate(i,kind,repeated,G.tactics?.response);
  const loft=rand()<loftRate(deep);
  if(!loft&&rand()<fieldedRate(deep))return infield(i,deep);
  const caught=loft&&rand()<catchRate(deep);
  const homer=!caught&&loft&&deep&&rand()<homeRate();
  const f=pick([6,8,8,7]),j=f-6;
  const dest=fieldSpot(f,loft);
  if(caught&&rand()<dropRisk(deep,f))return missedOut('dropped-fly',f,dest)
  if(homer)dest[1]=-35;
  const spots=[[451,495],[425,568],[523,426],[530,312],[300,409],[426,258],[151,176],[400,97],[674,173]];
  spots[f]=homer?[dest[0],58]:[dest[0]+(f===6?-15:15),dest[1]-14];
  if(f===6)spots[5]=[299,286],spots[3]=[434,257];
  const fName=['left','center','right'][j],uid=nums[f],b=batter;
  let start=[b,...r],to=[[560,421],[409,282],[277,438],[412,572]];

  const source=r[1]?2:r[0]?1:0;
  const main=start[source],end=source+1;
  const receiver=[2,5,4,1][end];
  // If the lead runner can end the game at home there is no trailing
  // out available after that run. Offer a direct or cutoff throw home.
  const winningRun=bottom()&&inning>=regulation&&them+Number(!!r[2])===us;
  const canStretch=source===2&&!r[0]&&!winningRun;
  const single=!deep&&!loft&&!r.some(Boolean);
  const already=r[2]?1:0;
  function ground(c,p,custom=null,def=null,active=false){
   fieldView(c);
   if(soft){circle(c,412,434,30,null,'#ffffffcd',2)}
   for(let n=0;n<9;n++){
    let a=def&&def[n]||lerp(fielders[n],spots[n],ease(p));
    marker(c,...a,n===0?number():nums[n],!bat,15,active&&n===f&&!bat)
   }
   for(let n=0;n<4;n++){
    if(!start[n])continue;
    let a=custom&&custom[n]||lerp(n?D[n-1]:H,to[n],p);
    if(n===3&&p>=1&&!caught)continue;
    if(n===2&&p<1&&!homer)a=p<.91?lerp(D[1],D[2],p/.91):lerp(D[2],to[2],(p-.91)/.09);
    if(caught&&n>0)a=lerp(D[n-1],to[n],Math.sin(p*Math.PI)*.16);
    if(caught&&n===0&&p>.925){c.save();c.globalAlpha*=1-ease((p-.925)/.075)}
    if(!homer||n===0||a[1]<H[1])marker(c,...a,start[n],bat,16,active&&n===source&&bat);
    if(caught&&n===0&&p>.925)c.restore()
   }
  }
  function flight(c,a,b,p,high,bounce=false){
   const arc=t=>{let v=lerp(a,b,t);v[1]-=high*(bounce?Math.abs(Math.sin(t*Math.PI*1.95))*(1-.6*t):Math.sin(t*Math.PI));return v};
   let pos=arc(p),height=Math.sin(p*Math.PI);
   let q=lerp(a,b,p);circle(c,...q,7,'#18200d63');
   for(let k=0;k<6;k++){let a=arc(clamp(p-k*.014)),b=arc(clamp(p-(k+1)*.014));line(c,...a,...b,'rgba(255,247,195,'+(.77-k*.114)+')',9-k)}
   ball(c,...pos,variant,8+height*3,p*11)
  }
  const hop=caught||homer?0:loft?.72:.46;
  const arrival=caught?.82:homer?.95:.89;
  function fly(c,p,clean=false){
   const t=clamp(p/arrival),positions={},runners=[];
   if(caught){
    // The batter pulls up before reaching first. Existing runners return.
    runners[0]=lerp(H,D[0],.69*ease(t));
    positions[f]=lerp(fielders[f],spots[f],ease(t/.915))
   }else if(!homer){
    // Reach the rolling ball after it bounces, never on the fly.
    positions[f]=lerp(fielders[f],spots[f],ease((t-.10)/.9));
    if(single)runners[0]=lerp(H,D[0],clamp(t*1.045))
   }
   if(homer)for(let k=0;k<4;k++)runners[k]=lerp(k?D[k-1]:H,D[k],t);
   ground(c,t,runners,positions);
   hitFlight(c,H,dest,t,loft?96:34,hop);
   if(caught&&t>=1){
    const k=clamp((p-arrival)/(1-arrival));
    c.save();c.globalAlpha*=1-ease(k);
    circle(c,...dest,11+k*29,null,'#fff',3);c.restore();
    if(p<1)box(c,'CAUGHT  /  #'+uid,dest[0],dest[1]+61,bat?'#ffb49f':mint,18)
   }

   if(t===1&&already&&!caught&&!homer)crossPlate(c,start[3],(p-arrival)/.105);
   if(clean!==true&&!caught&&!homer&&!single&&t>hop)
    contactCard(c,(t-hop)/.13,'BASE HIT','#'+uid+' fields it on a bounce.',sky)
  }
  score(bat?'You run':'You field',undefined,outs+' out'+(outs===1?'':'s')+'  /  In play');
  G.animate({eventKind:caught?'catch':homer?'home-run':'hit',eventSide:caught?!bat:bat,contact:'field',kicker:bat?swings[i]:pitches[i],title:loft?'Deep to '+fName:'Through the gap',body:loft?'The ball is carrying. Can #'+uid+' get there?':'A bouncing hit into '+fName+' field. Watch the runners.',duration:loft?2.5:1.95,draw:fly,done(){
   if(!caught)plate(homer?'homer':'hit');
   if(homer){
    const n=start.filter(Boolean).length,report='Home run! '+n+' run'+(n===1?'':'s')+' scored.';
    r=[0,0,0];start.filter(Boolean).forEach(id=>scoreRun(id));score(bat?'You score':G.name(false)+' score',undefined,outText()+'  /  Home run');
    function circuit(c,p){
     const paths=[];
     for(let m=0;m<3;m++){
      const distance=Math.min(3,m+3*clamp(p/.935)),leg=Math.min(2,Math.floor(distance));
      paths[m]=lerp(D[leg],D[leg+1],distance-leg)
     }
     ground(c,1,paths);
     // Mark each scoring runner, even on a bases-loaded home run.
     for(let m=3;m>=0;m--){
      const elapsed=p-(3-m)*.935/3;
      if(start[m]&&elapsed>=0&&(m===0||elapsed<.28)){
       c.save();if(m)c.globalAlpha*=1-ease((elapsed-.18)/.10);
       crossPlate(c,start[m],elapsed/.055);c.restore()
      }
     }
     contactCard(c,p/.12,n===4?'GRAND SLAM!':'HOME RUN!',who()+' score '+n+' run'+(n===1?'':'s')+'.',bat?mint:'#ffad99',true)
    }
    G.note({headline:n===4?'GRAND SLAM!':walkoff()?'WALK-OFF HOME RUN!':'HOME RUN!',tag:who().toUpperCase()+'   /   '+outText().toUpperCase(),detail:who()+' score '+n+' run'+(n===1?'':'s')+'. Bases empty.',tone:bat?'good':'bad'});
    return G.animate({contact:'homer',kicker:who()+'  /  #'+b,title:n===4?'Grand slam!':'Home run!',body:report+' Outs stay at '+outs+'.',duration:1.95,draw:circuit,done(){wrap(report,c=>circuit(c,1))}})
   }
   if(caught)return takeOut('#'+uid+' makes the catch in '+fName+' field.',c=>fly(c,1),{kind:'catch',zone:fName,id:b,putout:f})
   if(already)scoreRun(start[3]);r=[b,start[1],start[2]];B=S=0;
   if(single){
    const result='Single to '+fName+' field. #'+b+' stops at first.';
    score(bat?'You bat':'You pitch',undefined,outText()+'  /  Runner on first');
    G.note({headline:'SINGLE!',tag:who().toUpperCase()+'   /   SAFE AT FIRST',detail:result,tone:bat?'good':'bad'});
    return G.animate({contact:'single',kicker:who()+'  /  '+outText(),title:'Safe at first',body:result+' No out on the play.',duration:1.3,draw(c,p){
     fly(c,1);
     circle(c,...D[0],23+5*ease(p),null,bat?mint:sky,3);
     contactCard(c,p/.14,'SINGLE!','#'+b+' is safe at first.',bat?mint:sky,true)
    },done(){wrap(result+' Outs stay at '+outs+'.',c=>fly(c,1))}})
   }
   if(walkoff()){
    const text='The runner from third scores on the hit!';
    score(bat?'You score':G.name(false)+' score',undefined,'Winning run');
    return G.result({top:true,headline:'WALK-OFF HIT!',tag:who().toUpperCase()+'   /   RUN SCORES',detail:text,tone:bat?'good':'bad',duration:1.55},c=>fly(c,1,true),()=>wrap(text,c=>fly(c,1)))
   }
   G.note({headline:already?'RUN SCORES!':'BASE HIT',tag:who().toUpperCase()+'   /   '+fName.toUpperCase()+' FIELD',detail:(already?'A run is in. ':'')+'#'+main+' rounds '+names[source]+'.',tone:bat?'good':'bad'});
   G.report?.('Hit to '+fName+' field. '+(already?'A run scores. ':'')+'#'+main+' '+(bat?'rounds '+names[source]:end===3?'heads home':'goes for '+names[end])+'.');
   const target=D[end],dist=Math.hypot(dest[0]-target[0],dest[1]-target[1]);
   const tagEdge=.07*form(field(f),3)+(end===3?.07*form(field(1),5):0)-.085*form(byNumber(main),4);
   const tagChance=clamp(directRate(dist,deep,loft)+tagEdge), relayChance=clamp((dist>360?.63:.35)+tagEdge);
   const cutPlayer=f===6&&receiver!==5?5:3;
   const trail=canStretch&&!bat;
   const offLine=[tossRisk(dist,false,end,f),trail?tossRisk(Math.hypot(dest[0]-D[1][0],dest[1]-D[1][1]),false,1,f):tossRisk(dist,true,end,cutPlayer)]
   const errorOdds=h=>offLine[h]*(h?trail?secondOut:relayChance:tagChance)
   const clean=h=>(h?trail?secondOut:relayChance:tagChance)*(1-offLine[h])
   // Before a send, the opponent's direct / relay decision is unresolved.
   // Compare integrates both options. No throw is sampled until the call.
   const relayShare=dist>360?.46:.19;
   const combined=chance=>mix(chance(0),chance(1),relayShare);
   const throwForecast=bat?{
    metric:'Runner stays safe',
    note:'Holding keeps #'+main+' safe at '+names[source]+'. Sending the runner risks a tag for the chance to '+(end===3?'score.':'reach '+names[end]+'.')
   }:canStretch?{
    metric:'Chance of an out',
    note:outs<2?'A throw to second lets the run score, even if you get the out. Throw home to try to stop it.':'With two outs, a tag at second must beat #'+main+' to home to erase the run. A later tag still ends the inning, but the run counts.'
   }:{metric:'Chance of an out',note:'Both throws target #'+main+' at '+names[end]+'. A direct throw depends on the hit and distance. A cutoff uses an infielder to relay the ball.'};
   function threat(h){
    if(bat)return h?{p:1,detail:'Hold safely. No extra base on this play.'}:{p:1-combined(clean),detail:rateText(combined(clean))+' tagged out · '+rateText(combined(errorOdds))+' throwing error · '+rateText(relayShare)+' relay.'};
    if(canStretch){
     const stop=h?stopAtSecond()*(1-offLine[1]):clean(0);
     return {p:clean(h),detail:rateText(stop)+' stop the run · '+rateText(1-stop)+' run scores · '+rateText(errorOdds(h))+' throwing error'}
    }
    const p=clean(h);
    return {p,detail:rateText(1-p)+' safe at '+names[end]+' · '+rateText(errorOdds(h))+' throwing error'}
   }
   const tagRisk=tagChance>.61?'Short throw':tagChance<.43?'Long throw':'Close race';
   const toward=end===3?'home':'to '+names[end];
   const message=already?'Base hit. One run is in. ':'Base hit. ';
   let options=bat?[
    ['Send #'+main+' '+toward,'Risk an out to take the extra base.',end],
    ['Hold at '+names[source],'Keep #'+main+' safe for the next hitter.',source]
   ]:[
    ['Throw '+toward,'Try to tag #'+main+' before the runner arrives.',end],
    canStretch?['Throw to second','Tag the trailing batter. The lead run could score.',1]:
    ['Use the cutoff','Go through an infielder. More accurate, but slower.',end]
   ];
   function stopped(c,h){
    ground(c,1,null,null,true);
    if(already)crossPlate(c,start[3],1);
    if(!bat||h===0)arrow(c,...to[source],...target,gold,4,true);
    if(h>=0&&!bat){if(h===1&&!canStretch){let m=lerp(dest,target,.48);arrow(c,...dest,...m,sky,4,true);arrow(c,...m,...target,sky,4,true);circle(c,...m,7,sky,'#08213a',2)}
     else arrow(c,...dest,...D[options[h][2]],sky,4,true)}
    ball(c,...dest,variant,8);
    contactCard(c,1,already?'RUN SCORES!':'BASE HIT',already?who()+' score on the hit.':'#'+uid+' fields it on a bounce.',already?(bat?mint:'#ffad99'):sky);
    box(c,bat?'#'+main+' rounding '+names[source]:'#'+uid+' has the ball',412,39,'#fff',17)
   }
   score(bat?'You run':'You field',undefined,outs+' out'+(outs===1?'':'s')+'  /  '+tagRisk);
   if(!bat&&rand()<(.18+.3*tagChance))return throwIt(1,true);
   G.turn({grid:grid(bat?byNumber(main):field(f)),coach:strategy({home:end===3,trail:canStretch}),...throwForecast,kicker:fName+' field  /  #'+uid+' has it',title:bat?'Send the runner?':'Where’s the throw?',body:message+(bat?'#'+main+' is rounding '+names[source]+'. '+tagRisk+' to '+names[end]+'.':'#'+main+' is going '+toward+'. '+(canStretch?'The batter is trying for second.':tagRisk+' from '+fName+' field.')),
    choices:options.map(([name,desc,k],h)=>{
     const forecast=threat(h);
     return {...forecast,name,desc,icon:c=>icon(c,k,true),run:()=>throwIt(h)}
    }),draw:stopped});
   function throwIt(h,opponentHolds=false){
    const hold=opponentHolds||bat&&h===1,other=trail&&h===1;
    const cut=!hold&&(bat?rand()<relayShare:!canStretch&&h===1);
    const risk=hold?1:rand();
    const runner=other?0:source,k=other?1:end,aim=D[k],tagger=other?5:receiver,inTime=risk<(other?secondOut:cut?relayChance:tagChance);
    const wild=!hold&&inTime&&rand()<offLine[+(cut||other)],tagged=inTime&&!wild;
    const miss=[aim[0]+(aim[0]>412?89:aim[0]<412?-89:dest[0]<412?85:-85),aim[1]+(k===3?33:72)]
    const time=other?risk*tagRange+tagDelay:.0;
    const primaryTime=tagged?.70:.94,arrival=other?(tagged?.68:.95):primaryTime;
    const runCounts=other&&(!tagged||outs<2||time>plateTime);
    const stretches=canStretch&&!bat;
    const snap=other?runCounts?.59:.94:.817;
    const cutPos=lerp(dest,aim,.47);
    function throwFrame(c,p){
     let zoom=1+(wild?.46:1.04)*ease((p-.35)/.43);
     let center=[Math.max(230,Math.min(590,aim[0])),Math.min(474,aim[1])];
     c.save();c.translate(412,320);c.scale(zoom,zoom);c.translate(-mix(412,center[0],clamp(zoom-1)), -mix(320,center[1],clamp(zoom-1)));
     let a=[],pos={};
     let finish=tagged?lerp(to[runner],aim,.90):aim;
     a[runner]=lerp(to[runner],finish,clamp(p/.816));
     if(other)a[source]=lerp(to[source],target,clamp(p/snap));
     else if(stretches)a[0]=lerp(to[0],D[1],clamp(p/.89));
     const cover=lerp(spots[tagger],[aim[0]+18,aim[1]-12],ease(p/.52));
     pos[tagger]=cover;
     if(cut&&cutPlayer!==tagger)pos[cutPlayer]=lerp(spots[cutPlayer],cutPos,ease(p/.3));
     ground(c,1,a,pos);
     let point=lerp(cover,a[runner],.5);
     if(wild){
      const missAt=lerp(aim,miss,.53)
      if(cut&&p<.35)flight(c,dest,cutPos,p/.35,30)
      else if(p<.69)flight(c,cut?cutPos:dest,missAt,cut?(p-.35)/.34:p/.69,42)
      else{
       skipBall(c,missAt,miss,(p-.69)/.31,21)
       box(c,'Wide of the tag',aim[0],aim[1]-65,gold,16)
      }
     }else if(p<=arrival){
      if(cut){if(p<.40)flight(c,dest,cutPos,p/.4,30);else flight(c,cutPos,point,clamp((p-.4)/(arrival-.4)),30)}
      else flight(c,dest,point,clamp(p/arrival),48)
     }else ball(c,...point,variant,6.5);
     c.restore();

    }
    if(hold){
     const result=(opponentHolds?message+who()+' held #':'You held #')+main+' at '+names[source]+'. The next batter is up.';
     G.note({headline:'RUNNER HELD',tag:who().toUpperCase()+'   /   '+outText().toUpperCase(),detail:'#'+main+' stays safe at '+names[source]+'.',tone:'neutral'});
     return G.animate({eventKind:'hold',eventSide:bat,contact:'hold',kicker:who()+'  /  '+outText(),title:'Runner held',body:result,duration:1.15,draw(c,p){
      const runners=[];runners[source]=lerp(to[source],D[source],ease(p/.42));ground(c,1,runners);
      ball(c,...dest,variant,8);circle(c,...D[source],24,null,mint,3);
      contactCard(c,p/.18,'RUNNER HELD','#'+main+' stays at '+names[source]+'.',mint,true)
     },done(){wrap(result,c=>stopped(c,-1))}})
    }
    G.animate({eventKind:wild?'outfield-throw':cut?'cutoff':'direct-throw',eventSide:!bat,kicker:options[h][0],title:k===3?'Play at the plate':'Race to '+names[k],body:cut?'The throw goes through the infield. Watch the tag.':'Can #'+nums[tagger]+' tag #'+start[runner]+' in time?',duration:2.23,draw:throwFrame,done(){
     r[runner]=0;
     if(other){r[source]=0;if(runCounts)scoreRun(start[source])}
     else if(stretches){r[0]=0;r[1]=b}
     if(!tagged){
      if(k===3){scoreRun(start[runner],!wild,wild)}
      else{
       r[k]=start[runner];
       if(!wild&&runner===0&&!other)G.stat(byNumber(b),{doubles:1});
      }
     }
     const summary=(tagged?'Out':'Safe')+' at '+names[k]+'. '+(other?(runCounts?'The lead run scores.':'The tag beats the run.'):k===3?(tagged?'The tag saves a run.':'The throw is late.'):(tagged?'The throw beats #'+start[runner]+'.':'#'+start[runner]+' beats the tag.'));
     if(wild){
      const gotRun=k===3||runCounts
      return errorCue('THROWING ERROR',cut?cutPlayer:f,'#'+start[runner]+' safe at '+names[k]+'. '+(gotRun?'A run scores.':'Extra base on the throw.'),throwFrame,'outfield-throw',gotRun,k!==1)
     }
     if(tagged)return takeOut(summary,c=>throwFrame(c,1),{kind:'tag',base:k,id:start[runner],runs:already+Number(runCounts),erased:other&&!runCounts,putout:tagger,assists:cut?[f,cutPlayer]:[f]});
     const run=k===3||runCounts,whoSafe='#'+start[runner]+' beats the throw.';
     const text=runCounts?'The lead runner scores. #'+b+' is safe at second.':k===3?whoSafe+' '+who()+' score.':whoSafe+' '+bases()+'.';
     const headline=walkoff()?'WALK-OFF RUN!':runCounts?'RUN SCORES!':'SAFE AT '+names[k].toUpperCase()+'!';
     const cue={headline,top:k===3,tag:who().toUpperCase()+'   /   '+outText().toUpperCase()+'   /   NO OUT ADDED',detail:text,tone:bat?'good':'bad',duration:run?1.65:1.23};
     score(run?(bat?'You score':G.name(false)+' score'):'Safe',undefined,outText()+'  /  Safe at '+names[k]);
     G.result(cue,c=>throwFrame(c,1),()=>wrap(summary,c=>throwFrame(c,1)))
    }})
   }
  }})
 }
 if(G.tactics?.preview){
  bat=false;
  return G.tactics.grid((group,read)=>{
   let p=0;
   const types=groups[group],lineup=order();
   for(const hitter of lineup){
    batter=hitter.number;
    matchup=matchupForPitch();
    for(const i of types){
     const r=pitchRates(i,0,0,0,0,read);
     p+=r.strike+r.foul
    }
   }
   return p/(lineup.length*types.length)
  })
 }
 startHalf();turn()
});
})();
}
if(typeof module!=='undefined'&&module.exports)module.exports=liveDiamond;
if(typeof globalThis!=='undefined')globalThis.liveDiamond=liveDiamond;
