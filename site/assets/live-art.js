/* Canvas choreography and result bands. Only the committed film drives playback. */
export function liveArt(input, createCanvas, crests=[], reduced=false) {
const kit=globalThis.LiveFilm.colors(input.teams);
const sport=[input.sportKey,null,input.sportKey.replace(/^(mens|womens)-/,'').replace('softball','baseball')];
const name=ours=>globalThis.LiveFilm.club(input,+!ours);
function crest(c,ours,x,y,size){
 const img=crests[+!ours];
 if(img?.width)c.drawImage(img,x-size/2,y-size/2,size,size);
 else {circle(c,x,y,size*.38,kit[+!ours],'white',2);label(c,name(ours).slice(0,1),x,y,size*.41,'white')}
}
const blue=kit[0],sky='#78D2FF',gold='#FFCA58',mint='#5CF2C0';
const clamp=p=>Math.max(0,Math.min(1,p)),mix=(x,y,p)=>x+(y-x)*p,lerp=(a,b,p)=>a.map((x,i)=>mix(x,b[i],p)),ease=p=>clamp(p)**2*(3-2*clamp(p));
function circle(c,x,y,r,f,s,w=1){c.beginPath();c.arc(x,y,r,0,Math.PI*2);paint(c,f,s,w)}
function rect(c,x,y,w,h,f,r=0,s=null,l=1){c.beginPath();if(r)c.roundRect(x,y,w,h,r);else c.rect(x,y,w,h);paint(c,f,s,l)}
function paint(c,f,s,w){if(f){c.fillStyle=f;c.fill()}if(s){c.strokeStyle=s;c.lineWidth=w;c.stroke()}}
function line(c,x,y,X,Y,k,w=2,d=false){c.save();if(d)c.setLineDash([w*2.1,w*1.9]);c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);paint(c,null,k,w);c.restore()}
function arrow(c,x,y,X,Y,k=gold,w=4,d=false){c.save();c.translate(x,y);c.rotate(Math.atan2(Y-y,X-x));let l=Math.hypot(X-x,Y-y),a=Math.min(l*.45,3.6*w);line(c,0,0,l-a*.64,0,k,w,d);c.beginPath();c.moveTo(l,0);c.lineTo(l-a,-a*.55);c.lineTo(l-a*.74,0);c.lineTo(l-a,a*.55);c.closePath();paint(c,k);c.restore()}
function label(c,s,x,y,n=16,k='#fff',a='center',wt=700){c.font=wt+' '+n+'px Arial,sans-serif';c.fillStyle=k;c.textAlign=a;c.textBaseline='middle';c.fillText(s,x,y)}
function marker(c,x,y,no,ours=true,r=16,hi=false){
 const color=kit[+!ours], ink=[1,3,5].reduce((n,i,j)=>n+[.2126,.7152,.0722][j]*(parseInt(color.slice(i,i+2),16)/255)**2.2,0)>.18?'#061323':'#fff';
 c.save();c.translate(x,y);if(hi){circle(c,0,0,r+7,'#ffce483d',gold,2.6)}
 circle(c,1,2.8,r+1.6,'#03142761');circle(c,0,0,r+1.2,ours?'#f7fbff':'#30214e');
 circle(c,0,0,r-.6,kit[+!ours],ours?sky:'#f8c858',r*.135);circle(c,0,0,r-3.3,null,ours?'#4362a5':'#efe8f4',.8);
 label(c,''+no,0,1,r*(String(no).length>2?.74:1.01),ink,'center',900);c.restore()
}
function ball(c,x,y,type='football',r=8,a=0){
 c.save();c.translate(x,y);c.rotate(a);c.scale(r,r);if(type==='football')c.scale(1.3,.81);
 let k=type==='football'?'#98401f':type==='basketball'?'#fe8929':type==='softball'?'#f0fc37':type==='volleyball'?'#ffe485':'#fffdf9';
 circle(c,0,.09,1.11,'#06122360');circle(c,0,0,1,k,'#182137',.1);
 c.save();c.clip();
 if(type==='soccer'){for(let i=0;i<5;i++){circle(c,0,1.02,.31,'#0f1624');line(c,0,.24,0,.81,'#576578',.05);c.rotate(Math.PI*.4)}circle(c,0,0,.33,'#142235')}
 else if(type==='football'){for(let z of [-.7,.7])line(c,z,-1,z,1,'#eee2ce',.16);line(c,-.4,0,.4,0,'#fff',.106);for(let z=-.3;z<=.31;z+=.2)line(c,z,-.2,z,.2,'#fff',.09)}
 else if(type==='volleyball'){for(let i=0;i<3;i++){c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(.64,.02,.88,.9);paint(c,null,'#2269b6',.37);c.rotate(2.0944)}}
 else{for(let z of [-1,1]){c.beginPath();c.moveTo(z*.7,-1);c.quadraticCurveTo(z*.017,0,z*.7,1);paint(c,null,type==='basketball'?'#4a2617':'#d63242',.108)}
 if(type==='basketball'){line(c,0,-1,0,1,'#4a2617',.10);line(c,-1,0,1,0,'#4a2617',.10)}}
 let g=c.createRadialGradient(-.4,-.5,.06,0,0,1.2);g.addColorStop(0,'#ffffff66');g.addColorStop(.5,'#fff0');g.addColorStop(1,'#020a2066');circle(c,0,0,1,g);c.restore();c.restore()
}
const eventColors={good:'#63f2bd',bad:'#ff917c',trade:'#ffd365',neutral:'#8fdcff'};
function resultBand(c,b,p){
 const tone=b.tone||'neutral',paint=eventColors[tone]||sky;
 const blend={good:'#064839',bad:'#62283b',trade:'#523714',neutral:'#123965'}[tone]||'#143764';
 const t=1-Math.pow(1-clamp(p/.22),3),snap=Math.sin(Math.PI*clamp(p/.29));
 const y=b.top?0:454;
 c.save();c.translate(0,y+(b.top?-1:1)*(1-t)*196);
 const base=c.createLinearGradient(0,0,824,140);
 base.addColorStop(0,blend);base.addColorStop(.37,'#0a203b');base.addColorStop(1,'#051527');
 rect(c,0,0,824,186,base);
 rect(c,0,b.top?181:0,824,5,paint);
 c.save();c.beginPath();c.rect(0,5,824,176);c.clip();
 c.transform(1,0,-.22,1,0,0);
 for(let i=0;i<7;i++)rect(c,724+22*i,0,9,186,'#ffffff07');
 rect(c,-15,0,218,186,paint);
 rect(c,209,0,4,186,paint);rect(c,218,0,2,186,'#ffffff52');
 for(let x=0;x<200;x+=22)rect(c,x,0,7,186,'#ffffff16');
 const trail=1060*ease(p/.48)-150;
 rect(c,trail,0,45,186,'#ffffff0b');rect(c,trail+48,0,9,186,'#ffffff0c');
 c.restore();
 c.textAlign='center';c.textBaseline='middle';
 if(b.badge!==undefined){
  c.save();c.translate(91,91);c.scale(1+.075*snap,1+.075*snap);
  c.fillStyle='#071d32';c.font='83px Impact,"Arial Black",sans-serif';c.fillText(String(b.badge),1,-12,146);
  c.font='900 19px Arial,sans-serif';c.fillText(b.unit||'YARDS',-5,42,137);c.restore()
 }else{
  c.save();c.translate(89,91);c.scale(1+.09*snap,1+.09*snap);
  circle(c,0,0,59,'#092340');circle(c,0,0,53,null,'#ffffff38',2);
  for(let j=0;j<2;j++){
   c.save();c.rotate((j?1:-1)*(1-t)*1.6+(j?Math.PI:0));
   c.beginPath();c.arc(0,0,65,-.4,1.6);c.strokeStyle='#092340';c.lineWidth=3;c.stroke();c.restore()
  }
  ball(c,0,0,sport[0]==='softball'?'softball':sport[2],37,-.34+(1-t)*1.8);c.restore()
 }
 c.save();c.translate(-28*(1-t),0);
 c.fillStyle=paint;c.textAlign='left';c.font='900 20px Arial,sans-serif';
 c.fillText(b.tag.toUpperCase(),233,37,558);
 c.save();c.translate(221,96);c.transform(1,0,-.072,1,0,0);
 c.font='74px Impact,"Arial Black",sans-serif';c.fillStyle='#ffffff';
 c.fillText(b.headline.toUpperCase(),0,0,573);c.restore();
 c.font='700 22px Arial,sans-serif';c.fillStyle='#ecf6ff';c.fillText(b.detail,208,153,593);
 c.restore();c.restore()
}
function describeShift(ch,scoreline){
 const {type,ours}=ch,club=name(ours),last=name(!ours);
 const [us,them,phase]=scoreline;
 let tag,headline,line,body,persistent,duration;
 switch(type){
 case 'inning':
  tag='THREE OUTS   /   '+(ch.extra?'EXTRAS   /   ':'')+ch.next.toUpperCase();
  headline=ours?'YOU BAT':'YOU PITCH';
  line=club+' at bat   •   Bases empty';
  body=ours?'The '+name(false)+' take the field. Choose how #'+ch.up+' handles the first pitch.':'The '+name(true)+' take the field. Pick a pitch for #'+ch.pitcher+' to throw.';
  persistent=ch.next+'  /  '+(ours?'You bat':'You pitch')+'  /  #'+(ours?ch.up:ch.pitcher);
  duration=2.25;break;
 case 'drive':
  tag=ch.result.toUpperCase();
  headline=ours?'YOUR BALL':'YOU DEFEND';
  line=club+'   •   '+ch.down+'   •   '+ch.spot;
  body=ch.body;
  persistent=club+' ball  /  '+(ours?'You attack':'You defend')+'  /  '+ch.down;
  duration=1.84;break;
 case 'possession':
  tag=ch.ot?'OVERTIME   /   '+phase.split('•').at(-1).trim():ch.points?last.toUpperCase()+'   +'+ch.points+'   /   INBOUND':'DEFENSIVE REBOUND   /   #'+ch.rebounder;
  headline=ours?'YOUR BALL':'YOU DEFEND';line=club+' ball   •   #'+ch.handler+' brings it up';
  body=(ch.ot?'Tied at the buzzer. ':ch.points?'The '+last+' score. ':'The '+club+' grab the miss. ')+(ours?'Choose how to attack the basket.':'Choose how to stop the '+name(false)+'.');
  persistent=(ch.ot?'Overtime  /  ':'')+club+' ball  /  '+(ours?'You attack':'You defend');
  if(ch.steal){
   tag='STEAL   /   '+club.toUpperCase()+' #'+ch.rebounder;
   body=club+' #'+ch.rebounder+' takes the ball. '+(ours?'Attack the other basket.':'Get back on defense.');
  }
  duration=ch.ot?2.24:1.74;break;
 case 'serve':{
  const point=ch.point, n='SET '+ch.set;
  tag=ch.newSet?n+'   /   FIRST SERVE':(ch.changed?'SERVE CHANGES':'SAME SERVER')+'   /   '+(point?point.toUpperCase():n);
  headline=ours?'YOU SERVE':'YOU RECEIVE';line=club+' #'+ch.server+' serves '+(ch.newSet?'first':'next');
  body=(ch.newSet?'The '+club+' start set '+ch.set+'. ':'The '+club+' win the point'+(ch.changed?' and rotate one spot. ':'. '))+
   (point?'One more point wins the '+(point==='Match point'?'match.':'set.'):(ours?'Choose a serve.':'Set up to receive.'));
  persistent=club+' #'+ch.server+' serves  /  '+(ours?'You serve':'You receive');
  duration=ch.newSet?1.65:ch.changed?1.64:1.15;break}
 }
 return {type,ours,tag,headline,line,body,persistent,duration,us,them}
}
function ribbon(c,b,p){
 const leave=b.type==='possession'?ease((p-.73)/.18):b.type==='drive'?ease((p-.81)/.18):0;
 const pop=(1-(1-clamp(p/.23))**3)*(1-leave),accent=b.ours?sky:gold;
 c.save();c.translate(0,482+186*(1-pop));
 const shade=c.createLinearGradient(0,-24,0,140);
 shade.addColorStop(0,'#07142500');shade.addColorStop(.16,'#051326');shade.addColorStop(1,'#0a203b');
 rect(c,0,-24,824,183,shade);rect(c,0,0,824,4,accent);
 c.save();c.transform(1,0,-.21,1,0,0);
 rect(c,-10,4,174,156,b.ours?'#112f64':'#3d2b6c');
 for(let i=0;i<4;i++)rect(c,147-i*19,4,7,156,'#ffffff0a');
 rect(c,164,4,5,156,accent);rect(c,172,4,5,156,b.ours?'#2861a8':'#8661ba');
 rect(c,603,4,280,156,'#ffffff0c');rect(c,603,4,2,156,'#ffffff24');
 c.restore();
 crest(c,b.ours,74,80,116+10*Math.sin(Math.PI*ease(p/.4)));
 c.save();c.translate(-32*(1-pop),0);
 c.textAlign='left';c.textBaseline='middle';c.fillStyle=accent;
 c.font='900 17px Arial, sans-serif';c.fillText(b.tag,190,30,391);
 c.save();c.translate(181,80);c.transform(1,0,-.08,1,0,0);
 c.fillStyle='#fff';c.textAlign='left';c.textBaseline='middle';
 c.font='64px Impact, "Arial Black", sans-serif';c.fillText(b.headline,0,0,395);c.restore();
 label(c,b.line,177,130,21,'#e3efff','left',700);c.restore();
 for(let i=0;i<2;i++){
  const home=i===0,on=home===b.ours,y=53+i*58,t=home?sky:gold;
  if(on)rect(c,609,y-24,203,48,home?'#163966':'#422f66',6);
  rect(c,609,y-18,5,36,t,2);
  label(c,name(home).toUpperCase().slice(0,13),626,y+1,16,on?'#fff':'#c7d4e8','left',900);
  label(c,home?b.us:b.them,799,y+1,31,on?t:'#fff','right',900)
 }
 c.restore()
}

function transition(change,scoreline,done){
 const cue=describeShift(change,scoreline);
 return {shift:cue,kicker:cue.tag,title:cue.headline[0]+cue.headline.slice(1).toLowerCase(),body:cue.body,duration:cue.duration,
  draw(c,p){const t=reduced?({drive:.8,possession:.52}[cue.type]??1):p;c.save();change.draw(c,t);c.restore();ribbon(c,cue,t)},done};
}
return {createCanvas,marker,ball,arrow,line,circle,rect,label,mix,clamp,lerp,ease,blue,sky,gold,mint,crest,banner:resultBand,transition,reduced};
}
