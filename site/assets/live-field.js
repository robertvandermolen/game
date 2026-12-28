/* Week 7 • regulation football and soccer. The timeline owns entropy
 * and consent. Drawing callbacks never resolve a play or advance a clock. */
function liveField(register,createCanvas){
// football
(function(){
'use strict';
register('football',function(G){
 const {marker,ball,arrow,line,circle,rect,label,mix,clamp,lerp,ease,rand,pick,sky,gold,mint}=G;
 const downs=['','1st','2nd','3rd','4th'], step=11.8, white='#fff',cyan='#9cffff',accent='#ffe272';
 const portion=(p,a,b)=>clamp((p-a)/(b-a)),int=(a,b)=>a+Math.floor(rand()*(b-a+1));
 const yard=(s,y)=>Math.min(242,424-step*s.y)+step*y;
 const down=s=>downs[s.n]+' & '+(s.to===0?'goal':s.y-s.to);
 const Q=900,points=[0,0],periods=[[0,0,0,0],[0,0,0,0]];
 let q=1,time=Q,opening=null,ot=0,otLead=false,leg=0,series=0,notes=[],story='';
 const team=G.name,side=us=>us?0:1;
 const slot=(us,id)=>G.lineup(us)[id],shirt=(us,id)=>slot(us,id).number;
 const offense=[0,1,2,3,5,4,6,7,8,9,10],defenseSlots=[18,19,15,16,17,20,21,11,12,13,14];
 const coverSlots=[18,19,20,11,15,16,17,21,12,13],protectSlots=[2,3,6,7,8,9,10,5,4,0];
 // Keep painted end zones and lettering readable even in white uniforms.
 const paintKit=ours=>'#'+[1,3,5].map(offset=>Math.round(.45*parseInt(
  G.color(ours).slice(offset,offset+2),16)).toString(16).padStart(2,'0')).join('');
 const visitor=team(!G.home),tossCall=visitor+' call tails';
 const faces=team(G.home)+' are heads. '+visitor+' are tails.';
 let wonToss=false;
 // Arrays are in student, opponent order until the season adapter orients them.
 const twoPoints=[0,0];
 Object.assign(G.details,{quarters:4,overtimes:0,periods,twoPoints});
 const record=(us,id,changes)=>G.stat(slot(us,id),changes);
 const snap=(us,ids)=>ids.forEach(id=>record(us,id,{snaps:1}));
 function specialSnap(us,kind){
  if(kind==='kick'||kind==='punt'){
   snap(us,coverSlots.concat(kind==='kick'?22:23));
   snap(!us,protectSlots.concat(1));
  }else{
   const holder=kind==='fg'||kind==='pat'?0:1;
   snap(us,kind==='two'?offense:[kind==='blockedPunt'?23:22,holder,...offense.slice(2)]);
   snap(!us,defenseSlots);
  }
 }
 // An accepted flag cancels the play. Only a declined flag reaches here.
 function scrimmage(m,td,safety){
  const {s,run,k,gain,miss,sack,pickoff,fumble,stop}=m,us=s.us;
  const thrown=!run&&k!==2&&!sack;
  snap(us,offense);snap(!us,defenseSlots);
  if(sack||thrown)for(let j=6;j<=10;j++)record(us,j,{passBlockSnaps:1});
  if(sack){
   record(!us,defenseSlots[stop],{sacks:1});
   record(us,8,{sacksAllowed:1})
  }else if(thrown){
   const caught=!miss;
   record(us,0,{passAttempts:1,passCompletions:+caught,passYards:caught?gain:0,passTd:+td,interceptionsThrown:+pickoff});
   record(us,offense[k+2],{targets:1,receptions:+caught,receivingYards:caught?gain:0,receivingTd:+td});
  }else{
   record(us,run?1:0,{rushAttempts:1,rushYards:gain,rushTd:+td});
   if(fumble)record(us,1,{fumbles:1})
  }
  if(!miss&&!td&&!fumble)record(!us,defenseSlots[stop],{tackles:1});
  if(safety)record(!us,defenseSlots[stop],{safeties:1});
 }
 function changeUnit(){
  // The saved reserve moves into the same role during an interval. Never
  // change a snap that is still in progress. A less-used reserve stays out.
  const plan=G.plan,unit=G.lineup(true);
  let notice='';
  for(const {index,p,sub} of G.rotation||[]){
   const at=plan?.starterId===p.id&&plan.direction==='more'?2:3;
   if(q===at){
    unit[index]=sub;
    notice+=' Your '+sub.position+' #'+sub.number+' replaces #'+p.number+'.';
   }
  }
  if(!plan||plan.direction==='less'||q!==(plan.direction==='more'?3:4))return notice;
  const j=unit.findIndex(p=>p.id===plan.starterId);
  const sub=G.bench(true).find(p=>p.id===plan.reserveId);
  if(j<0||!sub||sub.position!==unit[j].position||unit[j].workload===3||unit.includes(sub))return notice;
  const old=unit[j];unit[j]=sub;
  return notice+' Your '+sub.position+' #'+sub.number+' replaces #'+old.number+'.';
 }
 const phase=()=>ot?'OT '+ot:'Q'+q+'  •  '+Math.floor(time/60)+':'+String(time%60).padStart(2,'0');
 const spot=y=>y===50?'Midfield':y>50?'Own '+(100-y):'Opp '+y;
 const lead=us=>points[side(us)]-points[side(!us)];
 const clock=(detail,role,period=phase())=>G.score(...points,period,detail,role);
 const tick=seconds=>{if(!ot)time=Math.max(0,time-seconds)};
 const add=(us,value)=>{points[side(us)]+=value;periods[side(us)][ot?4:q-1]+=value};
 const grid=(kind,us,extra={})=>({kind,us,q,time,ot,opening,...extra});
 const report=text=>{notes.push(text);G.report(notes.join(' '))};
 const calm=typeof window!=='undefined'&&window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
 const format='Four 15-minute quarters. The clock waits for your call. '+team(G.home)+' are home.';
 function ask(o){
  const {choices,grid:g}=o;
  // Attach the student's involved athlete, never a spectator, projected
  // tackler or ceremonial captain. Enforcement and toss order are team calls.
  const roles={read:0,kick:g.us?22:1,punt:1,snap:g.us?0:null};
  if(roles[g.kind]!=null)g.actorId=slot(true,roles[g.kind]).id;
  for(const a of choices){
   const act=a.run;
   a.run=()=>{notes=[];act()}
  }
  o.intro=format+' '+story;
  G.turn(o)
 }
 function assistant(key,plans,urgent='',half=null){
  const closeLate=!!ot||q===4&&time<=120&&Math.abs(lead(true))<=8;
  // No play consumes more than 33 seconds, even with a return.
  const remaining=ot?1:Math.max(1,Math.floor(((4-q)*Q+time)/34));
  return {unit:'series',key,half,plans,closeLate,urgent,intro:format,remaining}
 }
 const plans=(a,b,i=0,j=1)=>[{name:a[0],desc:a[1],index:i},{name:b[0],desc:b[1],index:j}];
 function special(key,options,a,b,urgent){
  return assistant(key,plans([options[a].name,options[a].desc],[options[b].name,options[b].desc],a,b),urgent)
 }
 function toss(){
  story=tossCall+'. '+faces;
  clock('Midfield','Coin toss','Pregame');
  G.turn({ceremony:true,grid:grid('toss',null),intro:format+' '+story,
   kicker:'Pregame  /  Midfield',title:'Coin toss',body:format+' '+story,
   metric:'Toss',choices:[{name:'Flip the coin',p:.5,run:flipCoin}],draw(c,h,t){tossArt(c,t,false,'intro')}})
 }
 function flipCoin(){
  const win=rand()<.5,visitorsDefer=!win&&rand()<.68;
  wonToss=win;
  story=(win===G.home?'Heads. ':'Tails. ')+(win?'You win the toss.':`The ${G.name(false)} win the toss and `+(ot?'choose defense.':visitorsDefer?'defer.':'choose to receive.'));
  clock(tossCall,'Coin toss',ot?'Overtime':'Pregame');
  G.animate({eventKind:'coin-toss',eventSide:win,kicker:ot?'Overtime  /  Midfield':'Pregame  /  Midfield',title:tossCall,body:faces,
   duration:2.45,draw(c,p){tossArt(c,p,win,'flip')},done(){
    if(win)return chooseOrder();
    clock(`${G.name(false)} win toss`,ot?'You attack':visitorsDefer?'You receive':'You kick',ot?'Overtime':'Pregame');
    report(story);
    showOrder(false,ot>0||visitorsDefer,ot?`The ${G.name(false)} choose defense.`:`The ${G.name(false)} `+(visitorsDefer?'defer.':'choose to receive.'))
   }})
 }
 // Both coaches' choices get the same reveal. In overtime the choice
 // determines the first offense, not a kickoff.
 function showOrder(won,ours,choice){
  const headline=ot?(ours?'YOU ATTACK FIRST':'YOU DEFEND FIRST'):(ours?'YOU RECEIVE':'YOU KICK FIRST')
  const detail=ot?(ours?`You start at the ${G.name(false)}’ 25. They get a chance to answer.`:`The ${G.name(false)} start at your 25. You get a chance to answer.`):
   (ours?`You get the opening kick. The ${G.name(false)} receive after halftime.`:`The ${G.name(false)} get the opening kick. You receive after halftime.`)
  const tag=won?(ot?'Your choice':ours?'You chose to receive':'You deferred'):(ot?`${G.name(false)} choose defense`:ours?`${G.name(false)} deferred`:`${G.name(false)} chose to receive`)
  const cue={headline,detail,tag,tone:'neutral',duration:1.46,ceremony:!won}
  if(won)cue.summary=choice
  G.result(cue,c=>tossArt(c,1,won,won?'won':'lost'),()=>ot?openOT(ours):startHalf(ours))
 }
 function chooseOrder(){
  clock('You win the toss','Your choice',ot?'Overtime':'Pregame');
  const options=(ot?[
   ['Offense first','Set the score to beat. Start at their 25.','First'],
   ['Defense first','Know what you need when you get the ball.','Second']]:
   [['Receive',`Start with the ball. Kick to the ${G.name(false)} after halftime.`,'Q1'],
    ['Defer','Kick now. Take the opening possession after halftime.','Q3']]).map(([name,desc,display],i)=>({
    name,desc,display,p:1-i,detail:desc,icon(c){G.crest(c,!i,38,30,49)},
    run(){const choice=ot?i?'You defend first in overtime.':'You take the ball first in overtime.':i?`You defer. The ${G.name(false)} receive first and you receive after halftime.`:`You receive first. The ${G.name(false)} receive after halftime.`;
     report(story+' '+choice);
     showOrder(true,i===0,choice)
    }
   }));
  ask({grid:grid(ot?'overtime':'choice',true),coach:special('order'+ot,options,1,0,'Decide who gets the ball first.'),
   title:ot?'Who goes first?':'Receive or defer?',kicker:(G.home?'Heads':'Tails')+'  /  You win the toss',
   body:ot?'Each team gets a drive from the other team’s 25. No kickoff.':`If you defer, you save your choice for the second half. The ${G.name(false)} will take the ball now.`,
   metric:ot?'Your drive':'First kickoff you receive',note:ot?'Both teams get a possession.':G.freeCoaching?'These are the periods when you receive.':'These are the periods when you receive. Your first choice counts toward the eight decisions.',
   choices:options,draw(c){tossArt(c,1,true,'won')}})
 }
 function startHalf(receive){
  opening=receive;
  story+=' '+team(receive)+' receive first. '+team(!receive)+' receive after halftime.';
  kickoff(!receive,'Opening kickoff',35)
 }
 function board(title,sub,focus,next){
  const rows=periods.map(row=>row.map((v,i)=>i>=q&&!ot?null:v));
  const draw=(c,p)=>gridBreak(c,calm?1:p,title,sub,rows,focus);
  if(!next){
   clock(ot?'Overtime '+ot:'4 quarters','Final','Final');
   const last={kicker:'Final  /  '+points[0]+'–'+points[1],title:team(focus)+' win!',body:`${G.name(true)} `+points[0]+`, ${G.name(false)} `+points[1]+'. '+(ot?'Decided in overtime.':'Four quarters complete.')};
   return G.animate({...last,breakCard:true,duration:1.14,draw,done(){G.end({...last,draw:c=>draw(c,1)})}})
  }
  G.animate({breakCard:true,title,kicker:`${G.name(true)} `+points[0]+`  /  ${G.name(false)} `+points[1],body:sub,duration:title==='HALFTIME'?2.5:1.78,draw,done:next})
 }
 function final(){
  G.details.overtimes=ot;
  const winner=lead(true)>0;
  board(team(winner).toUpperCase()+' WIN',ot?'Final  •  Overtime '+ot:'Final  •  Four quarters',winner)
 }
 function period(next,hasBall){
  if(ot||time>0)return next();
  if(q===4){
   if(lead(true)!==0)return final();
   clock('Tied at 0:00','Overtime');
   report('Tied after four quarters. Overtime starts with a new toss.');
   return board('OVERTIME','Tied after four quarters. Back to midfield.',null,()=>{
    ot=1;periods.forEach(row=>row.push(0));flipCoin()
   })
  }
  const half=q===2,title=half?'HALFTIME':'END OF Q'+q;
  const sub=half?team(!opening)+' receive the second-half kickoff.':team(hasBall)+' have the ball to start Q'+(q+1)+'.';
  clock('0:00',half?'Halftime':'Quarter end','End of Q'+q);
  report(title+'. '+sub);
  board(title,sub,half?!opening:hasBall,()=>{
   if(half&&G.tactics)G.tactics.pause=true;
   q++;time=Q;
   const substitution=changeUnit();
   if(substitution){
    report(substitution.trim());
    G.note({headline:'LINEUP CHANGE',tag:'Q'+q,detail:substitution.trim(),tone:'neutral'})
   }
   if(half)return kickoff(opening,'Second half',35);
   next()
  })
 }
 function openOT(first){
  otLead=first;leg=0;otDrive()
 }
 function otDrive(){
  const us=leg?!otLead:otLead;
  if(ot>=3)return conversion(us,true);
  drive(us,75,'OT '+ot+'   /   Drive '+(leg+1)+' of 2',leg?'Second possession. '+team(us)+' must answer.':'Both teams get a drive from the 25.')
 }
 function endOT(){
  if(!leg){leg=1;return otDrive()}
  if(lead(true)!==0)return final();
  ot++;leg=0;otLead=!otLead;
  const sub=ot===2?'From the 25. Touchdowns require a two-point try.':'One two-point try each. '+team(otLead)+' go first.';
  report('Still tied. Overtime '+ot+'. '+sub);
  clock('Tied','Overtime');
  board('OVERTIME '+ot,sub,otLead,otDrive)
 }
 // Both teams attack up the screen. Keep the gain line tied to the field,
 // and explain the next down from the point of view of the student.
 const yd=n=>n+' yard'+(n===1?'':'s');
 const signed=n=>n>0?'+'+n:n<0?'−'+Math.abs(n):'0';
 const rulingTone=ok=>ok?'good':'bad';
 function fieldKey(c,s){
  const need=s.y-s.to,first=yard(s,s.to),los=yard(s,s.y);
  const color=s.us?sky:gold;
  c.save();
  // The outside tags touch the exact lines, including on short-yardage plays.
  for(const start of [true,false]){
   const x=start?0:726,y=start?los:first,t=start?sky:accent;
   rect(c,x,y-15,98,30,'#091c32',3,t,1.6);
   label(c,start?'START':s.to?'TARGET':'GOAL',x+49,y+1,15,t,'center',900)
  }
  const pad=539;
  rect(c,82,pad,660,84,'#071a33f7',10,'#8ebde666',1.5);
  rect(c,82,pad+12,5,60,color,2);
  line(c,310,pad+14,310,pad+70,'#36526a',2);line(c,510,pad+14,510,pad+70,'#36526a',2);
  label(c,s.us?'YOUR BALL':'YOU DEFEND',198,pad+28,21,color,'center',900);
  label(c,s.us?`${G.name(true)} go up ↑`:`${G.name(false)} go up ↑`,198,pad+56,16,'#e4f1fb');
  label(c,'DOWN '+s.n+' OF 4',410,pad+28,18,'#fff','center',900);
  for(let k=1;k<5;k++)rect(c,337+(k-1)*38,pad+49,31,12,k===s.n?color:k<s.n?'#7599b4':'#293f57',3);
  label(c,yd(need).toUpperCase(),625,pad+28,22,accent,'center',900);
  label(c,s.to?'to a first down':'to a touchdown',625,pad+56,16,'#fff');
  c.restore()
 }
 function resultScene(text,sub,draw,then,duration,cue){
  clock(text,'Result');
  G.result({headline:text,detail:sub,tag:phase(),tone:'neutral',duration,...cue},draw,then)
 }
 function snapCard(m,f,next){
  const {s,run,k,gain,miss,sack,fumble,pickoff}=m;
  const {td,safety,turnover,first,off,back,y}=f,us=s.us;
  const short=next?next.y-next.to:0,keeper=k===2&&!run;
  const periodEnds=!ot&&time===0&&q%2===0;
  const distance=yd(Math.abs(gain));
  const before=down(s),after=periodEnds?(q===2?'HALFTIME':'END Q4'):next?down(next):'';
  let tag=off.toUpperCase()+'   /   '+(run?'RUN':sack?'QUARTERBACK HIT':miss?'PASS':keeper?'QUARTERBACK RUN':'PASS COMPLETE');
  let headline,detail,badge=signed(gain),unit=Math.abs(gain)===1?'YARD':'YARDS',duration=1.48;
  let nextLine=after?before+'  →  '+after:'';
  let tone='neutral';
  const keep=next?.n===4;
  if(td||safety){
   const scorer=td?us:!us;
   headline=td?'TOUCHDOWN!':'SAFETY!';
   tag=team(scorer).toUpperCase()+'   /   '+(td?gain+'-YARD '+(run||keeper?'RUN':'PASS'):sack?'SACK IN THE END ZONE':'TACKLE IN THE END ZONE');
   detail=td?(us?'You reached the end zone. Six points!':`The ${G.name(false)} reached your end zone for six.`):(us?'They stopped you in your own end zone.':'You caught them in their own end zone!');
   tone=rulingTone(scorer);badge=td?'+6':'+2';unit='POINTS';duration=1.97;
   nextLine=`${G.name(true)} `+points[0]+`  ·  ${G.name(false)} `+points[1]
  }else if(turnover){
   headline=sack?(us?'SACKED!':'SACK!'):miss?'INCOMPLETE!':'FOURTH DOWN STOP!';
   tag='TURNOVER ON DOWNS   /   '+off.toUpperCase();
   detail=us?'You fell short on fourth down. The drive ends.':'You stopped them on fourth down. Their drive ends.';
   if(sack)detail=us?'They tackled your quarterback. Your drive ends.':'You tackled their quarterback. The drive ends.';
   tone=rulingTone(!us);duration=1.94;
   nextLine=periodEnds?after:ot?'Drive over':back+' ball  ·  '+spot(100-y)
  }else if(first){
   headline='FIRST DOWN!';
   detail=us?'You reached the yellow line. Four new downs.':`The ${G.name(false)} reached the line. They get four new downs.`;
   if(!next.to)detail=us?'First and goal! You have four downs to score.':'First and goal. They have four downs to score.';
   if(periodEnds)detail=off+' gained '+distance+' as time expired.';
   duration=1.85;tone=rulingTone(us)
  }else if(sack){
   headline=us?'SACKED!':'SACK!';
   tag=back.toUpperCase()+' DEFENSE   /   LOSS OF '+distance.toUpperCase();
   detail=us?'They tackled your quarterback before he threw.':'You tackled their quarterback before the pass.';
   tone=rulingTone(!us);duration=2
  }else if(miss){
   headline='INCOMPLETE!';
   detail=us?'Your pass hit the ground. The ball stays put.':'Their pass hit the ground. No yards gained.';
   tone=rulingTone(!us)
  }else if(gain<=0){
   headline=gain?'TACKLED FOR LOSS':'NO GAIN';
   detail=gain?(us?'Your runner was stopped behind the blue line.':'You stopped their runner behind the blue line.'):us?'Their defense stopped you at the blue line.':'You stopped their runner at the blue line.';
   tone=rulingTone(!us)
  }else{
   headline=run||keeper?(gain>=7?'BIG RUN!':'RUN FOR '+distance.toUpperCase()):'PASS COMPLETE!';
   detail=(us?'You gained ':'They gained ')+distance+'. '+short+' more to '+(next.to?'a first down.':'the end zone.');
   if(periodEnds)detail=off+' gained '+distance+' as time expired.';
   // An advance can still leave the offense short. Avoid treating every
   // completed pass as good for the student.
   if(keep){headline='SHORT OF THE LINE';tone=rulingTone(!us)}
   else if(gain>=yardGoal(s))tone=rulingTone(us)
  }
  if(keep&&!periodEnds){
   tag='FOURTH DOWN NEXT   /   '+(sack?back+' defense':off);
   if(!sack)detail=(us?'You need ':'They need ')+yd(short)+' on the last down.'
  }
  const ballY=m.finish[1];
  const top=!td&&ballY>=355;
  return {headline,tag,detail,badge,unit,next:nextLine,top,tone,duration}
 }
 function finishSpot(c,m,cue,p){
  progress(c,m,1);
  const {s,gain,miss,pickoff,fumble}=m;
  const color=({good:'#60fac7',bad:'#ff917d',trade:gold,neutral:sky})[cue.tone];
  const y0=yard(s,s.y),y1=yard(s,s.y-gain),v=ease(p/.44);
  const x=m.finish[0],y=m.finish[1];
  // Mark the actual end of the play. The blue line remains where it began.
  if(!miss&&!fumble){
   c.save();
   const centerY=(y0+y1)/2;
   if(gain){
    const X=x>515?116:708,t=mix(y0,y1,v);
    line(c,X-14,y0,X+14,y0,'#04142b',8);
    line(c,X-14,y0,X+14,y0,sky,4);
    line(c,X,y0,X,t,'#051629',10);
    line(c,X,y0,X,t,color,5);
    line(c,X-14,t,X+14,t,'#06172b',9);
    line(c,X-14,t,X+14,t,color,5);
    if(v>.65){
     line(c,X,y1,x+(X<x?-24:24),y1,'#ffffff94',2.3,true);
     const tx=X>412?774:50;
     rect(c,tx-41,centerY-18,82,36,'#061829',6,color,2);
     label(c,signed(gain),tx,centerY+1,22,color,'center',900)
    }
   }
   const ripple=ease(p/.53);
   if(ripple<1){c.globalAlpha=1-ripple;circle(c,x,y,22+54*ripple,null,color,5)}
   c.globalAlpha=1;circle(c,x,y,24,null,'#061528',6);circle(c,x,y,24,null,color,3.5);
   c.restore()
  }else if(miss&&!pickoff){
   circle(c,x,y,19+5*(1-v),null,'#081a2c',6);
   circle(c,x,y,19+5*(1-v),null,color,3)
  }
  if(cue.next?.includes('→')){
   const [from,to]=cue.next.toUpperCase().split('→').map(a=>a.trim());
   const a=ease(portion(p,.15,.42)),cy=cue.top?589:49;
   c.save();
   rect(c,212,cy-27,400,54,'#07192ff5',8,'#a4c7d98c',1.8);
   label(c,from,306,cy+1,21,'#c1d2e5','center',800);
   arrow(c,393,cy,421+10*a,cy,color,3);
   c.globalAlpha=a;
   label(c,to,517,cy+1+6*(1-a),23,color,'center',900);c.restore()
  }
 }
 const calls=['Wide run','Crossing pass','Deep pass','Field goal'],defense=['Stop the run','Guard short passes','Protect the end zone'];
 const descriptions=()=>[`Follow #${shirt(true,10)} around the right edge. Watch the tackler.`,'Two receivers cut inside. Choose one after the snap.',`Send #${shirt(true,2)} upfield. #${shirt(true,3)} stays underneath for a short pass.`,'Kick for three points. A miss ends your drive.'];
 const dtext=['Crowd the right edge. Open space behind you.','Close the middle. Risk a deep throw.','Drop two players deep. Give up ground underneath.'];
 const reads=['They’re crowding the right edge.','Their backs are close to the line.','Two defenders are hanging back.'];
 const threats=['A blocker is lined up on the right.','Two receivers are tight to the line.','Their receivers are split wide.'];
 function icon(i,d=false,b=false){return c=>{
  for(let j=1;j<=3;j++)line(c,5,j*14,71,j*14,'#c2faff26',1);
  if(b){
   ring(c,38,49,4,sky);
   const x=i===0?13:62,y=i===0?10:23;
   arrow(c,38,43,x,y,accent,3,true);
   ring(c,x,y,5,sky);ring(c,i===0?62:13,i===0?23:10,4,'#7796a4');
   return;
  }
  if(i===3) {
   line(c,25,6,25,24,accent,3);line(c,51,6,51,24,accent,3);line(c,25,24,51,24,accent,3);line(c,38,24,38,33,accent,3);
   arrow(c,31,50,39,13,white,2.5,true);ring(c,31,50,4,sky);return;
  }
  line(c,3,34,73,34,'#95cfffaa',1);
  for(let j=-2;j<=2;j++)circle(c,38+j*7,d?29:39,2.5,sky);
  if(d){
   if(i===0){arrow(c,19,12,43,39,cyan,2.5);arrow(c,62,12,55,44,accent,3);}
   if(i===1){arrow(c,18,10,34,25,cyan,2.5);arrow(c,58,10,42,25,accent,3);}
   if(i===2){arrow(c,29,25,13,4,cyan,2.5);arrow(c,47,25,62,4,accent,3);}
   for(let j of [0,1])ring(c,i===2?29+j*18:18+j*41,i===2?25:10,3.6,sky);
   ring(c,38,47,3.5,white);return;
  }
  if(i===0){
   line(c,28,51,57,46,accent,3);arrow(c,57,46,66,10,accent,3);arrow(c,51,37,51,18,cyan,2.5);
   ring(c,28,51,4,accent);ring(c,38,48,3.5,white);
  }else {
   let paths=i===1?[[10,24,53,7],[65,26,20,18]]:[[10,22,10,4],[65,24,40,20]];
   paths.forEach(([x,y,u,v],k)=>{let col=k?cyan:accent;line(c,x,37,x,y,col,2.6);arrow(c,x,y,u,v,col,2.6);ring(c,x,38,3.7,col)});
   ring(c,38,50,4,white);
  }
 }}
 function ring(c,x,y,r,color){circle(c,x,y,r,color,'#0d2446',1.1)}
 function field(c,s,markers=true,pan=0){
   const end=yard(s,0)-pan,left=98,right=726,los=yard(s,s.y),first=yard(s,s.to),dark=paintKit(!s.us);
   const g=c.createLinearGradient(0,0,0,640);g.addColorStop(0,'#132d40');g.addColorStop(1,'#081826');rect(c,0,0,824,640,g);
   rect(c,left-21,end-135,670,1450,'#9ebbbc30');
   rect(c,left-8,end-125,644,1434,'#f5faec');
   rect(c,left,end-118,628,118,dark);
   for(let i=0;i<20;i++){
    rect(c,left,end+i*step*5,628,step*5+1,i%2?'#23774e':'#278456');
   }
   const own=yard(s,100)-pan;
   if(own<645){
    rect(c,left,own,628,118,paintKit(s.us));
    line(c,left,own,right,own,'#fff',4);label(c,team(s.us).toUpperCase(),412,own+58,43,'#ffffff90','center',900)
   }
   if(end<0&&own>640){
    const mid=yard(s,50)-pan;
    if(mid>-92&&mid<735){c.save();c.globalAlpha=.38;G.crest(c,G.home,412,mid,163);c.restore()}
   }
   const light=c.createLinearGradient(left,0,right,0);
   light.addColorStop(0,'#052e2c2a');light.addColorStop(.5,'#baff7221');light.addColorStop(1,'#052e2c2a');
   rect(c,left,end,628,1180,light);
   c.save();c.beginPath();c.rect(left,end-118,628,118);c.clip();
   for(const side of [1,-1])for(let k=0;k<4;k++)line(c,412+side*(283+k*19),end-140,412+side*(200+k*19),end+6,s.us?'#ffcf5c59':'#7bd4ff6f',9);
   const name=team(!s.us).toUpperCase();
   for(let k=0;k<name.length;k++)label(c,name[k],412+(k-(name.length-1)/2)*Math.min(55,534/name.length),end-58,46,'#ffffffec','center',900);
   c.restore();
   for(let y=1;y<100;y++){
    const py=yard(s,y);if(py>695)break;if(py< -56)continue;
    if(y%5===0)line(c,left,py,right,py,'#ffffffa6',1.75);
    else for(let x of [109,331,493,715])line(c,x-5,py,x+5,py,'#fffffff0',1.5);
    if(!(y%10))for(let side of [-1,1]){
     const x=412+side*231;
     c.save();c.translate(x,py);c.rotate(-Math.PI*side/2);label(c,String(Math.min(y,100-y)),0,0,28,'#fcfff0c9','center',900);c.restore();
     if(y===50)continue;const dir=y>50?1:-1;c.beginPath();c.moveTo(x,py+dir*32);c.lineTo(x-5,py+dir*24);c.lineTo(x+5,py+dir*24);c.closePath();c.fillStyle='#ffffffcd';c.fill();
    }
   }
   line(c,left,end,right,end,'#fff',5);
   if(markers==='return')return;
   line(c,left,los,right,los,'#07338a80',8);line(c,left,los,right,los,'#3fb8ff',4);
   line(c,left,first,right,first,'#4324004f',7);line(c,left,first,right,first,accent,4);
   for(let side of [-1,1]){
    const x=412+side*314;
    rect(c,x-5,end-6,10,12,'#ff7322',2);
    if(!markers)continue;
    const cx=x+side*28;
    if(los-first>40) {
     rect(c,cx-11,first-10,22,20,accent,4);
     label(c,'1',cx,first,14,'#0b2031');
    }
    rect(c,cx-14,los-16,28,32,'#07172a',5,sky,2);
    label(c,String(s.n),cx,los,19,white);
   }
   for(let side of [-1,1]){
    let x=412+side*366;
    for(let i=0;i<26;i++)rect(c,x-4,15+24*i,8,12,'#425b663f',1);
   }
 }
 function setup(s){
   const y=yard(s,s.y),k=s.us?-1:s.look;
   const o=[[412,y+57],[354,y+87],[k===1?201:149,y+17],[k===1?602:675,y+17],[k===0?522:248,y+42],[k===0?590:566,y+44]];
   for(let i=0;i<5;i++)o.push([346+i*33,y+17]);
   const look=s.us?s.look:1;
   const d=[[o[2][0]+15,y-(look===1?23:58)],[o[3][0]-16,y-(look===1?23:58)],[look===0?480:374,y-66],[look===0?543:472,y-64],[look===0?597:561,y-(look===0?30:76)],[274,y-(look===2?150:94)],[519,y-(look===2?150:113)]];
   for(let i=0;i<4;i++)d.push([341+i*48,y-18]);
   o.forEach((row,i)=>row.push(shirt(s.us,offense[i])));
   d.forEach((row,i)=>row.push(shirt(!s.us,defenseSlots[i])));
   d[5][1]=Math.max(yard(s,0)-65,d[5][1]);d[6][1]=Math.max(yard(s,0)-65,d[6][1]);
   return {o,d,y}
 }
 const endPoints=(s,i)=>{
   const y=yard(s,s.y),left=i===2?Math.min(s.y+2,17):Math.min(s.y+1,8),right=i===2?Math.min(s.y+1,5):Math.min(s.y+1,4);
   return [[i===2?146:356,y-left*step,left],[i===2?563:462,y-right*step,right]];
 };
 function route(i,passer,target,who) {
   const [x,y]=passer;
   return [[x,y],[x,mix(y,target[1],i===2&&!who ? .52 : .45)],target.slice(0,2)];
 }
 function trace(c,path,col,w=4,dashed=false){
   for(let j=1;j<path.length;j++){
    const [x,y]=path[j-1],[u,v]=path[j];
    (j===path.length-1?arrow:line)(c,x,y,u,v,col,w,dashed);
   }
 }
 function pathAt(path,p){
   const lengths=path.slice(1).map(([x,y],k)=>Math.hypot(x-path[k][0],y-path[k][1]));
   let t=lengths.reduce((a,b)=>a+b,0)*clamp(p);
   for(let i=0;i<lengths.length;i++){
    if(t<=lengths[i])return lerp(path[i].slice(0,2),path[i+1],t/(lengths[i]||1));
    t-=lengths[i];
   }
   return path[path.length-1].slice(0,2);
 }
 function roster(c,s,o,d,carrier=-1,focus=-1){
   d.forEach(([x,y,n],k)=>marker(c,x,y,n,!s.us,14,focus===k));
   o.forEach(([x,y,n],k)=>marker(c,x,y,n,s.us,14,carrier===k));
 }
 function oval(c,x,y,a=0,r=8){circle(c,x,y,r+4,'#fffad456');ball(c,x,y,'football',r,a);}
 function pill(c,x,y,msg,color=white,w=110){
   rect(c,x-w/2,y-15,w,30,'#071728ed',7,color,1.15);label(c,msg,x,y+1,14,color);
 }
 function presnap(c,s,h,t){
   const {o,d,y}=setup(s);field(c,s,s.try===true);
   let marks=[];
   if(h>=0) {
    if(!s.us) {
     marks=h===0?[2,3,4]:h===1?[0,1,2,3]:[5,6];
     const tg=h===0?[[487,y+21],[533,y+30],[631,y+14]]:h===1?[[275,y-47],[566,y-47],[295,y-47],[521,y-43]]:[[168,Math.max(y-199,yard(s,0)-48)],[639,Math.max(y-197,yard(s,0)-48)]];
     marks.forEach((id,k)=>{if(Math.hypot(tg[k][0]-d[id][0],tg[k][1]-d[id][1])>27)trace(c,[d[id],tg[k]],k%2?cyan:accent,4)});
    }else if(h===0){
     trace(c,[o[10],[535,y-40]],cyan);
     trace(c,[o[1],[423,y+75],[572,y+70],[628,y+20],[655,Math.max(y-138,yard(s,0)-26)]],accent,5);
    }else if(h===3){
     trace(c,[o[0],[412,yard(s,-9)]],accent,4,true);
    }else{
     endPoints(s,h).forEach((v,k)=>trace(c,route(h,o[k+2],v,k),k?cyan:accent,5));
    }
   }
   roster(c,s,o,d);
   if(s.us&&h>=0)o.forEach(([x,y,n],k)=>{if(h===0?k===1:h===3?k===0:k===2||k===3)circle(c,x,y,19+Math.cos(t*5),null,k===3?cyan:accent,2.2)});
   if(!s.us&&h>=0)for(let k of marks)circle(c,d[k][0],d[k][1],19+Math.cos(t*5),null,accent,2);
   oval(c,412,y,1.57,7);
   if(!s.try)fieldKey(c,s);else pill(c,412,Math.min(596,y+149),'TWO-POINT TRY    ↑    FROM THE 3',white,303);
 }
 // Exact single-snap forecast. All probabilities and yard ranges are shared
 // with the playable snap. Building the preview never draws a random number.
 const formationRate=.27,secondLook=.31,stayHome=.52;
 // The opposing quarterback may leave the pocket if both routes close.
 // Our formation forecast assumes the disclosed default read. Selecting
 // a target at the second decision replaces that conditional assumption.
 const escape=.34;
 // Compare reads the same functions as the draw. Shrink rate deviations
 // independently by opportunities, then bound each tactical adjustment.
 const bounded=(x,limit)=>Math.max(-limit,Math.min(limit,x));
 const edge=(us,id,key,den,prior,weight)=>G.rate(slot(us,id),key,den,prior,weight)-prior;
 const form=(us,id,key)=>slot(us,id).form?.[key]||0;
 const lineForm=us=>[6,7,8,9,10].reduce((v,i)=>v+form(us,i,2),0)/5;
 const frontForm=us=>[11,12,13,14,15,16,17].reduce((v,i)=>v+form(us,i,4),0)/7;
 const passEdge=s=>edge(s.us,0,'passCompletions','passAttempts',.605,90);
 const carrierEdge=(s,id)=>edge(s.us,id,'rushYards','rushAttempts',4.3,60);
 const tackleEdge=s=>edge(!s.us,17,'tackles','snaps',.115,220);
 const breakaway=s=>.12+bounded(.052*carrierEdge(s,1)-.33*tackleEdge(s)+.05*(form(s.us,1,3)-frontForm(!s.us)),.085);
 const rateOfKick=s=>Math.min(.99,.967-.004*s.y-.00023*s.y*s.y+
  bounded(.49*edge(s.us,22,'fgMade','fgAttempts',.785,18),.09)+.078*form(s.us,22,6));
 const rateOfSack=(s,deep)=>(deep?.21:.086)+bounded(
  2.1*edge(!s.us,13,'sacks','snaps',.012,230)+
  1.6*edge(s.us,8,'sacksAllowed','passBlockSnaps',.019,160)-.048*lineForm(s.us),.062);
 const rateOfCatch=(s,k,open,deep)=>(open?(deep?.68:.83):(deep?.21:.31))+
  bounded(.86*passEdge(s)+.68*edge(s.us,k+2,'receptions','targets',.685,35)
   +.048*(form(s.us,0,0)+form(s.us,k+2,0)-form(!s.us,18+k,5))
   +(deep?.11*(form(s.us,0,1)+form(s.us,k+2,1)):0),.144);
 const runRange=(s,d)=>{
  const shift=Math.round(bounded(.76*carrierEdge(s,1)-4.3*tackleEdge(s)+.68*(form(s.us,1,3)-frontForm(!s.us)),1));
  const ranges=s.tactical?[[-1,5],[2,7],[4,9]]:[[-3,3],[2,7],[4,9]];
  return ranges[d].map(y=>y+shift)
 };
 const scrambleRange=(s,d)=>(d===2?[3,9]:[0,5]).map(y=>y+Math.round(bounded(carrierEdge(s,0),1)));
 const sackRange=[3,6],bonusRange=[6,13],extraRange=open=>[0,open?4:1];
 const capGain=(s,y)=>Math.min(s.y,Math.max(s.y-100,y));
 const fumbleRate=s=>.013+bounded(.037*tackleEdge(s)-.006*form(s.us,1,3),.006);
 // Penalties are sampled once. The coach sees both spots before a live
 // penalty is enforced. The same enforcement function draws and moves the ball.
 const pct=n=>(n*100).toFixed(1)+'%';
 const pickRisk=(s,k,open)=>(open?.029:.078)+bounded(
  .72*edge(s.us,0,'interceptionsThrown','passAttempts',.027,115)+
  1.72*edge(!s.us,18+k,'interceptions','snaps',.005,250)+.012*form(!s.us,18+k,5),.022);
 const preRates=(i,d)=>[i===2?.015:.009,d===0?.018:.007];
 const liveRates=(i,d,k,open,sack)=>[
  i===0?.016:i===2?.024:.019,
  i===0?0:d===1?.017:.009,
  i===0||k===2||sack?0:(open?.007:.022)+(i===2?.01:0)
 ];
 const rules={
  falseStart:['False start',true,5,false,'The tackle moved before the snap.'],
  offside:['Offside',false,5,false,'The defender jumped early and made contact.'],
  holding:['Offensive holding',true,10,false,'The blocker grabbed a defender.'],
  defHold:['Defensive holding',false,10,true,'The defender held the receiver before the throw.'],
  interference:['Pass interference',false,15,true,'The defender cut off the receiver before the catch.']
 };
 function penaltySpot(s,kind,m){
  const [name,offense,amount,auto,why]=rules[kind],culprit=offense?s.us:!s.us;
  const target=kind==='interference'?Math.min(amount,m.target[2]):amount;
  // Integer yard markers keep both goal lines distinct from the field of play.
  const max=offense?100-s.y:s.y;
  const yards=kind==='interference'?Math.max(0,Math.min(target,max-1)):Math.min(target,Math.floor(max/2));
  const y=s.y+(offense?yards:-yards),fresh=auto||y<=s.to;
  const next={...s,y,n:fresh?1:s.n,to:fresh?Math.max(0,y-10):s.to};
  const ruling=auto?'Automatic first down.':fresh?'First down.':'Repeat the down.';
  return {kind,name,why,offense,culprit,yards,auto,ruling,fresh,next,
   text:team(culprit)+' flagged for '+name.toLowerCase()+'. '+(yards?yd(yards)+'. ':'Ball stays at the 1. ')+ruling}
 }
 // Bring the defender and receiver together before the flag. Draw the
 // contact while the play is still moving, then release them for the catch.
 function contact(m,o,d,p){
  const hold=m.liveFlag==='holding',pass=m.liveFlag==='interference';
  const u=pass?portion(p,.51,.85):portion(p,.35,.68);
  if(u<=0||u>=1)return;
  const i=m.k===1?1:0,grab=hold?o[8]:d[i],other=hold?d[8]:o[2+i];
  const strength=Math.sin(Math.PI*u),side=hold||i?-1:1;
  grab[0]=mix(grab[0],other[0]+side*28,strength);
  grab[1]=mix(grab[1],other[1]+(pass?2:7),strength);
  const tug=8*Math.sin(2*Math.PI*u)*strength;
  other[0]+=tug*side;
  grab[0]+=tug*side;
  return {grab,other,strength}
 }
 function contactFlash(c,{grab:a,other:b,strength:u}){
  const x=mix(a[0],b[0],.5),y=mix(a[1],b[1],.5);
  c.save();c.globalAlpha=u;
  circle(c,x,y,8+u*19,null,accent,3);
  for(let i of [-1,1])for(let j of [-1,0,1]){
   line(c,x+j*9,y+i*17,x+16*j,y+i*(18+u*16),accent,3)
  }
  c.restore()
 }
 function tossFlag(c,pt,u){
  const t=ease(u),x=mix(pt[0]>412?760:64,pt[0],t),y=mix(110,pt[1],t)-78*Math.sin(Math.PI*t);
  c.save();c.translate(x,y);c.rotate(7*t+.2);
  const billow=9+Math.sin(9*t)*4;
  c.beginPath();c.moveTo(-5,-5);c.lineTo(-34,-billow);c.lineTo(-24,1);
  c.lineTo(-34,billow+4);c.lineTo(-5,4);c.closePath();c.fillStyle='#ffdf37';c.strokeStyle='#3d2b02';c.lineWidth=2.5;c.fill();c.stroke();
  circle(c,0,0,7,'#fff391','#39240c',2);c.restore()
 }
 function flagView(c,s,f,m,t){
  const p=calm?1:t,k=f.kind;
  let dot,num;
  if(!m){
   const {o,d,y}=setup(s),jump=ease(portion(p,.08,.4)),retreat=.36*ease(portion(p,.55,1));
   field(c,s);
   const x=f.offense?o[10]:d[10];x[1]+=(f.offense?-33:36)*(jump-retreat);
   if(!f.offense)x[0]+=6*jump;
   roster(c,s,o,d,f.offense?10:-1,f.offense?-1:10);
   oval(c,412,y,1.57);dot=x;num=x[2]
  }else{
   const pos=progress(c,m,1),def=k==='interference'?m.k:m.k===1?1:0;
   dot=f.offense?pos.o[8]:pos.d[def];num=dot[2]
  }
  const x=dot[0],y=dot[1];
  if(p>.18){
   const u=portion(p,.18,.76);
   circle(c,x,y,22+6*Math.sin(Math.PI*u),null,'#432b0b',6);
   circle(c,x,y,22+6*Math.sin(Math.PI*u),null,accent,3);
   tossFlag(c,[x+(x>412?-24:24),y-17],u);
   if(u>.62)pill(c,Math.max(192,Math.min(632,x)),y<148?y+55:y-46,team(f.culprit).toUpperCase()+' #'+num+'  /  FLAG',accent,210)
  }
  const entry=ease(p/.21);
  c.save();c.translate(0,-94*(1-entry));rect(c,0,0,824,83,'#071a2ef5');rect(c,0,79,824,4,accent);
  rect(c,24,17,140,47,accent,5);label(c,'FLAG',94,41,27,'#071a2e','center',900);
  label(c,f.name.toUpperCase(),189,40,29,white,'left',900);c.restore()
 }
 function enforcement(c,s,f,t){
  const p=calm?1:t,old=yard(s,s.y),to=yard(s,f.next.y),x=412,dy=(to-old),u=ease(portion(p,.05,.78));
  const pan=-dy*u*.44;
  rect(c,0,0,824,640,'#0b2135');c.save();c.translate(0,pan);field(c,s,false);
  const row=mix(old,to,u);
  if(f.yards){
   rect(c,99,Math.min(old,row),626,Math.abs(old-row),'#ffcc4433');
   for(const px of [223,601])arrow(c,px,old,px,row,accent,4)
  }
  line(c,98,row,726,row,'#0f2541',8);line(c,98,row,726,row,accent,4);
  oval(c,x,row,1.57+6*Math.sin(Math.PI*u),10);
  pill(c,x,row+(dy<=0?37:-37),f.yards?(f.offense?'BACK ':'FORWARD ')+yd(f.yards).toUpperCase():'BALL AT THE 1',accent,240);
  c.restore()
 }
 function enforce(s,f,accepted,m,play){
  if(!accepted){
   report(f.name+' on '+team(f.culprit)+'. '+team(!f.culprit)+' decline. The play stands.');
   const msg=play.description;
   return G.animate({eventKind:'declined',eventSide:!f.culprit,breakCard:true,kicker:team(!f.culprit)+' decision',title:'Penalty declined',body:msg,duration:.9,
    draw(c,p){
     progress(c,m,1);
     const u=calm?1:ease(p/.38);c.save();c.translate(0,-95*(1-u));
     rect(c,0,0,824,82,'#071b32f5');label(c,'PENALTY DECLINED',412,32,26,accent,'center',900);
     label(c,'THE PLAY STANDS',412,62,17,white);c.restore()
    },done:()=>resolvePlay(m,true)})
  }
  const offender=f.offense?(m?8:10):defenseSlots[m?(m.k===1?1:0):10];
  record(f.culprit,offender,{penalties:1,penaltyYards:f.yards});
  const next=f.next,where=down(next)+' at '+yardName(next.y)+'.',extra=!time&&!ot?' Untimed down.':'';
  report(f.text+' '+where+extra);
  const desc=(f.yards?yd(f.yards)+'. ':'Ball stays at the 1. ')+f.ruling+extra;
  const cue={headline:f.name.toUpperCase(),tag:team(f.culprit)+'   /   '+(m?'Penalty accepted':'Before the snap'),detail:desc,
   next:where,tone:rulingTone(!f.culprit),duration:1.57,top:true,badge:signed(s.y-next.y),unit:f.yards===1?'YARD':'YARDS'};
  clock('Enforcing flag','Penalty');
  G.animate({eventKind:'enforcement',eventSide:f.culprit,breakCard:true,kicker:f.name+'  /  '+team(f.culprit),title:'Move the ball',body:desc,duration:1.24,
   draw(c,p){enforcement(c,s,f,p)},done(){
    clock(down(next)+'  ·  '+spot(next.y),'Penalty');
    G.result(cue,c=>enforcement(c,s,f,1),()=>turn({...next,look:pick([0,1,2])},f.name+'. '+f.ruling+' '))
   }})
 }
 function flag(s,kind,m=null){
  const f=penaltySpot(s,kind,m),club=team(f.culprit);
  clock(club+' flagged','Penalty');
  G.animate({eventKind:kind,eventSide:f.culprit,breakCard:true,kicker:'Flag  /  '+club,title:f.name,
   body:f.why+(m?' The play is under review.':' No snap. The clock stays put.'),duration:1.44,
   draw(c,p){flagView(c,s,f,m,p)},done(){
    if(!m)return enforce(s,f,true);
    const y=s.y-m.gain,take=m.pickoff||m.fumble||y===100||s.n===4&&y>s.to,score=y===0;
    const first=y<=s.to,ref=f.next;
    const plain={n:first?1:s.n+1,y,to:first?Math.max(0,y-10):s.to,us:s.us};
    const play={description:take?'The defense stops the drive.':score?'The touchdown counts.':down(plain)+' at '+yardName(y)+'.'};
    // A turnover, score, or strictly better combination of down and spot is automatic.
    if(take||score)return enforce(s,f,take?!f.offense:f.offense,m,play);
    if(f.offense){
     if(!time&&!ot&&q%2===0&&lead(!s.us)>=0)return enforce(s,f,false,m,play);
     if(first||y>=ref.y)return enforce(s,f,first&&y<ref.y,m,play);
    }else if(y>=ref.y||first)return enforce(s,f,y>=ref.y,m,play);
    const acceptForAI=f.offense?(s.n<3&&ref.y-y>4||ref.y-y>8):ref.y-y<=6;
    if(f.culprit)return enforce(s,f,acceptForAI,m,play);
    const accepted=down(ref)+' at '+yardName(ref.y)+'.';
    const choices=[{name:'Accept penalty',desc:accepted,detail:f.ruling+' '+accepted,display:down(ref),p:1,icon:icon(0),run:()=>enforce(s,f,true,m,play)},
     {name:'Decline penalty',desc:play.description,detail:'Keep the play. '+play.description,display:down(plain),p:0,icon:icon(1),run:()=>enforce(s,f,false,m,play)}];
    report(f.name+' on '+club+'. '+(m.miss?'Incomplete pass.':signed(m.gain)+' yards on the play.')+' You decide whether it stands.');
    G.note({headline:'FLAG!',tag:f.name,detail:'Choose between the two spots.',tone:'neutral'});
    const coach=assistant('drive'+series+':'+Math.floor(s.snaps/2),plans([choices[0].name,accepted],[choices[1].name,play.description],0,1),'Accept the penalty or let the play stand?','Drive '+series);
    coach.closeLate=true;
    ask({grid:grid('penalty',s.us,s),kicker:f.name+'  /  '+club,title:'Accept or decline?',body:'Before the snap, '+down(s)+' at '+yardName(s.y)+'. '+(s.us?'Take a first down or keep the extra yards.':'Move them back or use up a down.'),
     metric:'Next down',note:`The flag is on the ${G.name(false)}. These two spots are certain. First down gives the offense four fresh tries.`,
     choices,coach,draw(c,h){flagView(c,s,f,m,1);if(h>=0&&h<=1)pill(c,412,578,choices[h].desc,accent,408)}})
   }})
 }
 // The ball changes direction on a takeaway. Keep the same downfield view
 // until the whistle. Distances now count up from the return team's goal.
 function returnLength(kind,own){
  if(!own||own===100)return 0;
  const x=rand(),loose=kind==='fumble';
  const span=x<(loose?.45:.17)?0:x<.63?int(1,8):x<.92?int(9,21):x<.98?int(22,43):100;
  return Math.min(100-own,span)
 }
 function blockRisk(s,mode,pressure=0){
  const rush=1+.48*frontForm(!s.us);
  if(mode==='punt')return .013*rush;
  if(mode==='pat')return (s.us?.013:pressure?.008:.036)*rush;
  return (.014+s.y*.00027+pressure)*rush
 }
 function blockShape(s,mode,own,t,rusher){
  const {o,d,y}=setup(s),punt=mode==='punt',deep=punt?Math.min(144,step*(108-s.y)):82;
  const sign=rusher===0?-1:1,knock=[412+25*sign,y+deep*.46],recover=[412+109*sign,yard(s,own)];
  const q=ease(portion(t,0,.48)),kick=portion(t,.39,.53),dead=portion(t,.53,.92);
  const move=(a,j,x,v)=>{a[j][0]=x;a[j][1]=v};
  for(let i=0;i<9;i++){
   const x=412+(i-4)*41;
   move(o,i+2,x,y+16+q*(i%2?20:1));
   move(d,i+2,x+5,y-22+q*(i%2?29:9))
  }
  o[0][2]=shirt(s.us,punt?23:22);
  if(!punt)o[1][2]=shirt(s.us,0);
  move(o,0,412-(1-q)*(punt?0:56),y+deep+13+(1-q)*(punt?0:54));
  move(o,1,446,y+deep);
  const rush=pathAt([[412+264*sign,y-46],[412+216*sign,y+55],knock],ease(portion(t,.02,.53)));
  const chase=ease(portion(t,.54,.94)),spot=lerp(rush,recover,chase);
  move(d,rusher,...spot);
  move(d,1-rusher,412-234*sign+sign*84*q,y-57+q*93);
  const at=[412,y+deep],snap=lerp([412,y],at,ease(portion(t,.02,.32)));
  const ballPos=t<.39?snap:t<.53?lerp(at,knock,kick):lerp(knock,[recover[0]+10,recover[1]-8],dead);
  ballPos[1]-=Math.abs(Math.sin(Math.PI*dead*2))*42*(1-dead);
  return {o,d,ballPos,knock,recover,dead}
 }
 function blockKick(s,mode,own,run,rusher){
  const title=mode==='punt'?'Punt':mode==='pat'?'Extra point':'Field goal';
  const teamName=team(!s.us),player=shirt(!s.us,defenseSlots[rusher]);
  const draw=(c,t)=>{
   const p=calm?1:t,{o,d,ballPos,knock,dead}=blockShape(s,mode,own,p,rusher);
   field(c,s,false);
   if(mode!=='punt'){
    const top=yard(s,0)-87;
    line(c,331,top,493,top,gold,7);
    for(const x of [331,493])line(c,x,top,x,top-53,gold,6);
    line(c,412,top,412,top+60,gold,6)
   }
   if(p>.42)line(c,412,yard(s,s.y)+(mode==='punt'?118:82),...knock,'#fff6bf90',4,true);
   roster(c,s,o,d,p<.46?0:-1,p>.34?rusher:-1);
   if(p>.51){
    const spread=ease(portion(p,.51,.81));
    c.save();c.globalAlpha=1-spread;
    for(let i=0;i<12;i++){
     const a=i*Math.PI/6,pt=r=>[knock[0]+r*Math.cos(a),knock[1]+r*Math.sin(a)];
     line(c,...pt(15+spread*37),...pt(25+spread*53),accent,4)
    }
    c.restore();
    pill(c,knock[0]-116*(rusher?1:-1),knock[1]-78,'BLOCKED!',accent,130)
   }
   if(dead>0&&dead<1)circle(c,ballPos[0],ballPos[1]+27,8,'#071a2b75');
   oval(c,...ballPos,16*p,8+Math.sin(Math.PI*dead)*4)
  };
  specialSnap(s.us,mode==='punt'?'blockedPunt':mode);
  if(mode==='punt')record(s.us,23,{punts:1});
  else record(s.us,22,mode==='pat'?{extraPointAttempts:1}:{fgAttempts:1});
  G.animate({eventKind:'blocked-'+mode,eventSide:!s.us,kicker:team(s.us)+'  /  '+title,title:title+' rush',
   body:teamName+' #'+player+' breaks through. Watch the kick.',duration:2.06,draw,done(){
    if(mode!=='pat')tick(int(3,6));
    const snap=blockShape(s,mode,own,1,rusher);
    const label=title+' blocked!';
    return takeaway(s,{...snap,idx:rusher},mode,own,run,label)
   }})
 }
 function returnView(c,s,snap,kind,own,end,t){
  const p=calm?1:t,{o,d,idx}=snap,carry=d[idx],receiving=!s.us,runner=carry[2],color=receiving?sky:gold;
  const gain=end-own,score=end===100,touch=own===0;
  const stepTime=portion(p,.15,.93),u=stepTime+Math.sin((stepTime-.5)*Math.PI)*.045*(1-Math.abs(2*stepTime-1));
  const x=carry[0],y=carry[1],drift=x>412?-1:1;
  const endY=yard(s,end)+(score?24:touch?-17:0);
  const pos=v=>[x+drift*(Math.min(118,gain*5)*v+Math.sin(Math.PI*v)*Math.min(56,gain*2.9)),mix(y,endY,v)];
  const xy=pos(u);
  const pan=(xy[1]-316)*ease(p/.28);
  field(c,s,'return',pan);
  c.save();c.translate(0,-pan);
  if(gain>0){
   const trail=[];
   for(let i=0;i<=42;i++)trail.push(pos(i*u/42));
   for(const [col,width] of [['#041b2f',10],[color,5]]){
    c.beginPath();trail.forEach(([x,y],j)=>c[j?'lineTo':'moveTo'](x,y));c.strokeStyle=col;c.lineWidth=width;c.stroke()
   }
   circle(c,x,y,7,accent,'#0a1d33',2)
  }
  const chase=kind==='pick'?idx+2:kind==='fumble'?1:0;
  const shift=(pt,i,cover)=>{
   if(cover&&i===idx)return [...xy,runner];
   const closing=!cover&&i===chase,turn=ease(portion(p,.16,.94)),late=score||touch;
   const lag=Math.min(210,Math.max(16,gain*2)),ahead=Math.min(72,gain*3);
   const lateral=closing?(late?-64:23)*drift:(i%2?1:-1)*(cover?49+17*(i%5):74+18*(i%6));
   const offset=closing?(late?-lag:6):cover&&i<5?ahead-24*(i%3):-lag-19*i;
   const target=[Math.max(117,Math.min(708,xy[0]+lateral)),xy[1]+offset];
   return [...lerp(pt.slice(0,2),target,closing?turn:Math.min(.95,turn*(.52+i*.026)+Math.min(.32,u*.48))),pt[2]]
  };
  const a=o.map((pt,i)=>shift(pt,i,false)),b=d.map((pt,i)=>shift(pt,i,true));
  roster(c,s,a,b,-1,idx);
  marker(c,...xy,runner,receiving,15,true);oval(c,xy[0]+10,xy[1]+10,Math.PI*.36,7.5);
  const pulse=portion(p,.75,1);
  if(pulse>0){
   c.save();c.globalAlpha=1-pulse;circle(c,...xy,22+pulse*62,null,score?mint:accent,4.5);c.restore()
  }
  if(p>.93&&!score&&!touch){
   const py=yard(s,end);
   for(const edge of [98,726])line(c,edge,py,xy[0]+Math.sign(edge-xy[0])*28,py,'#43caff',4)
  }
  c.restore();
  const cap=kind==='pick'?'INTERCEPTION':kind==='fumble'?'FUMBLE RECOVERY':kind==='punt'?'PUNT BLOCKED':kind==='pat'?'EXTRA POINT BLOCKED':'FIELD GOAL BLOCKED';
  rect(c,0,0,824,89,'#051930f5');rect(c,0,85,824,4,color);
  G.crest(c,receiving,53,43,72);
  label(c,cap,106,32,24,color,'left',900);label(c,team(receiving).toUpperCase()+' #'+runner+'   /   '+(touch?'END ZONE':returnLocation(s,own).toUpperCase()),106,63,19,white,'left',800);
  const meter=touch?'TOUCHBACK':score&&p>.91?(kind==='pat'?'+2 POINTS':'TOUCHDOWN!'):!gain?(p<.78?'RECOVERED':'NO RETURN'):'+'+Math.floor(gain*u)+' YD';
  rect(c,595,16,206,55,'#112e49',9,color,1.5);label(c,meter,698,44,meter.length>8?22:27,white,'center',900);
  if(p>.92&&!touch&&!score&&kind!=='pat')pill(c,412,404,returnLocation(s,end).toUpperCase(),color,210)
 }
 function takeaway(s,snap,kind,own,run,why){
  const back=!s.us,club=team(back),touch=own===0,tryKick=kind==='pat';
  const gain=Math.min(100-own,run),end=own+gain,td=end===100,ballAt=touch?20:end;
  const defender=defenseSlots[snap.idx];
  const action=kind==='pick'?{interceptions:1}:kind==='fumble'?{recoveries:1}:{blockedKicks:1};
  record(back,defender,{...action,returnYards:gain,defensiveTd:+(td&&!tryKick),defensiveTries:+(td&&tryKick)});
  const origin=kind==='pick'?'Interception':kind==='fumble'?'Fumble':'Blocked '+(tryKick?'extra point':kind==='punt'?'punt':'field goal');
  const headline=td?(tryKick?'TWO THE OTHER WAY!':kind==='pick'?'PICK SIX!':kind==='fumble'?'SCOOP AND SCORE!':'BLOCK RETURN TD!'):touch?'TOUCHBACK!':origin.toUpperCase()+'!';
  const eventKind=td?(tryKick?'defensive-try':kind==='pick'?'pick-six':kind==='fumble'?'fumble-td':'block-td'):touch?'interception-touchback':kind==='pick'?'interception-return':kind==='fumble'?'fumble-return':'blocked-'+kind+'-recovery';
  const player=club+' #'+snap.d[snap.idx][2],draw=(c,t)=>returnView(c,s,snap,kind,own,end,t);
  const summary=touch?player+' intercepts in the end zone.':own===100?player+' recovers in the end zone.':player+(kind==='pick'?' picks it off':' recovers')+' at '+returnLocation(s,own)+'.';
  clock(origin,club+' ball');
  G.animate({eventKind,eventSide:back,kicker:origin+'  /  '+player,title:touch?'In the end zone':gain?'Going the other way!':'Ball secured',
   body:summary+' '+(gain?'Watch the return.':touch?'The defender takes a knee.':'The whistle stops play.'),duration:gain?1.72+Math.min(gain,65)*.034:1.24,draw,
   done(){
    if(!tryKick&&gain)tick(Math.ceil(gain/7));
    if(td)add(back,tryKick?2:6);
    const half=!ot&&!time&&q%2===0;
    const spotText=td?(tryKick?'Two points.':'Touchdown!'):tryKick?'The try is over.':ot?'Overtime drive over.':half?'Time expired.':club+' ball at '+returnLocation(s,ballAt)+'.';
    const detail=(touch?'End zone interception. ':gain?yd(gain)+' back. ':td?'End zone recovery. ':tryKick?'No extra point. ':'No return. ')+spotText;
    const cause=kind==='pick'?'':kind==='fumble'?'Fumble! ':why+' ';
    report(cause+summary+' '+(touch?'Touchback. '+spotText:own===100?spotText:detail));
    const next=td?`${G.name(true)} `+points[0]+`  ·  ${G.name(false)} `+points[1]:tryKick?'Try over':half?'Time expired':ot?'Drive over':driveLabel(ballAt)+'  ·  '+returnLocation(s,ballAt);
    const after=()=>{
     if(tryKick){
      if(ot)return endOT();
      return period(()=>kickoff(s.us,'After the touchdown'),back)
     }
     if(td){
      if(ot||q===4&&!time&&(lead(back)>0||lead(back)<-2))return final();
      return conversion(back)
     }
     if(ot)return endOT();
     period(()=>drive(back,ballAt,origin,club+' start at '+yardName(100-ballAt)+'.'),back)
    };
    resultScene(origin,detail,c=>draw(c,1),after,1.93,{headline,tag:player+'   /   '+origin,tone:rulingTone(back),detail,next,
     badge:td?tryKick?'+2':'+6':touch?undefined:String(gain),unit:td?'POINTS':gain===1?'YARD':'YARDS'})
   }})
 }
 function coverage(s,i,d){
  const covers=d===0?[false,false]:d===1?[i===1,true]:[true,i===2&&!s.us];
  const openWindow=v=>s.tactical&&d!==0?(v?.11:.22):v?(s.us?.24:.25):(s.us?.75:.79);
  return covers.map((v,k)=>openWindow(v)-
   bounded(3.8*edge(!s.us,18+k,'interceptions','snaps',.005,180),.064));
 }
 const yardGoal=s=>Math.min(s.y-s.to,s.n===1?4:s.n===2?Math.ceil((s.y-s.to)/2):s.y-s.to);
 function yardMetric(s,read=false,ids=[]){
  if(ids.includes(4)||ids.includes(3)&&s.n!==4)return {metric:'Chance of the stated result',note:ids.includes(4)?'Passing or running can keep the drive alive. Punts include blocks. Gains on regular plays are before penalty enforcement.':'A field goal scores three points now. Other percentages show gains before any penalty. Kick odds include blocks.'};
  const n=yardGoal(s), late=s.n>=3, kick=s.us&&s.n===4&&!read;
  const metric=s.us?(kick?(s.to?'First down or score':'Chance to score'):late?(s.to?'Chance of a first down':'Chance of a touchdown'):'Chance to gain '+n+'+ yd')
    :late?(s.to?'Deny a first down':'Prevent a touchdown'):'Hold them below '+n+' yd';
  let note=(s.us?'Chance to gain ':`Chance to keep the ${G.name(false)} below `)+n+' yard'+(n===1?'':'s')+' on this play.';
  if(kick)note+=' A made field goal also counts.';
  note+=!s.us?' Includes how often they change the play suggested by their formation.':read?' Includes the rush and any yards after a catch.':` The defense can shift at the snap. Pass estimates assume #${shirt(true,2)} gets the ball unless only #${shirt(true,3)} is open.`;
  return {metric,note:note+' A pre-snap whistle means no gain. Shown gains precede enforcement of live-ball penalties.'}
 }
 // Run support sends pressure. Otherwise the secondary splits between
 // short and deep coverage. A called pass includes its subsequent QB read.
 const coverRate=(p,d)=>d===0?p:(1-p)/2;
 const passingRoutes=s=>s.y-s.to>=8&&s.n>=3?[2]:s.y<10?[1]:[1,1,2];
 function snapOdds(s,choice,plan=null,defensiveRate){
  const goal=yardGoal(s);
  if(s.us&&choice===3){
   const risk=blockRisk(s,'fg'),p=rateOfKick(s)*(1-risk);
   return {p,detail:'Expected points  '+(3*p).toFixed(2)+' · '+pct(risk)+' blocked'}
  }
  let cleared=0,expected=0,touchdown=0,interceptions=0,fumbles=0,flags=0,sacks=0;
  function flagMass(i,d,k,open,sack){
   const [hold,def,pi]=liveRates(i,d,k,open,false);
   return hold+def+pi*(1-sack)
  }
  function result(raw,mass){
   const gain=capGain(s,raw);
   if(gain>=goal)cleared+=mass;
   if(gain===s.y)touchdown+=mass;
   expected+=gain*mass;
  }
  function range([a,b],mass,fn){
   if(!mass)return;
   for(let v=a;v<=b;v++)fn(v,mass/(b-a+1));
  }
  function branches(i,d,mass,open,k){
   const deep=i===2&&k===0,sack=d===0?rateOfSack(s,deep):0;
   flags+=mass*flagMass(i,d,k,open[k],sack);
   sacks+=mass*sack;
   range(sackRange,mass*sack,(v,w)=>result(-v,w));
   const free=mass*(1-sack);
   if(k===2)return range(scrambleRange(s,d),free,result);
   const caught=rateOfCatch(s,k,open[k],deep),distance=endPoints(s,i)[k][2];
   interceptions+=free*(1-caught)*pickRisk(s,k,open[k]);
   result(0,free*(1-caught));
   range(extraRange(open[k]),free*caught,(v,w)=>result(distance+v,w))
  }
  function scenarios(i,d,mass){
   const [jump,off]=preRates(i,d);
   flags+=mass*(jump+off);
   mass*=1-jump-off;
   if(i===0){
    flags+=mass*flagMass(i,d,2,false,0);
    const long=d===0?0:breakaway(s);
    return range(runRange(s,d),mass,(v,w)=>{
     function ground(g,m){
      const risk=g>0&&g<s.y?fumbleRate(s):0;
      fumbles+=m*risk;
      // The rusher earns yards to the spot of the fumble. A lost ball
      // cannot earn a first down on third or fourth down.
      result(g,m*(1-risk));
      if(s.n<3)result(g,m*risk);
      else expected+=g*m*risk
     }
     ground(v,w*(1-long));range(bonusRange,w*long,(extra,q)=>ground(v+extra,q))
    })
   }
   const [a,b]=coverage(s,i,d);
   for(const left of [true,false])for(const right of [true,false]){
    const weight=mass*(left?a:1-a)*(right?b:1-b);
    const targetLeft=left?1:s.us?(right?0:1):secondLook;
    const keep=!s.us&&!left&&!right?escape:0;
    if(keep)branches(i,d,weight*keep,[left,right],2);
    if(targetLeft)branches(i,d,weight*(1-keep)*targetLeft,[left,right],0);
    if(targetLeft<1)branches(i,d,weight*(1-keep)*(1-targetLeft),[left,right],1);
   }
  }
  if(plan)branches(plan.i,plan.d,1,plan.open,choice);
  else if(s.tactical)for(let d=0;d<3;d++)scenarios(choice,d,coverRate(defensiveRate??G.tactics.rate(),d));
  else if(s.us)for(let d=0;d<3;d++)scenarios(choice,d,(d===s.look?stayHome:0)+(1-stayHome)/3);
  else for(let i=0;i<3;i++)scenarios(i,choice,(i===s.look?formationRate:0)+(1-formationRate)/3);
  const p=clamp(s.us?cleared:1-cleared);
  const detail=(s.us?'Expected gain  ':'Expected gain allowed  ')+expected.toFixed(1)+' yd'+(touchdown>0?' · '+(100*touchdown).toFixed(1)+'% touchdown':'');
  return {p,expected,detail:detail+(interceptions?' · '+pct(interceptions)+' intercepted':'')+(fumbles?' · '+pct(fumbles)+' fumble':'')+(sacks?' · '+pct(sacks)+' sack':'')+' · '+pct(flags)+' flag'}
 }
 function hands(s,i,d){
  const {o,y}=setup(s),targets=endPoints(s,i),routes=targets.map((v,k)=>route(i,o[2+k],v,k));
  const open=coverage(s,i,d).map(v=>rand()<v);
  return {s,i,d,o,y,targets,routes,open};
 }
 function makePlay(plan,k){
  const {s,i,d,y,open,targets,o}=plan;
  const run=i===0,pass=!run&&k!==2,kick=i===3,deep=i===2&&k===0;
  let target=pass?targets[k]:null;
  let sack=!kick&&!run&&d===0&&rand()<rateOfSack(s,deep);
  let caught=pass&&rand()<rateOfCatch(s,k,open[k],deep),miss=pass&&!caught&&!sack;
  let gain=sack?-int(...sackRange):miss?0:run?int(...runRange(s,d)):pass?target[2]+int(...extraRange(open[k])):int(...scrambleRange(s,d));
  if(run&&d!==0&&rand()<breakaway(s))gain+=int(...bonusRange);
  gain=capGain(s,gain);
  if(kick){gain=0;miss=rand()>rateOfKick(s);sack=false;}
  const pickoff=miss&&rand()<pickRisk(s,k,open[k]),fumble=run&&gain>0&&gain<s.y&&rand()<fumbleRate(s);
  const who=sack?0:run?1:pass?2+k:0,stop=sack?9:run?4:pass?k:3;
  const x=run?630:sack?412:pass?target[0]+(k?-1:1)*18:517;
  const finish=[x,y-gain*step-(gain===s.y?8:0)];
  if(miss&&!kick)finish.splice(0,2,target[0]+(k?-40:40),target[1]-26);
  return {...plan,k,run,pass,kick,sack,miss,gain,who,stop,finish,target,pickoff,fumble};
 }
 function progress(c,m,p,read=false,h=-1){
  const {s,i,d:dc,y,routes,targets,open,k,run,kick,sack,miss,finish,who,stop,target}=m;
  const {o,d}=setup(s),start=yard(s,0);
  if(c)field(c,s,!read);
  const q=ease(portion(p,0,.33)),release=.42,catchAt=.79,fly=portion(p,release,catchAt),carry=portion(p,catchAt,1);
  const qb=[412,y+57+q*14];
  const put=(arr,id,pt)=>{arr[id][0]=pt[0];arr[id][1]=pt[1]};
  const march=(arr,id,to,t)=>put(arr,id,lerp(arr[id],to,t));
  put(o,0,qb);
  for(let j=0;j<5;j++)march(o,j+6,[o[j+6][0]+(j-2)*6,y+(run?-32:36)],portion(p,0,.96));
  for(let j=0;j<4;j++)march(d,j+7,[d[j+7][0]+(j-2)*7,y+(run?-57:3)],portion(p,0,.95));
  for(let j=4;j<=5;j++)march(o,j,[o[j][0]+(j===4?-18:12),Math.max(start-48,y-(j===4?132:88))],p);
  let football,ang=1.57,r=7;
  if(kick){
   const u=portion(p,.23,1),ax=miss?506:426,ay=start-117;
   march(o,0,[412,y+35],ease(portion(p,0,.23)));o[0][2]=shirt(s.us,22);
   rect(c,367,ay,90,6,'#ffca29');rect(c,363,ay-16,7,33,'#ffca29');rect(c,454,ay-16,7,33,'#ffca29');
   line(c,412,y+25,ax,ay,'#fffda862',2,true);
   football=lerp([412,y+25],[ax,ay],u);
   r=8+8*Math.sin(Math.PI*u);ang=u*16+1;
   if(p<.23)football=lerp([412,y],[412,y+25],p/.23);
  } else if(run){
   const track=[[354,y+87],[415,y+71],[546,y+62],[605,y+22],finish];
   put(o,1,pathAt(track,p));
   for(let id of [0,1])march(o,id+2,[o[id+2][0]+(id?-4:71),Math.max(start-30,y-74)],p);
   for(let id of [0,1,2,3,4,5,6]){
    let u=id===4?1:.42;
    let a=id===4?0:id===1?39:-(id+1)*19;
    const off=dc===0?-24:dc===1?24:26;
    const goal=[finish[0]+a,finish[1]+(id===4?off:18)];
    if(id===4&&dc===0)march(d,id,[556,y-12],q);
    if(dc===2&&id>4)march(d,id,[id===5?175:630,Math.max(start-65,y-164)],q);
    if(dc===0&&(id===2||id===3))march(d,id,[id===2?459:524,y+18],q);
    march(d,id,goal,u*portion(p,.10,1));
   }
   const runner=o[1].slice(0,2);
   football=p<.16?lerp([412,y],qb,p/.16):p<.35?lerp(qb,runner,(p-.16)/.19):[runner[0]+9,runner[1]-13];
   if(c&&p>.27) {
    const samples=Math.ceil(18*p);
    for(let n=0;n<samples;n++)line(c,...pathAt(track,p*n/samples),...pathAt(track,p*(n+1)/samples),'#fff4999e',3);
   }
  }else {
   for(let j=0;j<2;j++){
    let frac=portion(p,0,catchAt),to=targets[j],spot=pathAt(routes[j],frac);
    if(!read&&k===j&&!miss&&!sack)spot=lerp(spot,finish,carry);
    const cover=[spot[0]+(j===0?1:-1)*(open[j]?58:25),spot[1]+(open[j]?24:-16)];
    march(d,j,cover,ease(portion(p,0,.42)));put(o,j+2,spot);
    if(!read&&k===j&&!miss&&!sack)march(d,j,[finish[0]+(j===0?24:-24),finish[1]-2],carry);
   }
   for(let j=2;j<=6;j++){
    const m=dc===0?[[354,y+53],[479,y+51],[550,y+45],[232,y-48],[605,y-60]]:dc===1?[[336,y-48],[427,y-53],[543,y-43],[283,y-104],[556,y-116]]:[[291,y-80],[477,y-81],[570,y-95],[185,y-184],[628,y-181]];
    const u=m[j-2];u[1]=Math.max(start-77,u[1]);march(d,j,u,portion(p,0,.65));
   }
   march(o,1,[314,y+51],q);
   if(read) {
    for(let j=0;j<2;j++){
     const [x,Y]=o[j+2],col=j?cyan:accent,pt=targets[j];
     if(h===j||h===-1)trace(c,[[x,Y],pt],col,h===j?5:3,true);
     if(h===j)trace(c,[[qb[0],qb[1]-20],pt],col,3,true);
    }
    if(h===2)trace(c,[qb,[508,y+32],[523,y-35]],accent,4);
   }
   if(sack){
    // The guard steps across as the rusher beats the center. Keep the
    // quarterback and the tackler visible even on short sacks.
    const rush=ease(portion(p,.35,.83));
    for(let j=6;j<=10;j++)march(o,j,[[299,334,453,489,525][j-6],y+18],rush);
    march(d,9,[finish[0]-30,finish[1]],ease(portion(p,.34,.85)));
    march(o,0,finish,portion(p,.4,.87));football=[o[0][0]+10,o[0][1]-12];
   }else if(!read&&k===2){
    put(o,0,pathAt([qb,[519,y+26],finish],portion(p,.35,1)));march(d,3,[finish[0]+24,finish[1]],portion(p,.43,1));football=[o[0][0]+8,o[0][1]-10];
   }else if(p<=release||read)football=[qb[0]+9,qb[1]-12];
   else{
    const from=[qb[0]+9,qb[1]-12],to=[target[0],target[1]];
    football=lerp(from,to,fly);
    const lift=Math.sin(Math.PI*fly);r=7+5*lift;ang=2.4*fly+Math.atan2(to[1]-from[1],to[0]-from[0]);
    if(c)circle(c,football[0],football[1]+lift*26,6,'#06261960');
    const trail=lerp(from,to,Math.max(0,fly-.25));if(c)line(c,...trail,...football,'#ffffb7ae',4);
    if(p>=catchAt)football=m.pickoff?lerp(to,[d[k][0]+9,d[k][1]-9],ease(carry)):miss?lerp(to,finish,carry):[o[k+2][0]+9,o[k+2][1]-10];
   }
   if(p<.17)football=lerp([412,y],[421,y+59],p/.17);
  }
  const clash=m.liveFlag&&contact(m,o,d,p);
  if(m.fumble&&p>.76){
   const bob=portion(p,.76,1);
   football=lerp(football,[d[4][0]-8,d[4][1]-11],ease(bob));football[0]-=Math.sin(Math.PI*bob)*31;football[1]-=22*Math.abs(Math.sin(2*Math.PI*bob))*(1-bob);ang+=bob*12
  }
  if(!c)return {o,d};
  if((m.pickoff||m.fumble)&&p>.86)circle(c,...d[m.pickoff?k:4].slice(0,2),23,null,accent,3);
  roster(c,s,o,d,kick?0:run?p<.30?0:1:read||p<release?0:miss||p<catchAt?-1:who,(!s.us&&!read&&p>.54&&!miss)?stop:-1);
  if(clash)contactFlash(c,clash);
  oval(c,...football,ang,r);
  if(read){
   for(let j=0;j<2;j++){
    const [x,a]=o[j+2],text=open[j]?'Open':'Covered';
    pill(c,x,a-44,'#'+o[j+2][2]+'  ·  '+text,h===j?accent:white,123);
   }
  }
  return {o,d};
 }
 // A coverage read and its throw are parts of the same snap.
 function coach(s,ids,plan){
  let options;
  const special=ids.find(j=>j>=3),fourth=s.n===4,late=q===4&&time<90||ot&&leg;
  const margin=lead(s.us),need=late&&margin<0&&(margin<-3||special===4);
  if(!s.us)options=plans([defense[s.look===0?0:1],dtext[s.look===0?0:1]],[defense[s.look===0?1:2],dtext[s.look===0?1:2]],s.look===0?0:1,s.look===0?1:2);
  else if(plan)options=plans(['Check underneath',`Throw to #${shirt(true,3)} if open or run with #${shirt(true,0)}.`],[`Trust #${shirt(true,2)}`,'Give the longer route a chance.'],plan.open[1]?1:2,0);
  else{
   const short=ids.indexOf(ids.includes(0)&&s.look!==0?0:1),long=ids.indexOf(ids.includes(2)?2:1);
   const a=special&&!need?2:short;
   const b=special&&!need&&(special===3&&(s.y-s.to>2||late&&margin<0||!fourth)||special===4&&s.y-s.to>3)?2:long;
   const describe=n=>({name:[...calls,'Punt'][ids[n]],desc:ids[n]===4?'Give up possession for field position.':descriptions()[ids[n]],index:n});
   options=[describe(a),describe(b)];
   // If both season plans would kick, the short handoff still offers a live alternative.
   if(a===b)options[1].oneCall=describe(a===2?long:0)
  }
  let urgent='';
  if(!plan){
   if(fourth)urgent=s.us?'Fourth down. Decide how to use your last down.':'Fourth down. A stop ends their drive.';
   else if((ot||q===4&&time<=120&&Math.abs(margin)<=8)&&(time<=50||s.y<=20||s.snaps===0))urgent=ot?'Overtime. Take control of this possession.':'It’s a one-score game. Take over for the finish.'
  }
  // At full snap counts an increased role means more touches or reads.
  // Keep special teams, urgent decisions and personal play calls intact.
  if(s.us&&!urgent&&!special&&(series+s.snaps)%3===0){
   if(plan){
    const target=[0,1].find(i=>slot(true,i+2).workload===3&&plan.open[i]);
    if(target!==undefined)options=options.map((opt,i)=>i===1-target?opt:{
      name:'Feature #'+shirt(true,target+2),desc:'Throw to the open receiver.',index:target});
   }else{
    const pass=slot(true,0).workload===3||[2,3].some(i=>slot(true,i).workload===3);
    const run=slot(true,1).workload===3;
    const play=run&&(!pass||(series+s.snaps)%2===0)?0:pass?1:null;
    const index=ids.indexOf(play);
    if(index>=0&&!options.some(o=>o.index===index)){
     options[play===0?1:0]={name:calls[play],desc:descriptions()[play],index};
    }
   }
  }
  const meta=assistant('drive'+series+':'+Math.floor(s.snaps/2),options,urgent,'Drive '+series);
  if(fourth)meta.closeLate=true;
  return meta
 }
 function play(s,i){
  const defenseCall=s.tactical?(G.tactics.response?pick([1,2]):0):s.us?(rand()<stayHome?s.look:pick([0,1,2])):i;
  const offenseCall=s.us?i:rand()<formationRate?s.look:pick([0,1,2]);
  const [jump,offside]=preRates(offenseCall,defenseCall),whistle=rand();
  if(whistle<jump+offside) {
   if(s.tactical)G.tactics.record(+(i!==0),0);
   return flag(s,whistle<jump?'falseStart':'offside');
  }
  const plan=hands(s,offenseCall,defenseCall);
  if(s.us&&[1,2].includes(i)){
   G.animate({eventKind:'coverage',eventSide:s.us,kicker:calls[i],title:'Read the coverage',body:`Watch #${shirt(true,2)} on the left and #${shirt(true,3)} on the right.`,duration:1.1,draw(c,p){progress(c,plan,p*.35)},done(){
    G.report?.(plan.open[0]?(plan.open[1]?'Both receivers are open.':`#${shirt(true,2)} is open on the left.`):plan.open[1]?`#${shirt(true,3)} is open on the right.`:'Both receivers are covered.');
    const uncovered=plan.open[0]?(plan.open[1]?'Both receivers are open.':`#${shirt(true,2)} is open on the left.`):plan.open[1]?`#${shirt(true,3)} is open on the right.`:'Both receivers are covered.';
    G.note({headline:'Play in progress',tag:`${G.name(true)} offense`,detail:uncovered+' Same down. Choose who gets the ball.',next:down(s),tone:'neutral'});
    const assistant=s.tactical?(!plan.open[0]&&plan.open[1]?1:0):null;
    ask({assistant,grid:grid('read',true,s),coach:coach(s,[],plan),...yardMetric(s,true),kicker:`Quarterback  /  #${shirt(true,0)}`,title:'Who gets the ball?',body:'Throw or run. You need '+yd(s.y-s.to)+' to reach the yellow line.',choices:[0,1,2].map(k=>{
     const len=k<2?Math.min(s.y,plan.targets[k][2]):0;
     return {...snapOdds(s,k,plan),playerId:slot(true,k===2?0:k+2).id,name:[`Throw to #${shirt(true,2)}`,`Throw to #${shirt(true,3)}`,`Run with #${shirt(true,0)}`][k],desc:k===2?'Keep it and run right. Watch the rush.':(len===s.y?'End zone':len+' yards')+' · '+(plan.open[k]?'Space to make the catch.':'A defender is close.'),icon:k===2?icon(0):icon(k,false,true),run(){finish(makePlay(plan,k),true)}}
    }),draw(c,h){progress(c,plan,.35,true,h);fieldKey(c,s)}})
   }});
  }else if(offenseCall===0)finish(makePlay(plan,0),false);
  else G.animate({eventKind:'coverage',eventSide:false,kicker:defense[i],title:'Watch the routes',
   body:team(false)+' #'+shirt(false,0)+' reads your coverage.',duration:1.1,
   draw(c,p){progress(c,plan,p*.35)},done(){
    const scramble=!plan.open[0]&&!plan.open[1]&&rand()<escape;
    finish(makePlay(plan,scramble?2:plan.open[0]||rand()<secondLook?0:1),true)
   }})
 }
 function driveSwitch(s,result,body){
  const {o,d,y}=setup(s);
  return {type:'drive',ours:s.us,down:down(s),spot:spot(s.y),result,body,draw(c,p){
   c.save();
   const inset=.135*(1-ease((p-.82)/.18));
   rect(c,0,0,824,640,'#081a2c');c.translate(412*inset,0);c.scale(1-inset,1-inset);
   field(c,s);
   function enter(players,home){
    return players.map(([x,v,no],i)=>{
     const t=ease((p-.014*((i*5)%11)-(home?.015:.09))/.55);
     const X=mix(home?-50:874,x,t),Y=v+Math.sin(Math.PI*t)*(i%2?22:-22);
     if(t>0&&t<1)line(c,X,Y,X+(home?-1:1)*Math.sin(Math.PI*t)*48,Y,home?'#81d0ff90':'#ffce6fa0',5);
     return [X,Y,no]
    })
   }
   const lineY=yard(s,s.to);
   if(p>.44){
    c.save();c.globalAlpha=ease((p-.44)/.18);
    line(c,98,lineY,mix(98,726,ease((p-.44)/.29)),lineY,accent,4);
    pill(c,412,lineY,s.to?'FIRST DOWN LINE':'GOAL LINE',accent,158);
    c.restore()
   }
   roster(c,s,enter(o,s.us),enter(d,!s.us));
   oval(c,mix(848,412,ease((p-.22)/.54)),y-2,-p*3*Math.PI);
   c.restore()
  }}
 }
 // Midfield has its own wide camera. The face is selected by the game once,
 // then the same analytic trajectory is used by ordinary play and replays.
 function tossArt(c,p,win,view){
  const pi=Math.PI,flip=view==='flip',intro=view==='intro';
  const calm=typeof window!=='undefined'&&window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  const t=flip&&!calm?clamp(p):intro?0:1;
  const airborne=clamp((t-.035)/.635),rise=4*airborne*(1-airborne);
  const bounce=clamp((t-.67)/.145),hop=4*bounce*(1-bounce);
  const reveal=ease((t-.67)/.14),spin=airborne*(win===G.home?6:7)*pi;
  const slow=intro&&!calm?Math.sin(p*1.4):0;
  const tint=win?sky:gold;
  function ramp(x,y,u,v,...colors){
   const g=c.createLinearGradient(x,y,u,v);colors.forEach((k,i)=>g.addColorStop(i/(colors.length-1),k));return g
  }
  function headline(str,x,y,size,ink,max){
   c.save();c.translate(x,y);c.transform(1,0,-.075,1,0,0);
   c.font=size+'px Impact, "Arial Black", sans-serif';c.textAlign='center';c.textBaseline='middle';
   c.fillStyle=ink;c.fillText(str,0,0,max);c.restore()
  }
  c.save();
  const mid=276;
  // A slow push toward midfield with opposing captains at the 50.
  const push=1+.105*rise;
  c.translate(412,mid);c.scale(push,push);c.translate(-412,-mid);
  rect(c,-30,-20,884,700,'#116141');
  for(let band=-3;band<4;band++){
   const y=mid+band*96;
   if(band%2)rect(c,-20,y,864,96,'#87d87425');
   line(c,0,y,824,y,band?'#f4ffe89e':'#f4ffe8ce',band?2:4);
   for(let k=1;k<5;k++)for(const x of [42,288,536,782])line(c,x-8,y+k*19.2,x+8,y+k*19.2,'#f4ffe8a0',2)
  }
  for(const side of [-1,1]){
   for(const dy of [-192,0,192]){
    c.save();c.translate(412+side*319,mid+dy);c.rotate(-side*pi/2);
    label(c,dy?'40':'50',0,0,44,'#fcfff4b0','center',900);c.restore()
   }
   const home=side<0,color=home?sky:gold;
   for(let j=0;j<3;j++){
    const x=412+side*(194+25*Math.abs(j-1)+7*rise),y=mid+(j-1)*84;
    if(reveal&&home===win)circle(c,x,y,32,color+'32',color,2);
    marker(c,x,y,shirt(home,[0,15,1][j]),home,24)
   }
  }
  const shade=c.createRadialGradient(412,mid,45,412,mid,470);
  shade.addColorStop(0,'#caffb41c');shade.addColorStop(.54,'#072f2920');shade.addColorStop(1,'#001931aa');
  rect(c,0,0,824,640,shade);
  c.restore();
  c.save();
  rect(c,0,0,824,166,ramp(0,0,0,166,'#051327eb','#05132788','#05132700'));
  c.save();c.globalAlpha=1-ease(rise/.52);
  const top=reveal>.45?(win===G.home?'HEADS':'TAILS'):'COIN TOSS',color=reveal>.45?tint:'#fff';
  for(const s of [-1,1]){
   const x=412+s*(top==='COIN TOSS'?132:96);
   line(c,x,53,x+s*84,53,s<0?sky:gold,3);line(c,x,62,x+s*46,62,'#ffffff70',2)
  }
  headline(top,412,60,56,'#04192da8',400);headline(top,412,56,56,color,400);
  c.restore();
  // Elliptical projection of the milled edge and a reflective enamel face.
  const radius=117+rise*61+hop*9+reveal*7;
  const angle=spin+.20*(1-airborne)+.075*slow+.24*hop;
  const face=Math.cos(angle),heads=face>=0,foreshortening=Math.max(.006,Math.abs(face));
  const cx=412+24*Math.sin(airborne*2*pi)*rise,cy=mid-89*rise-18*hop+slow*2;
  c.save();c.translate(416,mid+18);c.scale(1,.86);
  const shadow=c.createRadialGradient(0,0,44,0,0,161+rise*47);
  shadow.addColorStop(0,'#021120d9');shadow.addColorStop(.65,'#02112087');shadow.addColorStop(1,'#02112000');
  c.globalAlpha=1-rise*.65;circle(c,0,0,215,shadow);c.restore();
  const contact=Math.sin(pi*clamp((t-.67)/.17));
  if(contact>0){c.save();c.globalAlpha=contact;circle(c,412,mid,129+32*bounce,null,tint,4);c.restore()}
  c.save();c.translate(cx,cy);c.rotate(.23*Math.sin(pi*airborne)+.055*slow);c.scale(radius/120,radius/120);
  const thickness=4+14*Math.abs(Math.sin(angle));
  const edge=ramp(-120,0,120,0,'#704221','#ffdc7c','#976027','#fff6b2','#a66324','#ecc475','#603513');
  const metal=ramp(-75,-115,75,115,'#a85d1a','#fff1a7','#d49634','#fffad7','#f0c05a','#80501a');
  rect(c,-120,-thickness/2,240,thickness,edge);
  for(let j=-116;j<=116;j+=4)line(c,j,-thickness/2,j,thickness/2,'#572f164f',1.4);
  c.save();c.translate(0,thickness/2);c.scale(1,foreshortening);circle(c,0,0,120,edge);c.restore();
  c.translate(0,-thickness/2);c.scale(1,foreshortening);
  circle(c,0,0,120,metal,'#fff0b4',1.4);
  circle(c,0,0,114,null,'#80551c',1.4);
  circle(c,0,0,110,null,'#fff5ad',1.3);
  circle(c,0,0,104,paintKit(heads===G.home),'#aa6820',2);
  for(let i=0;i<60;i++){
   c.rotate(pi/30);line(c,0,-99,0,i%5?-96:-91,i%5?'#efda917c':'#fff1b4',i%5?1.8:3)
  }
  circle(c,0,0,85,ramp(-55,-60,62,58,paintKit(heads===G.home),'#05193c'),metal,2.5);
  G.crest(c,heads===G.home,0,0,148);
  const shine=-66+24*slow+Math.sin(angle)*126+reveal*48;
  const gleam=ramp(shine-85,-45,shine+80,32,'#fff0','#fff1','#fffff353','#fff1','#fff0');
  circle(c,0,0,118,gleam);
  c.restore();
  // The legend stays in the same place through landing, so color and team
  // ownership are never the only signs of the result.
  rect(c,0,418,824,222,ramp(0,418,0,618,'#04162800','#041628cf','#041628'));
  for(const home of [true,false]){
   const x=home?0:412,ink=home?sky:gold;
   const hot=reveal>.45&&home===win;
   rect(c,x,536,412,104,ramp(x,536,x+412,640,paintKit(home),'#071327'));
   rect(c,x,536,412,4,ink);if(hot)rect(c,x,540,412,100,'#ffffff14');
   G.crest(c,home,x+(home?62:350),590,80);
   const a=home?'left':'right',tx=x+(home?117:295);
   label(c,team(home).toUpperCase(),tx,573,Math.min(25,348/team(home).length),'#fff',a,900);
   label(c,home===G.home?'HEADS':'TAILS',tx,606,20,ink,a,900)
  }
  line(c,412,542,412,640,'#06132e',4);
  const won=reveal>.45;
  const text=won?(win?'YOU WIN THE TOSS':`${G.name(false).toUpperCase()} WIN THE TOSS`):tossCall.toUpperCase();
  headline(text,412,489-7*reveal,43,'#05162a',730);
  headline(text,412,486-7*reveal,43,won?tint:'#fff',730);
  c.restore()
 }

 // The period sheet is read-only. An unplayed quarter is different from a shutout.
 function gridBreak(c,p,title,sub,rows,focus){
  const t=typeof window!=='undefined'&&window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches?1:clamp(p);
  const tint=focus==null?'#fff':focus?sky:gold;
  const count=rows[0].length,totals=rows.map(row=>row.reduce((sum,n)=>sum+(n??0),0));
  const populated=rows[0].reduce((last,v,i)=>v==null?last:i,-1);
  const current=title==='OVERTIME'&&count===5?4:populated;
  const xAt=i=>375+(i+.5)*285/count;
  function ramp(x,y,u,v,...colors){
   const g=c.createLinearGradient(x,y,u,v);colors.forEach((k,i)=>g.addColorStop(i/(colors.length-1),k));return g
  }
  function big(s,x,y,size,col,max,align='center'){
   c.save();c.translate(x,y);c.transform(1,0,-.065,1,0,0);
   c.font=size+'px Impact, "Arial Black", sans-serif';c.fillStyle=col;c.textAlign=align;c.textBaseline='middle';
   c.fillText(s,0,0,max);c.restore()
  }
  c.save();c.translate(412,325);
  const zoom=1+.055*(1-ease(t/.72));c.scale(zoom,zoom);c.translate(-412,-325);
  rect(c,0,0,824,640,'#0a593d');
  for(let j=-4;j<4;j++){
   const y=325+j*93;
   if(j%2)rect(c,0,y,824,93,'#66c68a38');
   line(c,0,y,824,y,'#fff9',2.5);
   for(let n=1;n<5;n++)for(const x of [24,282,542,800])line(c,x-7,y+18.6*n,x+7,y+18.6*n,'#ffffff90',1.9);
   if(j%2===0)for(const side of [-1,1]){
    c.save();c.translate(412+side*326,y);c.rotate(side<0?Math.PI/2:-Math.PI/2);label(c,j?'40':'50',0,0,44,'#ffffffa8','center',900);c.restore()
   }
  }
  rect(c,0,0,824,640,ramp(0,0,0,640,'#03152aed','#06254088','#02192ed9'));
  c.restore();
  // Title and score sheet arrive on separate beats.
  c.save();
  const show=ease(t/.22);
  c.translate(0,-35*(1-show));c.globalAlpha=show;
  for(const side of [-1,1]){
   const x=412+side*77;
   line(c,x,52,x+side*78,52,side<0?sky:gold,3)
  }
  label(c,'FOOTBALL',412,53,18,'#e7f6ff','center',900);
  big(title,412,126,78,'#031528ae',700);big(title,412,121,78,'#fff',700);
  c.restore();
  c.save();
  const panel=1-(1-clamp((t-.03)/.31))**3;
  c.translate(0,35*(1-panel));c.globalAlpha=panel;
  rect(c,34,194,756,271,'#00101e57',14);
  rect(c,34,185,756,270,'#04162d',14,'#7dbad666',1.5);
  c.save();c.clip();
  rect(c,34,185,756,55,ramp(34,185,790,240,'#132f4b','#0c2441'));
  label(c,'TEAM',63,214,17,'#b8d8ee','left',900);label(c,'TOTAL',725,214,16,'#fff','center',900);
  for(let j=0;j<count;j++)label(c,j===4?'OT':'Q'+(j+1),xAt(j),214,17,j===current?gold:'#b8d8ee','center',900);
  for(let j=0;j<2;j++){
   const home=!j,selected=focus===home,y=294+j*107,ink=home?sky:gold;
   const rowIn=ease((t-.055-j*.045)/.20);
   c.save();c.translate((home?-1:1)*94*(1-rowIn),0);c.globalAlpha*=rowIn;
   rect(c,34,y-53,756,107,home?'#0c2442':'#111e3a');
   c.save();c.translate(374,y-53);c.transform(1,0,-.19,1,0,0);
   rect(c,-345,0,345,107,home?ramp(-330,0,0,0,'#164783','#0f305e'):ramp(-330,0,0,0,'#533573','#332355'));
   for(let i=0;i<3;i++)rect(c,-8-i*13,0,6,107,'#ffffff0c');
   c.restore();
   rect(c,34,y-53,selected?8:4,107,ink);
   G.crest(c,home,100,y,82);
   big(team(home).toUpperCase(),158,y+2,36,'#fff',168,'left');
   if(selected){
    rect(c,662,y-53,128,107,home?'#163d70':'#48306a');
    rect(c,785,y-53,5,107,ink)
   }
   c.restore()
  }
  if(current>=0)rect(c,xAt(current)-142.5/count,240,285/count,215,'#ffffff09');
  line(c,34,240,790,240,'#ffffff2e',1);
  line(c,34,347,790,347,'#ffffff3a',1.5);line(c,662,185,662,455,'#ffffff30',1.5);
  for(let j=0;j<count;j++){
   c.save();const enter=ease((t-.15-.033*j)/.14);
   c.globalAlpha*=enter;c.translate(0,12*(1-enter));
   for(let i=0;i<2;i++){
    const pts=rows[i][j];
    label(c,pts==null?'–':String(pts),xAt(j),295+i*107,28,pts==null?'#637c95':j===current?'#fff':'#d7ecff','center',800)
   }
   c.restore()
  }
  const end=ease((t-.27)/.16);
  c.save();c.globalAlpha*=end;
  for(let i=0;i<2;i++){
   const lit=focus===!i;
   big(String(totals[i]),725,298+i*107,61+6*Math.sin(Math.PI*end),lit?tint:'#fff',96)
  }
  c.restore();c.restore();c.restore();
  c.save();const next=ease((t-.29)/.18);
  c.globalAlpha=next;c.translate(0,16*(1-next));
  rect(c,60,493,704,70,'#031a31e8',9);
  rect(c,60,503,5,50,tint,3);
  c.fillStyle='#fff';c.font='bold 25px Arial, sans-serif';c.textAlign='center';c.textBaseline='middle';
  c.fillText(sub,412,529,652);
  c.restore()
 }

 // Special teams share the receiving team's field coordinates. The ball travels
 // toward the near end zone. The return moves upfield into the offensive view.
 function kickIcon(c,kind,i){
  const run=kind==='return',punt=kind==='punt';
  for(let j=1;j<=3;j++)line(c,5,j*14,71,j*14,'#c2faff26',1);
  if(run){
   const x=[12,38,64][i];
   for(let j of [12,38,64])circle(c,j,18,4,j===x?'#ffcf4c3d':'#ffc86877');
   for(let j of [-1,1]){ring(c,38+j*16,38,4,sky);arrow(c,38+j*16,32,38+j*21,21,cyan,1.8)}
   line(c,38,49,x,29,accent,3);arrow(c,x,29,x,6,accent,3);ring(c,38,49,4,sky)
  }else{
   const x=!punt&&i===1?63:38,y=punt?45:i===2?33:48;
   if(!punt)rect(c,4,45,68,10,'#9bb9ff38',2);
   for(let j of [-2,-1,1,2])ring(c,38+12*j,punt?19:12,2.7,sky);
   circle(c,x,y,7,'#ffe66647',accent,1.2);
   arrow(c,38,12,x,y,accent,2.7,true);ring(c,38,8,4,sky);
   if(punt)line(c,8,21,68,21,'#8cdcff',1)
  }
 }
 // The kick ends in the end zone. A separate spot marker shows where
 // the next series begins, so the dead ball never looks like a runback.
 function touchbackSpot(c,frame,x,y,goal,start,own){
  const {p,expired}=frame;
  const phase=(a,b)=>ease((p-a)/(b-a));
  const ripple=phase(0,.41),pin=phase(.05,.21);
  c.save();
  c.globalAlpha=1-ripple;
  circle(c,x,y,23+62*ripple,null,'#fff4bc',5);
  c.globalAlpha=1;
  circle(c,x,y,24+3*pin,null,'#07172a',6);
  circle(c,x,y,24+3*pin,null,accent,3);
  c.globalAlpha=pin;
  line(c,x,y-27,x,goal-32,'#08172a',5);
  line(c,x,y-27,x,goal-32,accent,2.5);
  rect(c,x-79,goal-68,158,36,'#061a30',7,accent,1.8);
  label(c,'NO RETURN',x,goal-49,18,accent,'center',900);
  c.restore();
  if(expired)return;
  // Sweep up to the spot, then open the new blue line from the center.
  const sweep=phase(.24,.57),spread=phase(.53,.76),mark=phase(.55,.71);
  if(sweep>0&&sweep<1){
   c.save();
   const sy=mix(goal-76,start,sweep),a=Math.sin(Math.PI*sweep);
   c.globalAlpha=a;
   const glow=c.createLinearGradient(0,sy,0,sy+68);
   glow.addColorStop(0,'#9aeaff9c');glow.addColorStop(1,'#83d4ff00');
   rect(c,98,sy,628,Math.min(68,goal-68-sy),glow);
   line(c,98,sy,726,sy,'#d2f8ff',4);c.restore()
  }
  if(spread<=0)return;
  c.save();
  const width=314*spread;
  line(c,412-width,start,412+width,start,'#06204d',9);
  line(c,412-width,start,412+width,start,'#48bcff',5);
  c.globalAlpha=mark;
  c.translate(412,start);
  const flash=phase(.55,.93);
  c.save();c.globalAlpha*=1-flash;circle(c,0,0,22+51*flash,null,'#caf3ff',4);c.restore();
  rect(c,-175,-24,350,48,'#071b31',8,sky,2);
  label(c,'1ST & 10',-96,1,22,white,'center',900);
  label(c,'OWN '+own,96,1,22,sky,'center',900);
  circle(c,0,0,33,'#0a2649',sky,3);
  ball(c,0,0,'football',18+5*Math.sin(Math.PI*mark),-.64+1.6*(1-mark));
  c.restore()
 }
 // Measure a live return from the catch, never from the kick or the goal line.
 // Field coordinates here count from the receiving team's end zone.
 function returnLocation(m,y){
  if(y===100||y===0)return 'End zone';
  if(y===50)return 'Midfield';
  return team(y<50?!m.us:m.us)+' '+Math.min(y,100-y)
 }
 function driveLabel(y){return y>=90?'1st & goal':'1st & 10'}
 function fairSignal(c,x,y,t){
  // Broadcast the wave as the punt comes down, before the catch.
  c.save();c.globalAlpha=ease(t*6);
  const side=x<475?1:-1;
  const cx=x+side*124;
  line(c,x+side*21,y-14,cx-side*73,y-37,'#091b2f',6);
  line(c,x+side*21,y-14,cx-side*73,y-37,accent,2);
  rect(c,cx-74,y-56,148,37,'#091b2f',7,accent,2);
  label(c,'FAIR CATCH',cx,y-36,18,accent,'center',900);
  for(let i=0;i<2;i++){
   const f=(t*1.7+i*.5)%1;
   c.save();c.globalAlpha*=1-f;
   c.beginPath();c.arc(x,y,27+20*f,-2.48,-.66);c.strokeStyle=accent;c.lineWidth=4;c.stroke();c.restore()
  }
  c.restore()
 }
 function returnSpot(c,m,frame,py,runX){
  const {p,expired}=frame,phase=(a,b)=>ease(portion(p,a,b));
  const from=py(m.land),end=py(m.end),x=runX(1),gain=m.end-m.land;
  const color=m.us?gold:sky,mark=phase(.02,.23);
  c.save();
  // Retrace the actual path, including a cut to the chosen lane.
  if(gain>0){
   const u=phase(.16,.57);
   const route=(stroke,width)=>{
    c.beginPath();
    for(let i=0;i<=48;i++){
     const f=u*i/48;
     c[i?'lineTo':'moveTo'](runX(f),mix(from,end,f))
    }
    c.strokeStyle=stroke;c.lineWidth=width;c.stroke()
   };
   // Leave the jersey and the ball unobstructed on the last few yards.
   c.save();c.beginPath();c.rect(0,0,824,640);c.moveTo(x+24,end);c.arc(x,end,24,0,Math.PI*2);c.clip('evenodd');
   route('#04162cce',11);route(color,5);
   if(u>0&&u<1)circle(c,runX(u),mix(from,end,u),6,white,color,2);
   c.globalAlpha=mark;
   circle(c,runX(0),from,8,'#0b1f36',accent,3);
   c.restore()
  }
  const pin=m.fair?phase(.06,.3):phase(.46,.72);
  const pulse=phase(0,.46);
  c.save();c.globalAlpha=1-pulse;
  circle(c,x,end,23+58*pulse,null,'#fff1b6',5);c.restore();
  if(!expired){
   // The blue line runs through the exact spot where the ball became dead.
   for(const edge of [98,726]){
    const px=mix(x,edge,pin);
    if(Math.abs(px-x)>25){
     const xx=x+Math.sign(edge-x)*25;
     line(c,xx,end,px,end,'#06204d',9);line(c,xx,end,px,end,'#48bcff',5)
    }
   }
  }
  circle(c,x,end,25,null,'#08152b',6);circle(c,x,end,25,null,accent,3);
  c.save();c.globalAlpha=mark;
  const cx=runX(0),cy=from+(gain>0?44:65);
  const catchText=m.fair?'NO RETURN':gain===0?'NO GAIN':'CAUGHT AT '+returnLocation(m,m.land).toUpperCase();
  const width=gain===0?164:280;
  const tx=Math.max(100+width/2,Math.min(724-width/2,cx));
  line(c,cx,from+(gain>0?8:27),tx,cy-17,'#07182c',5);
  line(c,cx,from+(gain>0?8:27),tx,cy-17,accent,2);
  rect(c,tx-width/2,cy-18,width,36,'#071b31',7,accent,1.6);
  label(c,catchText,tx,cy+1,17,accent,'center',900);c.restore();
  if(!expired){
   c.globalAlpha=pin;
   const cy=end-69+10*(1-pin);
   line(c,x,end-28,x,cy+23,sky,2);
   const cx=Math.max(292,Math.min(532,x));
   rect(c,cx-187,cy-25,374,50,'#071b31',8,sky,2);
   label(c,driveLabel(m.end).toUpperCase(),cx-101,cy+1,21,white,'center',900);
   line(c,cx-16,cy-13,cx-16,cy+13,'#5b809f',2);
   label(c,returnLocation(m,m.end).toUpperCase(),cx+84,cy+1,21,sky,'center',900)
  }
  c.restore()
 }
 function kickArt(c,m,p,h=-1,review=null){
  const preview=p<0,punt=m.kind==='punt',stop=m.touch||m.fair,returning=!m.us;
  const L=100-m.start,t=Math.max(0,p),style=preview&&m.us&&h>=0?h:m.style;
  const lane=preview&&returning&&h>=0?h:m.lane;
  const depart=punt?.185:.119,arrive=stop?.73:.562;
  const phase=(a,b)=>ease((t-a)/(b-a)),flight=clamp((t-depart)/(arrive-depart));
  const camera=ease(flight),run=stop?0:phase(arrive,.948);
  const team=ours=>G.name(ours).toUpperCase();
  const yards=preview?(punt?Math.max(-2,L-40):4):m.land;
  const caughtAt=stop?Math.max(yards,-5):yards;
  const hang=4*flight*(1-flight),roll=m.touch&&punt;
  const pitch0=punt?8:456/L,top=punt?179:120;
  const motion=stop?0:m.end-yards,spot=caughtAt+run*motion;
  const now=run;
  const reset=review?ease(portion(review.p,.06,.47)):0;
  const liveY=y=>mix(top+(L-y)*pitch0,445+(spot-y)*11.8-107*now,camera);
  // Keep both ends of a long return visible, even past midfield.
  const recapY=m.touch?y=>516-y*10.2:y=>(m.fair?387:306)+(m.end-y)*Math.min(11.8,234/Math.max(1,motion));
  const py=review?y=>mix(liveY(y),recapY(y),reset):liveY;
  const scale=mix(.9,1,camera),X=x=>412+(x-412)*scale;
  const side=m.side===0?-1:1,wide=style===1;
  const toX=punt?412+(wide?side*150:0):wide?412+side*208:style===2?364:412;
  const fieldX=[236,412,588][lane]??412;
  const cut=Math.min(1,Math.max(0,motion)/17);
  const finish=mix(toX,fieldX,cut),veer=fieldX<toX?-1:fieldX>toX?1:lane===2?-1:1;
  const runX=u=>mix(toX,finish,ease(u/.77))+veer*cut*35*Math.sin(2*Math.PI*u);
  const rx=runX(run);
  const radius=mix(12.5,14.5,camera);
  c.save();
  const turf=c.createLinearGradient(0,0,824,0);
  turf.addColorStop(0,'#071829');turf.addColorStop(.5,'#20445b');turf.addColorStop(1,'#071829');
  rect(c,0,0,824,640,turf);
  const left=X(98),right=X(726),span=right-left;
  rect(c,left-17,py(112),span+34,py(-12)-py(112),'#6e959c59');
  rect(c,left-8,py(111),span+16,py(-11)-py(111),'#f6fff2');
  c.save();c.beginPath();c.rect(left,py(110),span,py(-10)-py(110));c.clip();
  for(let i=0;i<100;i+=5)rect(c,left,py(i+5),span,py(i)-py(i+5)+.7,i%10?'#23774e':'#278456');
  for(let up of [true,false]){
   const y0=py(up?110:0),y1=py(up?100:-10),home=up?m.us:returning;
   rect(c,left,y0,span,y1-y0,paintKit(home));
   for(const dir of [-1,1])for(let k=0;k<4;k++)line(c,X(412+dir*(262+k*21)),y0,X(412+dir*(182+k*21)),y1,home?'#7bd4ff50':'#ffcf5c52',8);
   const name=team(home);
   for(let k=0;k<name.length;k++)label(c,name[k],X(412+(k-(name.length-1)/2)*Math.min(54,524/name.length)),(y0+y1)/2,Math.min(44,(y1-y0)*.44),'#fff','center',900);
   line(c,left,py(up?100:0),right,py(up?100:0),'#fff',4)
  }
  const shine=c.createLinearGradient(left,0,right,0);
  shine.addColorStop(0,'#052e2c33');shine.addColorStop(.5,'#c2ffe314');shine.addColorStop(1,'#052e2c33');rect(c,left,0,span,640,shine);
  for(let i=1;i<100;i++){
   const v=py(i);if(v<-38||v>678)continue;
   if(i%5===0)line(c,left,v,right,v,'#ffffffad',1.75);
   else for(let x of [109,331,493,715])line(c,X(x)-5,v,X(x)+5,v,'#ffffffda',1.5);
   if(!(i%10))for(let dir of [-1,1]){
    const x=X(412+dir*231);
    c.save();c.translate(x,v);c.rotate(-Math.PI*dir/2);label(c,String(Math.min(i,100-i)),0,0,26*scale,'#fcfff0ca','center',900);c.restore();
    if(i!==50){const a=i>50?-1:1;
     c.beginPath();c.moveTo(x,v+a*28);c.lineTo(x-4,v+a*21);c.lineTo(x+4,v+a*21);c.closePath();c.fillStyle='#ffffffb0';c.fill()}
   }
  }
  if(!review||m.touch){
   line(c,left,py(L),right,py(L),'#07338a70',7);line(c,left,py(L),right,py(L),'#73dbff',3.5)
  }
  if(!review&&!stop&&run>.9){
   c.save();c.globalAlpha=phase(.89,.966);line(c,left,py(m.end),right,py(m.end),'#f8df72',3.5,true);c.restore()
  }
  c.restore();
  for(let dir of [-1,1]){
   const x=X(412+dir*314),hub=dir===-1?m.us:!m.us;
   for(let y of [0,100])rect(c,x-5,py(y)-6,10,12,'#ff7a25',2);
   const mid=(dir===-1?x:824+x)/2;
   rect(c,mid-33,165,66,310,paintKit(hub),11);
   G.crest(c,hub,mid,207,51);
   c.save();c.translate(mid,313);c.rotate(dir*Math.PI/2);
   label(c,team(hub),0,0,17,white,'center',900);
   label(c,dir===-1?(punt?'PUNT':'KICK'):'RETURN',0,21,13,hub?sky:gold,'center',900);c.restore();
   const y=421,dirY=-dir;
   for(let k=0;k<3;k++){
    const v=y+dirY*(k*12-12);
    line(c,mid-10,v,mid,v+8*dirY,hub?sky:gold,3);line(c,mid+10,v,mid,v+8*dirY,hub?sky:gold,3)
   }
  }
  if(review){
   c.save();c.globalAlpha=.32*reset;
   rect(c,left,0,span,py(0),'#02172c');
   rect(c,left,py(0),span,py(-10)-py(0),'#0b0f24');
   c.restore()
  }
  // The punt begins with a long snap. On a kickoff the kicker approaches the tee.
  const snap=phase(0,.085),approach=phase(punt?.088:0,depart);
  const depth=Math.min(14,m.start+7),knee=punt?L+depth-3:L;
  const kickX=punt?412:mix(385,412,approach),kickY=punt?L+depth-3*approach:L+7-5*approach;
  const place=(x,y,n,us,focus=false)=>{
   const v=py(y);
   if(v>-25&&v<665)marker(c,X(x),v,n,us,radius,focus)
  };
  const toBall=phase(depart,arrive),follow=ease((t-.1)/.8);
  // Keep one free coverage player and one outside pursuer. The other eight meet
  // their blockers in distinct lanes, with an opening at the selected cut.
  const hit=Math.max(1,Math.min(8,Math.round((finish-155)/57))),help=hit+(finish<412?1:-1);
  const cover=coverSlots.map(i=>shirt(m.us,i)),protect=protectSlots.map(i=>shirt(returning,i));
  const base=Math.max(0,Math.min(95,stop?caughtAt+15:m.end));
  const group=phase(depart+.035,arrive+.148);
  c.save();c.globalAlpha=1-reset;
  for(let j=0;j<10;j++){
   const x=155+57*j,v=j-hit,d=Math.abs(v),free=!stop&&(j===hit||j===help);
   const x0=punt?[149,246,310,344,378,412,446,480,576,675][j]:[144,192,238,285,334,490,539,586,633,680][j];
   const y0=L+(punt?(j===1||j===8?5:2.1):3.8);
   const tx=x+(j%2?-5:5),ty=base+4.2+Math.min(9,d*1.48)+(j%2?2.5:0);
   const front=punt?j===0||j===9||j>=2&&j<=7:j%2===0;
   const blockerX=punt?x0:front?171+60*j:211+(j-1)*50;
   const blockerY=punt?(front?L-2.3:L-11):L-(front?13:26+(j===3||j===7?13:3));
   const kickFrom=punt?x0:x0+8*Math.sin(j),rush=phase(punt?.05:depart,arrive);
   const catchLine=Math.min(L-2,ty+8+(j%3));
   const btx=free?tx+(j===hit?(hit<help?-1:1)*19:0):tx-8;
   const bty=free?ty+3.5:ty-2.45;
   const off=mix(blockerX,btx,group),offY=mix(blockerY,bty,group);
   place(off,offY,protect[j],returning);
   const meet=phase(arrive,j===hit?.943:j===help?.982:.785);
   const finalX=free?finish+(j===hit?-20:32):tx;
   const finalY=free?m.end+(j===hit?1.98:.95):ty;
   const tx0=mix(kickFrom,tx,rush),ty0=mix(y0,catchLine,rush);
   place(mix(tx0,finalX,meet),mix(ty0,finalY,meet),cover[j],m.us)
  }
  place(kickX,mix(kickY,knee-19,follow),shirt(m.us,punt?23:22),m.us,t<=depart&&m.us);
  c.restore();
  const startY=punt?Math.max(2,L-41):4;
  const carrierX=mix(412,rx+(roll?119:0),toBall),carrierY=mix(startY,spot+(roll?8:0),toBall);
  if(preview&&h>=0&&!punt){
   const into=returning?fieldX:toX,from=returning?py(startY):py(L);
   const aim=returning?py(36):py([0,8,19][style]);
   if(!returning){circle(c,X(into),aim,26,'#ffda5d33',gold,2.1);circle(c,X(into),aim,14,null,'#ffefad99',1.8)}
   const route=[[412,from],[X(mix(412,into,.78)),mix(from,aim,.54)],[X(into),aim]];
   trace(c,route,'#0a1b32ad',7);trace(c,route,accent,3.8,true);
  }
  if(!preview&&!stop&&run>0){
   c.save();c.globalAlpha=.75*(1-phase(.901,1));
   for(let j=0;j<7;j++){
    const a=Math.max(0,run-.262+j*.036),b=Math.min(run,a+.037);
    const Xr=q=>X(runX(q));
    line(c,Xr(a),py(yards+a*motion),Xr(b),py(yards+b*motion),returning?sky:gold,1+j*.85)
   }
   c.restore()
  }
  place(carrierX,carrierY,shirt(returning,1),returning,(preview&&returning)||(!preview&&flight>.48&&!roll));
  if(!preview&&flight>0&&flight<1){
   const rr=18+36*(1-flight);
   circle(c,X(toX),py(caughtAt),rr,'#ffe45b21',accent,2.2);
   for(let a=0;a<4;a++){
    const b=a*Math.PI/2;line(c,X(toX)+(rr-7)*Math.cos(b),py(caughtAt)+(rr-7)*Math.sin(b),X(toX)+(rr+6)*Math.cos(b),py(caughtAt)+(rr+6)*Math.sin(b),accent,2.3)
   }
  }
  const flightPath=u=>{
   const z=4*u*(1-u);
   const x=X(mix(412,toX,u))+z*24;
   const y=py(mix(knee,caughtAt,u));
   return [x,y-56*z,y]
  };
  if(t<depart){
   oval(c,412,py(punt?mix(L,kickY-1.8,snap):L),1.57+snap*(punt?7:0),8)
  }else if(t<arrive){
   const [x,y,ground]=flightPath(flight);
   c.save();c.translate(x,ground+6);c.scale(1,.53);
   circle(c,0,0,10+4*hang,'#05122477');c.restore();
   for(let i=0;i<8;i++){
    const a=Math.max(0,flight-.12+i*.015),b=Math.min(flight,a+.015);
    const [x1,y1]=flightPath(a),[x2,y2]=flightPath(b);
    line(c,x1,y1,x2,y2,'rgba(255,241,169,'+(.08+.08*i)+')',i*1.45+1)
   }
   oval(c,x,y,1.57+flight*18,9+9*hang);
  }else{
   const bx=roll?X(toX):X(carrierX)+15,by=roll?py(caughtAt)-3:py(carrierY)-9;
   oval(c,bx,by,roll?1.2:2.1,8);
   const impact=phase(arrive,arrive+.123);
   if(impact<1){c.save();c.globalAlpha=1-impact;circle(c,X(toX),py(caughtAt),15+impact*46,null,'#ffdf68',4);c.restore()}
   if(!review&&!stop&&t>.921){
    const pop=phase(.921,1);
    circle(c,X(carrierX),py(spot),24+pop*17,null,'#ffe680',2.8);
    for(let i=0;i<9;i++){
     const a=i*2*Math.PI/9;
     line(c,X(carrierX)+45*Math.cos(a),py(spot)+45*Math.sin(a),X(carrierX)+(45+15*pop)*Math.cos(a),py(spot)+(45+15*pop)*Math.sin(a),'#fff6c7',2.5)
    }
   }
  }
  if(review){
   if(m.touch)touchbackSpot(c,review,X(toX),py(caughtAt),py(0),py(m.end),m.end);
   else returnSpot(c,m,review,py,runX);
   c.restore();return
  }
  if(m.fair&&t>.49)fairSignal(c,X(carrierX),py(carrierY),portion(t,.49,1));
  const gain=Math.round(spot-yards);
  const face=preview||t<depart?(punt?'PUNT':m.start===20?'FREE KICK':'KICKOFF')+'   /   OWN '+m.start:
   t<arrive?(punt?'PUNT IN FLIGHT':'KICK IN FLIGHT'):
   m.touch?'IN THE END ZONE':m.fair?'NO RETURN':
   t>.933?gain===0?'NO GAIN':gain>0?gain+'-YARD RETURN':'LOSS OF '+(-gain)+' YD':'RETURN   /   '+gain+' YD';
  if(t<depart||t>depart+.042){
   const w=254;
   rect(c,412-w/2,9,w,36,'#06172ef5',7);
   rect(c,412-w/2,16,4,22,(t<arrive?m.us:returning)?sky:gold,2);
   label(c,face,412,28,16,'#f6fbff','center',900)
  }
  c.restore()
 }

 // Enumerate possible outcomes once. The choice percentages and actual draw
 // come from the same distribution, with no outcome revealed on hover.
 function sample(rows){
  let x=rand();for(const a of rows){x-=a.w;if(x<=0)return a}
  return rows[rows.length-1]
 }
 const probability=(rows,test)=>clamp(rows.reduce((p,a)=>p+(test(a)?a.w:0),0));
 const average=(rows,f)=>rows.reduce((p,a)=>p+f(a)*a.w,0);
 const kickNames=['Deep kick','Directional kick','Short kick'],returnNames=['Return left','Up the middle','Return right'];
 function kickTable(base,index){
  const rows=[],punt=base.kind==='punt',style=base.us?index:base.style;
  const starts=punt?[[.24,36],[.46,42],[.24,47],[.06,52]]:
   [[[.48,-4],[.34,2],[.18,7]],[[.13,-1],[.42,4],[.35,9],[.10,14]],[[.25,12],[.52,17],[.23,22]]][style];
  for(let [weight,dist] of starts){
   const puntShift=punt?Math.round(bounded(.85*edge(base.us,23,'puntYards','punts',41,18),4)):0;
   const land=punt?Math.max(-7,100-base.start-dist-puntShift):dist+35-base.start-Math.round(3*form(base.us,22,6));
   const lane=base.us?(style===1?2:1):index;
   const m={...base,land,style,lane,touch:land<=0,fair:false};
   if(m.touch){rows.push({...m,w:weight,end:punt?20:25});continue}
   const free=base.gap===lane;
   const fair=punt?(base.us?.34:lane===1?.5:.2):0;
   if(fair)rows.push({...m,fair:true,w:weight*fair,end:land});
   const gains=punt?[[.32,2],[.40,6],[.21,12],[.07,21]]:
     style===0?[[.18,12],[.40,20],[.30,26],[.12,39]]:
     style===1?[[.29,9],[.38,15],[.20,21],[.13,41]]:
     [[.44,5],[.34,10],[.15,16],[.07,38]];
   for(const [chance,yards] of gains){
    const offset=base.us?0:free?5:lane===1?1:-2;
    const cut=!base.us&&style===1&&lane!==base.side?2:0;
    const extra=!base.us&&lane!==1&&yards>=20?4:0;
    const end=Math.min(96,land+Math.max(0,yards+offset+extra-cut+Math.round(3*form(!base.us,1,7))));
    rows.push({...m,end,w:weight*(1-fair)*chance})
   }
  }
  if(punt){
   const risk=blockRisk(base,'punt');
   for(const row of rows)row.w*=1-risk;
   const own=Math.min(100,100-base.start+6);
   for(const [gain,part] of [[0,.56],[4,.31],[13,.13]]){
    rows.push({...base,land:own,end:Math.min(100,own+gain),blocked:true,w:part*risk})
   }
  }
  return rows
 }
 function kickPlay(m,name){
  const {us,end,touch,fair,land}=m,back=!us,punt=m.kind==='punt';
  if(m.blocked)return blockKick({us,y:100-m.start,to:m.to,n:4,look:m.gap},'punt',land,end-land,pick([0,1]));
  const gain=end-land;
  specialSnap(us,m.kind);
  if(punt)record(us,23,{punts:1,puntYards:100-m.start-Math.max(0,land),inside20:+(end<20)});
  else record(us,22,{kickoffs:1});
  if(!touch&&!fair)record(back,1,punt?{puntReturns:1,puntReturnYards:gain}:{kickReturns:1,kickReturnYards:gain});
  const info=touch?'Touchback':fair?'Fair catch':gain+'-yard return';
  const copy=team(back)+' take over at '+yardName(100-end)+'.';
  const result=(punt?team(us)+' punt. ':team(us)+' kick off. ')+info+'. '+copy;
  clock(punt?'Punt':'Kickoff',us?'Coverage':'Returning');
  G.animate({eventKind:(punt?'punt':'kickoff')+(touch?'-touchback':fair?'-fair-catch':'-return'),eventSide:back,kicker:team(us)+(punt?' punt':' kick off'),title:name,body:`Watch the ball and #${shirt(back,1)}. Where will the next drive start?`,duration:touch?2.39:fair?2.66:3.85,
   draw(c,p){kickArt(c,m,touch?p*.9:p)},done(){
    tick(punt?int(6,12):touch?0:int(5,11));report(result);
    const tag=punt?'Punt   /   '+info:info;
    const kickEndsPeriod=!ot&&!time&&q%2===0;
    const startAt=end===50?'midfield':end<50?(back?'your ':'their ')+end+'-yard line':(back?`the ${G.name(false)}’ `:'your ')+(100-end)+'-yard line';
    const driveText=(back?'You start at ':`The ${G.name(false)} start at `)+startAt+'.';
    const desc=touch?'No return. '+team(back)+' start at their '+end+'.':fair?'Fair catch. No return. '+driveText:`#${shirt(back,1)} returns it `+yd(gain)+'. '+driveText;
    const resume=()=>period(()=>drive(back,end,tag,desc),back);
    if(touch){
     const cue={headline:'TOUCHBACK!',tag:(punt?'PUNT':'KICKOFF')+'   /   '+team(back).toUpperCase()+' BALL',
      detail:kickEndsPeriod?'No return. Time expired on the kick.':'No return. '+(back?'You start at your ':`The ${G.name(false)} start at their `)+end+'-yard line.',
      next:kickEndsPeriod?'End of Q'+q:'1st & 10  ·  Own '+end,top:true,tone:'neutral',duration:2.05};
     clock('Touchback','No return');
     return G.result(cue,(c,p)=>kickArt(c,m,1,-1,{p,expired:kickEndsPeriod}),resume)
    }
    const cue={headline:fair?'FAIR CATCH!':gain?gain+'-YARD RETURN!':'0-YARD RETURN',
     tag:(punt?'PUNT':'KICKOFF')+'   /   '+team(back).toUpperCase()+` #${shirt(back,1)}`,
     detail:(fair?'No return. ':'')+(kickEndsPeriod?'Time expired on the kick.':driveText),
     next:kickEndsPeriod?'End of Q'+q:driveLabel(end)+'  ·  '+returnLocation(m,end),
     top:true,tone:'neutral',duration:fair?1.85:2.12};
    clock(info,kickEndsPeriod?'Time expired':team(back)+' ball');
    return G.result(cue,(c,p)=>kickArt(c,m,1,-1,{p,expired:kickEndsPeriod}),resume)
   }})
 }
 function kickoff(us,reason,start=35){
  const gap=pick([0,1,2]),style=us?0:pick([0,1,0,1,2]),side=us?2:pick([0,2]);
  const base={kind:'kick',start,us,style,side,gap,lane:1,land:5,end:25};
  const options=[0,1,2].map(i=>{
   const rows=kickTable(base,i);
   const p=probability(rows,a=>us?a.end<=25:a.end>=30);
   const name=(us?kickNames:returnNames)[i];
   const detail='Average start  ·  Own '+average(rows,a=>a.end).toFixed(1)+'  •  '+(100*probability(rows,a=>a.end>=40)).toFixed(0)+'% reach the 40';
   return {name,p,detail,icon:c=>kickIcon(c,us?'kick':'return',i),
    desc:us?['Kick for distance. A touchback starts them at the 25.',`Pin #${shirt(false,1)} near the right sideline. Risk a big return.`,'Give coverage time to arrive. They catch it farther upfield.'][i]:
     (i===gap?'More space here. ':'')+['Follow the blockers along the left edge.','Take the direct route behind the wedge.','Try to turn the corner on the right.'][i],
    run(){kickPlay(sample(rows),name)}
   }
  });
  const body=(reason==='Opening kickoff'?(!wonToss?us?`The ${G.name(false)} won and chose to receive. `:`The ${G.name(false)} won and deferred. `:us?'You deferred. ':'You chose to receive. '):'')+
   (us?`The ${G.name(false)} receive. Try to pin them near their goal line.`:`The ${G.name(false)} kick. Pick a return lane for #${shirt(true,1)}. A touchback starts you at the 25.`);
  clock('From own '+start,us?'Kicking':'Returning');
  ask({grid:grid('kick',us,{start}),coach:special('kick'+q+':'+series,options,us?0:1,us?1:gap===1?2:gap,'Set up the kickoff.'),
   kicker:reason+'  /  '+team(us)+' kick',title:us?'Choose a kick':'Return the kick',body,choices:options,
   metric:us?'Hold them to the 25 or less':'Reach your 30 or better',
   note:'Starting spot includes touchbacks. A higher starting yard line means a shorter field for the receiving team. Compare the average and the risk of a long return.',
   draw(c,h){kickArt(c,base,-1,h)}})
 }
 function puntBase(s){return {kind:'punt',us:s.us,style:0,lane:1,gap:s.look,to:s.to,start:100-s.y,land:s.y-42,end:20}}
 function defendPunt(s,last,change){
  const base=puntBase(s);
  const options=returnNames.map((name,i)=>{
   const rows=kickTable(base,i);
   return {name,desc:['Break toward the left sideline.','Play it safe. Signal for a fair catch if crowded.','Use the blockers on the right.'][i],
    p:probability(rows,r=>!r.blocked&&!r.touch&&!r.fair&&r.end-r.land>=8),detail:'Average start at own '+average(rows,r=>r.end).toFixed(1)+' · '+pct(blockRisk(s,'punt'))+' block',
    icon:c=>kickIcon(c,'return',i),run(){kickPlay(sample(rows),name)}}
  });
  clock(down(s)+'  ·  '+spot(s.y),'Returning');
  ask({change,grid:grid('punt',false,s),coach:special('punt'+series,options,1,s.look===1?2:s.look,`The ${G.name(false)} are punting.`),
   title:'Field the punt',kicker:`Fourth down  /  ${G.name(false)} punt`,body:last+'They give up the ball to push you back. Pick a return lane.',
   metric:'Return it 8+ yards',note:'Includes blocks and punts without a return. A fair catch protects the receiver and ends the play where the ball is caught.',choices:options,
   draw(c,h){kickArt(c,base,-1,h)}})
 }

 const tryState=us=>({us,try:true,y:3,to:0,n:1,look:1,snaps:0});
 const yardName=y=>y===50?'midfield':y>50?'their own '+(100-y):'the opponent’s '+y;
 function placekick(c,s,p,good,h=-1){
  const t=Math.max(0,p),x=412,from=yard(s,0),forward=ease((t-.39)/.49);
  const pan=Math.max(0,146-from)*forward;
  const goal=from+pan,los=yard(s,s.y)+pan,kicker=los+83,posts=goal-90;
  const side=good?1:-1,aim=x+(good?34:-134);
  rect(c,0,0,824,640,'#10263a');
  c.save();c.translate(0,pan);field(c,s);c.restore();
  // A long kick starts with the posts off camera. The field tracks the ball.
  rect(c,98,goal-118,628,116,paintKit(!s.us));
  label(c,team(!s.us).toUpperCase(),412,goal-38,38,'#ffffff66','center',900);
  for(let j=-4;j<=4;j++){
   const X=x+j*43,Y=los+20+Math.abs(j)*3;
   marker(c,X,Y,shirt(s.us,offense[j+6]),s.us,14);
   marker(c,X+(j%2?10:-9),los-31+ease(t/.54)*28,shirt(!s.us,defenseSlots[j+6]),!s.us,14)
  }
  for(const j of [-1,1])marker(c,x+j*(250-156*ease(t/.45)),los-67+122*ease(t/.5),j<0?shirt(!s.us,18):shirt(!s.us,19),!s.us,14,h===(j<0?0:1));
  marker(c,x+28,kicker,shirt(s.us,0),s.us,14);
  marker(c,x-mix(72,15,ease(t/.39)),kicker+mix(70,7,ease(t/.39)),shirt(s.us,22),s.us,15,true);
  for(const X of [324,500]){
   line(c,X+4,posts-48,X+4,posts+6,'#030e3166',10);line(c,X,posts-54,X,posts,gold,8);
   line(c,X,posts-54,X,posts-43,'#fff',8)
  }
  line(c,324,posts,500,posts,gold,8);line(c,x,posts,x,goal-4,gold,8);
  rect(c,x-9,goal-35,18,30,'#143257',4,sky,2);
  if(p<0){arrow(c,x,kicker-25,x,Math.max(35,posts-35),'#ffed93',4,true);oval(c,x,los,1.57);
   pill(c,412,32,s.try?'EXTRA POINT':(s.y+17)+'-YARD FIELD GOAL',accent,225);return}
  const u=portion(t,.39,1),height=Math.sin(Math.PI*u);
  const Y=t<.39?mix(los,kicker,ease(t/.31)):mix(kicker,posts-37,u);
  const X=x+(aim-x)*u*u;
  if(t>.4){circle(c,X,Y+height*61,8,'#0813256b');line(c,X,Y,X-21*u*side,Y+Math.min(kicker-Y,67),'#fff29caa',4)}
  oval(c,X,Y,15*u+1.57,8+height*10)
 }
 function goalKick(s,rate,risk=blockRisk(s,'fg'),rusher=0){
  if(rand()<risk){
   const own=s.y+int(3,7);
   return blockKick(s,'fg',own,returnLength('fumble',own),rusher)
  }
  const good=rand()<rate,dist=s.y+17;
  specialSnap(s.us,'fg');
  record(s.us,22,{fgAttempts:1,fgMade:+good});
  clock(dist+'-yd attempt','Field goal');
  G.animate({eventKind:good?'field-goal':'field-goal-miss',eventSide:s.us,kicker:team(s.us)+'  /  '+dist+' yards',title:'Field goal attempt',body:'Between the uprights earns three points. A miss gives up possession.',duration:2.15,draw(c,p){placekick(c,s,p,good)},done(){
   tick(int(4,6));
   if(good)add(s.us,3);
   const own=Math.max(20,s.y),txt=good?'Field goal!':'Wide left';
   const detail=team(s.us)+(good?' make':' miss')+' a '+dist+'-yard field goal.';
   report(detail);
   resultScene(txt,detail,c=>placekick(c,s,1,good),()=>{
    if(ot)return endOT();
    period(()=>good?kickoff(s.us,'After the field goal'):drive(!s.us,own,'Missed field goal',team(!s.us)+' take over at their '+own+'.'),!s.us)
   },1.68,{headline:good?'FIELD GOAL!':'KICK WIDE LEFT',tone:rulingTone(s.us===good),tag:team(s.us)+'   /   '+dist+'-yard attempt',badge:good?'+3':'0',unit:'POINTS',next:`${G.name(true)} `+points[0]+`  ·  ${G.name(false)} `+points[1]})
  }})
 }
 function fieldDefense(s,last,change){
  const dist=s.y+17;
  const options=['Rush the edge','Pressure inside'].map((name,i)=>{
   const open=i===s.look%2,rate=rateOfKick(s)-(open?.066:.018),risk=blockRisk(s,'fg',open?.034:.004);
   return {name,playerId:slot(true,18+i).id,p:1-rate*(1-risk),desc:i?'Push through the middle to hurry the kick.':`Send #${shirt(true,18)} after the kicker from outside.`,detail:dist+'-yard field goal · '+pct(risk)+' block',
    icon:icon(i,true),run(){goalKick(s,rate,risk,i)}}
  });
  clock(down(s)+'  ·  '+spot(s.y),'Defense');
  ask({change,grid:grid('goal',false,s),coach:special('goal'+series,options,1,0,`The ${G.name(false)} line up for three.`),
   kicker:dist+' yards  /  Field goal',title:'Pressure the kick',body:last+`The ${G.name(false)} line up for three. `+(s.look%2?'There’s room in the middle.':'The left edge looks open.'),
   metric:'Force a miss',note:'The kickoff follows a make. A miss gives you possession unless the half ends.',choices:options,
   draw(c,h){placekick(c,s,-1,true,h)}})
 }
 function conversion(us,shootout=false){
  const twoOnly=shootout||ot>=2,s=tryState(us);
  const margin=lead(us);
  const expectsTwo=twoOnly||(!ot&&q===4&&[-8,-5,-2,1,5].includes(margin))||(ot&&leg===1&&margin===-2);
  const chanceTwo=twoOnly?1:expectsTwo?.94:.09;
  const rows=us?(twoOnly?['Run for two','Pass for two']:['Kick for one','Go for two']):twoOnly?['Stop the run','Cover the pass']:['Rush the kick','Guard against two'];
  const labels=us?twoOnly?[`Give #${shirt(true,1)} the ball from the three.`,`Try #${shirt(true,2)} in the end zone.`]:['A kick through the uprights adds one.',`Throw to #${shirt(true,2)} from the three for two points.`]:
    twoOnly?['Close the edge and risk a quick pass.',`Cover #${shirt(false,2)} and give up room inside.`]:['Hurry the kicker. A two-point play may get through.',`Cover #${shirt(false,2)}. Leave less pressure on the kick.`];
  const options=rows.map((name,i)=>{
   const unblocked=Math.min(.997,(us?.973:i?.985:.94)+bounded(.38*edge(us,22,'extraPoints','extraPointAttempts',.965,25),.05)+.023*form(us,22,6)),blockP=blockRisk(s,'pat',i),kickP=(1-blockP)*unblocked;
   const twoP=(us?(i?.476:.526):i?.362:.61)+bounded(
    us&&twoOnly&&!i?.06*carrierEdge(s,1):.6*passEdge(s),.07);
   const p=us?twoOnly||i?twoP:kickP:1-((1-chanceTwo)*kickP+chanceTwo*twoP);
   const exp=us?p*(twoOnly||i?2:1):((1-chanceTwo)*kickP+2*chanceTwo*twoP);
   const block=blockP*(us?(twoOnly||i?0:1):1-chanceTwo);
   const actor=us?(i?2:twoOnly?1:22):i?18:twoOnly?17:18;
   return {name,playerId:slot(true,actor).id,p,desc:labels[i],detail:(us?'Expected points  ':'Expected points allowed  ')+exp.toFixed(2)+(block?' · '+pct(block)+' blocked kick':''),
    icon:us?icon(twoOnly?i:i?1:3):icon(i,true),run(){
     const two=us?(twoOnly||!!i):rand()<chanceTwo;
     if(!two&&rand()<blockP)return blockKick(s,'pat',9,rand()<.033?91:0,us?pick([0,1]):i);
     const success=rand()<(two?twoP:unblocked);
     const value=success?(two?2:1):0;
     const run=two&&(us?i===0:twoOnly&&rand()<.48);
     const plan=two?hands(s,run?0:1,run?0:1):null;
     const m=two?{...plan,k:0,run,kick:false,pass:!run,sack:false,miss:!success&&!run,who:run?1:2,stop:run?4:0,target:plan.targets[0],
      finish:run?[630,yard(s,success?-1:1)]:[success?356:311,yard(s,success?-1:-2)]}:null;
     const paint=(c,p)=>two?progress(c,m,p):placekick(c,s,p,success);
     const txt=two?'Two-point try':'Extra point';
     G.animate({eventKind:(two?'conversion':'extra-point')+(success?'-made':'-missed'),eventSide:us,kicker:team(us)+'  /  '+txt,title:two?run?'Around the edge':'To the end zone':'Kick for one',body:two?'Get the ball across the goal line from the three.':'The kick has to clear the crossbar.',duration:1.87,draw:paint,done(){
      specialSnap(us,two?'two':'pat');
      if(!two)record(us,22,{extraPointAttempts:1,extraPoints:+success});
      if(success&&two)twoPoints[side(us)]++;
      if(value)add(us,value);
      const info=success?two?'Two points!':'Extra point good':two?'Try stopped':'Kick missed';
      const copy=team(us)+(success?' add '+(two?'two points.':'one point.'):' come up empty.');
      report(txt+'. '+copy);
      resultScene(info,copy,c=>paint(c,1),()=>{
       if(ot)return endOT();
       period(()=>kickoff(us,'After the touchdown'),!us)
      },1.43,{headline:success?(two?'TWO POINTS!':'KICK IS GOOD!'):(two?'TRY STOPPED':'KICK MISSED'),tag:team(us)+'   /   '+txt,tone:rulingTone(success===us),badge:success?'+'+value:'0',unit:value===1?'POINT':'POINTS',next:`${G.name(true)} `+points[0]+`  ·  ${G.name(false)} `+points[1]})
     }})
    }}
  });
  clock(twoOnly?'Two-point try':'After touchdown',us?'Conversion':'Defense');
  const urgent=twoOnly?'Two points from the three.':'One point or two?';
  ask({grid:grid('try',us),coach:special('try'+series+':'+ot+':'+leg,options,twoOnly?0:expectsTwo?1:0,!twoOnly&&expectsTwo?0:1,urgent),
   kicker:team(us)+'  /  '+(shootout?'Overtime '+ot:'Touchdown +6'),
   title:twoOnly?us?'Go for two':'Stop the try':us?'One or two?':'Defend the try',
   body:twoOnly?'One play from the three for two points.':us?'You scored six. Take the extra point or try for two.':expectsTwo?`The ${G.name(false)} are likely to go for two.`:`The ${G.name(false)} usually kick. A two-point try is possible.`,
   metric:us?'Convert the try':'Keep them from scoring',note:us?'Compare success rates and expected points. Two points are worth twice as much, but harder to earn.':'The projection accounts for their likely choice and how you defend it.',
   choices:options,draw(c,h,t){if(!twoOnly&&(h===0||h<0&&!expectsTwo))placekick(c,s,-1,true,h);else presnap(c,s,h,t)}})
 }

 function finish(m,split){
  const {s,i,d,k,run,miss,sack,gain,pickoff,fumble}=m;
  if(s.tactical)G.tactics.record(+(i!==0),gain);
  const title=s.us?run?'Around the edge':k===2?'Quarterback run':'Pass to #'+shirt(s.us,k===0?2:3):calls[i];
  const [hold,def,inter]=liveRates(i,d,k,m.open[k],sack),f=rand();
  const flagType=f<hold?'holding':f<hold+def?'defHold':f<hold+def+inter?'interference':null;
  m={...m,liveFlag:flagType};
  const draw=(c,p)=>progress(c,m,p);
  const eventKind=pickoff?'pick':fumble?'fumble':sack?'sack':miss?'incomplete':run?'rush':k===2?'scramble':'completion';
  G.animate({eventKind,eventSide:pickoff||sack||fumble?!s.us:s.us,kicker:s.us?calls[i]:defense[d],title,body:run?`Follow #${shirt(s.us,1)} around the right edge.`:'Watch the ball and the nearest defender.',duration:split?1.68:2.35,draw(c,p){draw(c,mix(split?.35:0,1,p))},done(){
   if(flagType){
    tick(int(4,8));return flag(s,flagType,m)
   }
   resolvePlay(m,false)
  }})
 }
 function resolvePlay(m,declined){
   const {s,i,d,k,run,miss,sack,gain,pickoff,fumble}=m;
   const us=s.us,off=team(us),back=team(!us);
   const y=pickoff?Math.max(0,s.y-m.target[2]):s.y-gain;
   const lost=pickoff||fumble,first=!lost&&y<=s.to,td=!lost&&y===0,safety=y>=100;
   const turnover=s.n===4&&!first&&!lost&&!safety;
   scrimmage(m,td,safety);
   const loss=gain<0,amount=Math.abs(gain)+' yard'+(Math.abs(gain)===1?'':'s');
   const info=pickoff?'Intercepted!':fumble?'Fumble recovered':safety?'Safety!':td?'Touchdown!':sack?'Sack':miss?'Incomplete':loss?'Loss of '+amount:gain===0?'No gain':amount+' gained';
   const text=pickoff?back+' intercept the pass.':fumble?back+' recover a fumble.':safety?off+' are stopped in their own end zone. '+back+' get two.':td?off+' score six on a '+gain+'-yard '+(run||k===2?'run.':'pass.'):off+(sack?' are sacked for a loss of '+amount+'.':miss?' throw incomplete.':gain===0?' gain nothing.':(loss?' lose ':' gain ')+amount+'.');
   // A down consumes only game time. The play clock never runs while choosing.
   const stop=miss||turnover||lost||td||safety;
   const hurry=q%2===0&&time<=65&&lead(us)<=0;
   const burn=stop?int(4,9):hurry?int(8,15):first?int(15,25):int(21,33);
   if(!declined)tick(burn);
   const facts={td,safety,turnover,first,off,back,y};
   if(td||safety){
    add(td?us:!us,td?6:2);report(text);
    const cue=snapCard(m,facts);
    return resultScene(info,text,(c,p)=>finishSpot(c,m,cue,p),()=>{
     if(safety){
      if(ot)return endOT();
      return period(()=>kickoff(us,'Free kick after safety',20),!us)
     }
     if(ot&&leg&&((lead(us)>0)||(lead(us)<-2)))return final();
     if(!ot&&q===4&&!time&&(lead(us)>0||lead(us)<-2))return final();
     conversion(us)
    },1.6,cue)
   }
   if(lost){
    const kind=pickoff?'pick':'fumble',snap=progress(null,m,1);
    return takeaway(s,{...snap,idx:pickoff?k:4},kind,y,returnLength(kind,y),text)
   }
   if(turnover){
    const own=y;
    const reason=turnover?'Turnover on downs':info;
    const sub=turnover?'Stopped on fourth down. '+back+' get the ball.':text;
    report(text+(turnover?' Turnover on downs.':'')+(ot?'':' '+back+' take over at '+yardName(100-own)+'.'));
    const cue=snapCard(m,facts);
    return resultScene(reason,sub,(c,p)=>finishSpot(c,m,cue,p),()=>{
     if(ot)return endOT();
     period(()=>drive(!us,own,reason,back+' start at '+yardName(100-own)+'.'),!us)
    },1.8,cue)
   }
   const next={...s,snaps:s.snaps+1,y,n:first?1:s.n+1,to:first?Math.max(0,y-10):s.to,look:pick([0,1,2])};
   const nextDown=down(next)+' at '+yardName(y)+'.';
   report(text+(time===0&&!ot&&q%2===0?'':' '+nextDown));
   const cue=snapCard(m,facts,next);
   clock(cue.next,'Play result');
   G.result(cue,(c,p)=>finishSpot(c,m,cue,p),()=>period(()=>turn(next,info+'. '),us))
 }
 function drive(us,own,reason,body){
  series++;
  const s={us,y:100-own,to:Math.max(0,90-own),n:1,snaps:0,look:pick([0,1,2])};
  turn(s,'',driveSwitch(s,reason,body))
 }
 function turn(s,last='',change=null){
  const fourth=s.n===4,canKick=s.y<=40,dist=s.y+17,late=!ot&&q%2===0&&time<=10;
  const margin=lead(s.us),needTD=(q===4&&time<=75||ot&&leg)&&margin<-3;
  const tryFG=canKick&&(fourth||late);
  const goForIt=!s.us&&fourth&&(s.y-s.to<=2&&s.y<=57&&rand()<.61||needTD||q===4&&time<48&&margin<0&&!canKick);
  if(!s.us){
   if(tryFG&&!needTD&&(late||!goForIt||ot&&leg&&margin>=-3))return fieldDefense(s,last,change);
   if(fourth&&!canKick&&!goForIt)return defendPunt(s,last,change)
  }
  clock(down(s)+'  ·  '+spot(s.y),s.us?'Offense':'Defense');
  const ids=s.us&&(fourth||tryFG)?[s.y-s.to>6||late?2:0,1,canKick?3:4]:[0,1,2];
  if(G.tactics)s.tactical=!!(s.us&&!fourth&&!tryFG&&!(late&&margin<0)&&!(s.n===3&&s.y-s.to>12));
  const tactics=s.tactical?[[0],passingRoutes(s)]:null;
  const metric=yardMetric(s,false,ids);
  const options=ids.map(j=>{
   if(j===4){
    const rows=kickTable(puntBase(s),0),net=m=>s.y-m.end;
    return {name:'Punt',playerId:slot(true,23).id,desc:'Net 30+ yards. Give up the ball and pin them back.',icon:c=>kickIcon(c,'punt',0),
     p:probability(rows,m=>net(m)>=30),detail:'Net 30+ yards  •  Average '+average(rows,net).toFixed(1)+' yards · '+pct(blockRisk(s,'punt'))+' blocked',
     run(){kickPlay(sample(rows),'Punt')}}
   }
   const stats=snapOdds(s,j);
   let desc=(s.us?descriptions():dtext)[j];
   if(j===3)desc=dist+' yards for three points. A miss ends the drive.';
   if(ids.includes(4)||ids.includes(3)&&!fourth){
    if(j<3){const goal=fourth?'First down':'Gain '+yardGoal(s)+'+ yd';desc=goal+'. '+desc;stats.detail=goal+'  •  '+stats.detail}
    else stats.detail='Make the kick  •  '+stats.detail
   }
   const actor=s.us?[1,0,0,22][j]:[17,18,20][j];
   return {...stats,playerId:slot(true,actor).id,name:(s.us?calls:defense)[j],desc,icon:icon(j,!s.us),run(){j===3?goalKick(s,rateOfKick(s)):play(s,j)}}
  });
  const hint=(s.us?reads:threats)[s.look]+(s.tactical?' They can disguise their coverage until the snap.':'');
  const objective=(s.us?'Gain ':'Stop them from gaining ')+yd(s.y-s.to)+(s.to?' for a first down. ':' to score. ');
  const why=fourth?(s.us?(s.to?'You need '+(s.y-s.to)+' yard'+(s.y-s.to===1?'':'s')+' to keep the ball. ':'Last chance to score. '):'Stop them here to take over. '):'';
  ask({change,tactics,grid:grid('snap',s.us,s),coach:coach(s,ids),...metric,
   kicker:(s.us?'Your ball':`${G.name(false)} ball`)+'  /  '+down(s),title:fourth?'Fourth down':s.us?'Call a play':'Make a stop',
   body:(fourth?why:objective)+hint,choices:options,
   draw(c,h,t){const j=h<0?-1:ids[h];if(j===4)kickArt(c,puntBase(s),-1);else if(j===3)placekick(c,s,-1,true);else presnap(c,s,j,t)}})
 }
 if(G.tactics?.preview)return G.tactics.grid((pass,alignment)=>{
  const s={us:true,y:75,to:65,n:1,snaps:0,tactical:true};
  const routes=pass?passingRoutes(s):[0];
  return routes.reduce((v,i)=>v+snapOdds(s,i,null,1-alignment).expected,0)/routes.length;
 });
 toss();
});
})();


;
// soccer
(function(){
'use strict';
register('soccer',function(G,variant){
 const {marker,ball,arrow,line,circle,rect,label,mix,clamp,lerp,ease,rand,pick,blue,sky,gold,mint}=G;
 const numbers=us=>G.lineup(us).map(p=>p.number);
 const our=numbers(true),their=numbers(false),startingKeeper=G.lineup(true)[0].id;
 const ink='#081e36',w='#ffffff',chalk='#f4fcf1eb',dim='#91d9f8';
 const three=[0,1,2],lanes=['left','middle','right'];
 const move=(pts,edits)=>pts.map((p,i)=>edits[i]||p);
 const plus=([x,y],dx,dy)=>[x+dx,y+dy];
 const calm=typeof window!=='undefined'&&window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
 const perHalf=23,halfSeconds=45*60,first=rand()<.5;
 // Allocate the match clock to consecutive possessions, never to unseen goals.
 // Each build-up is time-lapsed. The final touches are played at normal speed.
 // Draw just the current build-up's length. Its interval leaves at
 // least 32 seconds for set pieces and rebounds before the next build-up.
 const span=(halfSeconds-28)/perHalf;
 function arrival(){
  const h=idx>=perHalf?halfSeconds:0,slot=idx%perHalf;
  return h+Math.round((slot+1)*span+(slot===perHalf-1?0:(rand()-.5)*61));
 }
 let idx=0,us=0,them=0,clock=0,a=first,ids=first?our.concat(their):their.concat(our);
 const shots=[0,0],saves=[0,0],interceptions=[0,0];
 const half=()=>idx<perHalf?'1st half':'2nd half';
 const lastAttack=()=>idx===perHalf*2-1;
 const halftime=()=>idx===perHalf-1;
 const club=G.name;
 const intro='Two 45-minute halves. '+club(G.home)+' are home. The '+club(first)+' kick off. Watch the clock speed up during build-ups and slow down when you take control.';
 function stamp(t){const z=n=>('0'+n).slice(-2);return Math.floor(t/60)+':'+z(t%60)}
 // Player slots are stable across changes of ends. A sent-off player is
 // excluded from movement, defensive assignments and restarts for good.
 const ejected=[new Set(),new Set()],cautions=[new Set(),new Set()];
 const yellows=[0,0],fouls=[0,0],corners=[0,0];
 const side=i=>i<11?+!a:+a, active=i=>!ejected[side(i)].has(i%11);
 // Keep receivers readable in a crowded box. Only off-ball players
 // move aside. The first two named players hold their exact positions.
 function clearSpace(pts,priority){
  const placed=[];
  for(const k of new Set(priority.concat(pts.map((_,i)=>i)))){
   if(!active(k)||pts[k][1]>585)continue;
   const free=([x,y])=>placed.every(([u,v])=>Math.hypot(x-u,y-v)>38);
   if(placed.length>=2&&!free(pts[k])){
    const options=[];
    for(const r of [43,65,91])for(let i=0;i<12;i++)options.push(plus(pts[k],r*Math.sin(i*Math.PI/6),r*Math.cos(i*Math.PI/6)));
    pts[k]=options.find(q=>q[0]>=55&&q[0]<=769&&q[1]>=127&&q[1]<=568&&free(q))||pts[k]
   }
   placed.push(pts[k])
  }
  return pts
 }
 const back=slot=>[slot,13,14,12,15].find(i=>active(i));
 const balance=()=>ejected[+a].size-ejected[+!a].size;
 const strength=()=>half()+(ejected[0].size+ejected[1].size?' · '+(11-ejected[0].size)+' v '+(11-ejected[1].size):'');
 const tick=n=>{clock=Math.min(clock+n,idx<perHalf?2699:5399)};
 const eventData=(name,ours)=>name?{eventKind:'soccer-'+name,eventSide:!!ours}:{};
 // Attribute by role in the current attack. The same ID is used for the
 // forecast, numbered marker and subsequent stat change, even after a swap.
 const player=i=>G.lineup(side(i)===0)[i%11];
 const record=(id,changes)=>G.stat(player(id),changes);
 const shortMinutes=[0,0],substitutions=[0,0];
 Object.assign(G.details,{regulationMinutes:90,shortMinutes,substitutions});
 let previousMinute=0,provider=null;
 function accrue(){
  const minute=Math.min(90,Math.floor(clock/60)),delta=minute-previousMinute;
  if(delta>0){
   for(let i=0;i<22;i++){
    if(active(i))record(i,{minutes:delta});
    else shortMinutes[side(i)]+=delta
   }
   previousMinute=minute
  }
 }
 function adjust(){
  // The student can change one reserve's usage. Apply it at a break,
  // and never replace a dismissed player or transfer a caution.
  const plan=G.plan,unit=G.lineup(true);
  let message='';
  function replace(n,sub){
   const old=unit[n];
   if(!old||old.workload===3||ejected[0].has(n)||!sub||sub.position!==old.position||
      unit.includes(sub)||substitutions[0]>=5)return;
   accrue();
   unit[n]=sub;our[n]=sub.number;cautions[0].delete(n);substitutions[0]++;
   message+='Your #'+sub.number+' replaces #'+old.number+'. '
  }
  for(const {index,p,sub} of G.rotation||[]){
   const short=plan?.starterId===p.id&&plan.direction==='more';
   if(unit[index]===p&&(clock===2700||short&&clock>=1800))replace(index,sub);
  }
  if(plan&&clock>=60*({more:45,same:65,less:80}[plan.direction])){
   // A goalkeeper change takes place only at halftime.
   const n=unit.findIndex(p=>p.id===plan.starterId);
   if(n>0||n===0&&clock===2700&&plan.direction==='more'){
    replace(n,G.bench(true).find(p=>p.id===plan.reserveId));
   }
  }
  return message
 }
 function pass(id,ok){
  // Goalkeeper distribution is shown but has no pass column in this league.
  if(id===0)return;
  record(id,{passAttempts:1,passCompletions:+ok});
  provider=ok?id:null
 }
 const wideView=[412,320,1];
 let camera=wideView,phase='',notes=[],followups=0;
 function focus(c,[x,y,z]){
  c.save();c.translate(412,320);c.scale(z,z);c.translate(-x,-view([x,y])[1])
 }
 function score(role){accrue();G.score(us,them,stamp(clock),strength(),role)}
 function report(text){notes.push(text);G.report(notes.join(' '))}
 function signal(title,detail,ours,player='',duration=1.53){
  return {headline:title,detail,tag:stamp(clock)+'   /   '+club(ours)+(player===''?'':' #'+ids[player]),
   tone:ours?'good':'bad',top:!a,duration}
 }

 function pitch(c,cam,zoom=1){
  const offset=cam*680;
  let grass=c.createLinearGradient(0,0,824,0);
  ['#1e6d4f','#318757','#368c55','#268256','#166951'].forEach((v,i)=>grass.addColorStop(i/4,v));
  rect(c,0,0,824,640,grass);
  c.save();c.translate(0,-offset);
  for(let i=-1;i<21;i++){
   const y=71+i*58.9;
   rect(c,0,y,824,58.9,i%2?'#c3ec7e19':'#052b271a');
   for(let j=0;j<6;j++)line(c,0,y+j*10,824,y+j*10,'#cef1cd06',.9)
  }
  for(let i=-1;i<12;i++)rect(c,i*78,0,39,1320,'#c8e77e06');
  rect(c,32,71,760,1178,null,0,chalk,3);
  circle(c,412,660,102,null,chalk,3);line(c,32,660,792,660,chalk,3);circle(c,412,660,4,chalk);
  for(let at of [0,1]){
   c.save();if(at){c.translate(0,1320);c.scale(1,-1)}
   rect(c,186,71,452,185,null,0,chalk,3);rect(c,310,71,204,62,null,0,chalk,3);
   circle(c,412,194,3.7,chalk);
   c.beginPath();c.arc(412,194,102,.662,Math.PI-.662);c.strokeStyle=chalk;c.lineWidth=3;c.stroke();
   for(let x of [32,792]){
    const side=x===32?0:1;
    c.beginPath();c.arc(x,71,11,side?Math.PI*.5:0,side?Math.PI:Math.PI*.5);
    c.strokeStyle=chalk;c.lineWidth=2;c.stroke();
    line(c,x,71,x,46,'#163946',2.5);circle(c,x,71,3,w);
    c.beginPath();c.moveTo(x,45);c.lineTo(x+14,49);c.lineTo(x,55);c.fillStyle=gold;c.fill()
   }
   // Shadow, net, goal posts and two sideline boards.
   rect(c,375,46,84,31,'#07182954',1);
   rect(c,370,40,84,31,'#1e4b42c5',1,'#ddede7',2);
   for(let j=0;j<15;j++)line(c,370+j*6,40,370+j*6,70,'#f1fff7bc',.85);
   for(let j=0;j<6;j++)line(c,370,40+j*6,454,40+j*6,'#fcfffbc0',.85);
   line(c,370,72,454,72,'#183d4288',7);line(c,370,70,454,70,w,4);
   for(let x of [370,454])circle(c,x,70,4.3,w,'#132d46',1.25);
   if(zoom<1.27)for(let x of [64,483]){
    rect(c,x,16,277,29,'#092237',3);rect(c,x,42,277,3,at?sky:gold);
    c.save();c.translate(x+138,31);if(at)c.scale(1,-1);
    const venue=club(G.home).toUpperCase();
    label(c,x===64?(venue.length<=12?venue.split('').join(' '):venue):'S M   4 0 0',0,0,Math.min(14,260/venue.length),'#cbf2ff');c.restore()
   }
   c.restore()
  }
  c.restore();
 }
 const view=p=>a?p:[p[0],640-p[1]];
 function crew(c,pts,id,alpha=1){
  c.save();c.globalAlpha=alpha;
  pts.forEach((p,i)=>{
   if(!active(i))return;
   let [x,y]=view(p);
   if(y< -22||y>662)return;
   if(i===0||i===11)circle(c,x,y,20.3,'#103c29',mint,2.8);
   marker(c,x,y,ids[i],a?i<11:i>=11,16,i===id);
   if(cautions[side(i)].has(i%11))rect(c,x+9,y-21,9,13,'#ffd840',1,ink,1.6)
  });
  c.restore()
 }
 function sphere(c,b,h=0,spin=0){
  const [x,y]=view(b);
  c.save();c.translate(x+1+h*.38,y+4);c.scale(1,.56);circle(c,0,0,10,'#07152866');c.restore();
  ball(c,x,y-h,'soccer',9.4+h*.099,spin)
 }
 function banner(c,left,right,col=gold){
  const y=a?603:37;
  rect(c,21,y-24,782,48,'#06192eea',8);
  rect(c,23,y-19,4,38,a?sky:gold,4);
  label(c,left,45,y+1,18,'#f4fdff','left',800);
  label(c,right,779,y+1,17,col,'right',800)
 }
 function pointer(c,from,to,col=gold){
  const f=view(from),t=view(to),d=Math.hypot(f[0]-t[0],f[1]-t[1]),x=lerp(f,t,Math.min(.18,12/d)),y=lerp(f,t,Math.max(.72,1-11/d));
  line(c,...x,...y,'#07243dab',7);arrow(c,...x,...y,col,4,false);
  circle(c,...t,11,'#10284352',ink,5);circle(c,...t,11,null,col,2.6);circle(c,...t,3,col)
 }
 // Forecast from the visible positions. Never peek at a sampled pass or shot.
 const percent=p=>(100*p).toFixed(1)+'%';
 // Later opponents disguise their outlet and shot more often. Compare
 // and play both condition on the same visible cues.
 const passRead=G.tactics ? .45 : .64,shotRead=G.tactics ? .46 : .59;
 const bounded=(x,limit)=>Math.max(-limit,Math.min(limit,x));
 const edge=(i,key,den,prior,n)=>G.rate(player(i),key,den,prior,n)-prior;
 const form=(i,k)=>player(i).form?.[k]||0;
 const distribution=i=>bounded(.46*edge(i,'passCompletions','passAttempts',.77,160),.068)+.057*form(i,1);
 const pressure=i=>bounded(.36*edge(i,'tacklesWon','tackles',.64,26),.054)+.061*form(i,4);
 // Goalkeepers in early leagues only recorded saves and goals allowed.
 function keeper(){
  const x=player(11).stats||{};
  const n=Number.isFinite(x.shotsFaced)?x.shotsFaced:x.saves+x.goalsAllowed;
  return (n>0&&Number.isFinite(x.saves)?bounded((x.saves-.71*n)/(n+42),.16):0)+.10*form(11,3)
 }
 const readRate=(i,cue,rate)=>i===cue?rate:(1-rate)/2;
 const combine=(cue,rate,f)=>three.reduce((v,j)=>v+readRate(j,cue,rate)*f(j),0);
 const choose=(cue,rate)=>rand()<rate?cue:pick(three.filter(i=>i!==cue));
 const resolved=weights=>{
  let u=rand();for(const [name,p] of Object.entries(weights)){u-=p;if(u<0)return name}
  return 'play'
 };
 // The same mutually exclusive probabilities feed Compare and live play.
 function challenge(i,room){
  const through=i===1;
  const foul=(room?.071:.126)+(through?.024:0);
  const offside=(through?.095:.044)+(room?0:.015);
  const touch=through?.022:.106;
  const cover=back([12,13,15][i]);
  const cut=clamp((room?(through?.22:.145):through?.54:.405)-balance()*.043+
   pressure(cover)-distribution(6));
  const left=1-foul-offside-touch;
  return {foul,offside,touch,intercept:cut*left,play:(1-cut)*left}
 }
 // The visible run helps the passer, but the back line can still shift.
 // Condition on the same open-space distribution used for the live pass.
 const space=(i,lane,coverage)=>(coverage===+(i!==1)?.05:.81)+(i===lane?.13:0);
 function attackRates(i,lane,first){
  const p=first*space(i,lane,0)+(1-first)*space(i,lane,1);
  const open=challenge(i,true),tight=challenge(i,false);
  const rates={};
  for(const k of Object.keys(open))rates[k]=p*open[k]+(1-p)*tight[k];
  return rates
 }
 function passForecast(i,lane){
  const r=G.tactics?attackRates(i,lane,G.tactics.rate()):challenge(i,i===lane);
  return {p:r.play,detail:percent(r.offside)+' offside · '+percent(r.foul)+' draw a foul · '+percent(r.touch)+' throw-in'}
 }
 function defendForecast(i,weak){
  const chance=key=>combine(weak,passRead,j=>challenge(j,j!==i)[key]);
  return {p:chance('intercept'),detail:percent(chance('foul'))+' foul · '+percent(chance('offside'))+' offside'}
 }
 const keeperSide=x=>x<401?0:x>423?2:1;
 const directQuality=room=>room?-.14:-.22;
 const middleQuality=free=>free?.055:-.055;
 const crossLoss=(screen,room,i)=>clamp((screen?.101:.37)+(room?0:.067)-balance()*.027+
  .22*keeper()-distribution(8+i));
 const pullLoss=(screen,room,i)=>clamp((screen?.37:.101)+(room?0:.067)-balance()*.027+
  pressure(back(i===0?13:14))-distribution(8+i));
 const passQuality=(j,room)=>(room?.04:0)+(j?-.022:.091)+.12*form(6,2);
 function shotRates(lane,quality,guard,mode,shooter){
  const pk=mode==='penalty',fk=mode==='free',second=mode==='rebound',tight=mode==='direct';
  const gap=Math.abs(lane-guard),middle=lane===1;
  const block=pk?0:fk?.245:second?.165:tight?.083:clamp(.113-quality*.17-balance()*.012);
  const wood=pk?.04:fk?.064:middle?.048:.061;
  const wide=(pk?.062:fk?.326:tight?.39:(middle?.289:.253)-quality*.21)-.038*form(shooter,0);
  const empty=1-block-wood-wide;
  // The three-way dive matters most from the spot. A short-handed
  // back line covers less ground on open-play shots.
  // Finishing is estimated per shot. The keeper term only acts after a shot
  // clears the block and frame. The two probabilities remain complementary.
  const adjustment=bounded(.42*edge(shooter,'goals','shots',.128,32)-.47*keeper(),.097)+.039*form(shooter,0);
  const chance=pk?clamp((gap?.97:.46)+adjustment*.48):Math.max(.047,Math.min(.68,adjustment+
   (fk?.146:second?.382:tight?.175:.213)+quality*.47+balance()*.024+
   (gap===0?-.108:gap===2?.098:.005)));
  const goal=empty*chance,save=empty-goal;
  return {block,wood,wide,goal,save}
 }
 // A defensive deflection into the defender's own net still counts
 // toward the attacking side's chance to score on this kick.
 const ownRisk=mode=>mode==='free'?0:.032;
 const onKick=(s,m)=>s.goal+s.block*ownRisk(m);
 function shotForecast(i,quality,cue,mode,id){
  const p=key=>a?(G.tactics?combine(cue,shotRead,j=>shotRates(i,quality,j,mode,id)[key]):
    shotRates(i,quality,cue,mode,id)[key]):combine(cue,shotRead,j=>shotRates(j,quality,i,mode,id)[key]);
  const goal=p('goal')+p('block')*ownRisk(mode);
  return {p:a?goal:1-goal,detail:percent(p('save'))+' save · '+percent(p('wood'))+' post or bar'+(mode==='penalty'?'':' · '+percent(p('block'))+' block')}
 }
 function wingForecast(i,j,screen,room){
  if(j===2){
   const shot=shotRates(i,directQuality(room),1,'direct',8+i);
   return {p:onKick(shot,'direct'),detail:'Shoot now · '+percent(shot.block)+' blocked · '+percent(shot.wide)+' wide'}
  }
  const p=1-(j?pullLoss:crossLoss)(screen,room,i),quality=passQuality(j,room);
  const after=three.reduce((v,guard)=>v+three.reduce((w,aim)=>w+onKick(shotRates(aim,quality,guard,'open',j?(i===0?5:7):9),'open')/3,0)/3,0);
  return {p:p*after,detail:percent(p)+' completed · '+percent(after)+' score if completed'}
 }
 // Plans use the same visible alignments as the choice cards.
 function gamePlan(role,active,forecast,choices){
  const best=choices=>choices.reduce((left,right)=>forecast(right).p>forecast(left).p?right:left);
  let plans,urgent='';
  if(a){
   const wide=role==='Shooting'?best([0,2]):active===6?best([0,2]):best([0,1]);
   const direct=role==='Shooting'?1:active===6?1:2;
   plans=[
    {name:'Play wide',desc:'Use the clearer wing, find a runner inside and aim for a corner.',index:wide},
    {name:'Go direct',desc:'Pass through the middle and lift the shot. Shoot early from a wing.',index:direct}
   ];
   if(role==='Attack'&&active===6&&idx%3!==0){
    const forward=three.find(i=>player(i+8).workload===3)
    if(forward!==undefined&&!plans.some(p=>p.index===forward)){
     plans[0]={name:'Find #'+ids[forward+8],desc:'Look for the featured runner.',index:forward}
    }
   }
   if(role==='Shooting'&&clock>=80*60&&Math.abs(us-them)<=1)urgent='One goal could decide this. Pick the finish.'
  }else{
   plans=[
    {name:'Read the play',desc:'Cover the open runner. Move the keeper toward the likely shot.',index:best(three)},
    {name:'Protect the middle',desc:'Cut off the central pass and keep the keeper in the middle.',index:1}
   ];
   if(role==='Goalkeeper'&&clock>=80*60&&Math.abs(us-them)<=1)urgent=`The ${G.name(false)} are shooting. Choose where your keeper moves.`
  }
  if(phase){
   const pickIdx=a?[phase==='corner'?2:0,1]:[best(three),1];
   plans=pickIdx.map(i=>({name:choices[i][0],desc:choices[i][1],index:i}));
   if(phase==='penalty')urgent=a?'A penalty. Choose the shot.':'Penalty against you. Choose a dive.'
  }
  const closeLate=clock>=75*60&&Math.abs(us-them)<=1;
  return {plans,unit:'attack',key:'soccer-'+idx,half:half(),urgent,intro,closeLate,remaining:perHalf*2-idx}
 }
 // Mark only the space described by the scouting cue, never the sampled route.
 function readMark(c,pts,b,id,text,col){
  const [x,y]=view(pts[id]),width=108;
  const busy=pts.map(view).concat([view(b)]);
  for(const [dx,dy] of [[0,50],[0,-50],[88,0],[-88,0],[60,54],[-60,54],[60,-54],[-60,-54],[124,0],[-124,0],[122,62],[-122,62],[130,-57],[-130,-57],[0,89],[0,-89]]){
   const X=x+dx,Y=y+dy;
   if(X<60||X>764||Y<88||Y>554||busy.some(([u,v])=>Math.abs(u-X)<width/2+21&&Math.abs(v-Y)<36))continue;
   if(busy.some(([u,v])=>{
    const t=clamp(((u-x)*dx+(v-y)*dy)/(dx*dx+dy*dy));
    return t>.08&&Math.hypot(x+dx*t-u,y+dy*t-v)<19
   }))continue;
   const nose=lerp([x,y],[X,Y],22/Math.hypot(dx,dy));
   line(c,...nose,X,Y,ink,5);line(c,...nose,X,Y,col,2);
   rect(c,X-width/2,Y-15,width,30,ink,6,col,1.6);
   label(c,text,X,Y+1,15,col,'center',900);break
  }
  circle(c,x,y,24,null,ink,4);circle(c,x,y,24,null,col,2.5)
 }
 let kickoffRun=null;
 function call(role,kicker,title,body,pts,b,active,opts,text,metric,note,forecast,mark){
  score(role);
  const actorId=role==='Defending'?null:player(active).id;
  const grid={us:a,actorId,off: ejected.map(slots=>Array.from(slots))};
  const tactics=G.tactics&&role==='Attack'&&a&&!phase&&active===6?
    [[1],mark[0]===9?[0,2]:[mark[0]-8]]:null;
  const restart=kickoffRun;
  kickoffRun=null;
  G.turn({grid,tactics,coach:gamePlan(role,active,forecast,opts),kicker,title,body,metric,note,choices:opts.map(([name,desc,paths,run],i)=>({
   playerId:actorId||player(pts.indexOf(paths[0][0])).id,
   name,desc,run:()=>{notes=[];if(restart)restart(run);else run()},...forecast(i),icon(c){
    rect(c,3,4,70,54,'#1d527366',1,'#779fbb',1.25);
    rect(c,18,a?4:42,40,16,null,0,'#779fbb',1);
    const mini=([x,y])=>[5+x*.08,a?5+y*.095:57-y*.095];
    for(let [f,t,k] of paths){
     const F=mini(f),T=mini(t);
     line(c,...F,...T,k||gold,2.3);circle(c,...F,3,sky,ink,1);circle(c,...T,3,k||gold,ink,1);
    }
   }})),draw(c,h,t){
    focus(c,camera); pitch(c,a?0:1,camera[2]);
    if(opts[h])for(let pair of opts[h][2])pointer(c,...pair);
    crew(c,pts,active);
    if(mark&&!opts[h])readMark(c,pts,b,...mark);
    sphere(c,b,1,0);c.restore();
    banner(c,opts[h]?opts[h][0]:text,a?`${G.name(true)} attack  ↑`:`${G.name(false)} attack  ↓`,a?sky:gold);
   }})
 }
 function play(kicker,title,body,pts,b,beats,done,kind='',ours=a,fx=null){
  const lens=camera;
  const dt=beats.reduce((v,q)=>v+q[0],0),last=beats[beats.length-1];
  G.animate({...eventData(kind,ours),kicker,title,body,duration:dt,draw(c,p){
   let t=p*dt,i=0;
   while(i+1<beats.length&&t>beats[i][0]){t-=beats[i][0];i++}
   const [d,end,to,H,caption,id]=beats[i],f=clamp(t/d),start=i?beats[i-1][1]:pts,from=i?beats[i-1][2]:b;
   const runner=end.map((q,k)=>lerp(start[k],q,ease(f)));
   focus(c,lens);pitch(c,a?0:1,lens[2]);
   for(let j=0;j<22;j++){
    if(!active(j))continue;
    if(Math.hypot(start[j][0]-end[j][0],start[j][1]-end[j][1])>52)line(c,...view(start[j]),...view(runner[j]),'#1234332b',8)
   }
   crew(c,runner,id);
   const pos=x=>lerp(from,to,H<0?ease(x):x);
   if(H>=0)for(let k=5;k>0;k--){
    let q=clamp(f-k*.025/d),u=view(pos(q));
    circle(c,u[0],u[1]-H*Math.sin(q*Math.PI),8-k,'rgba(255,252,205,'+(.63-k*.11)+')');
   }
   sphere(c,pos(f),H<0?Math.abs(Math.sin(3*f*Math.PI))*3:H*Math.sin(f*Math.PI),p*dt*10);
   if(fx)fx(c,p,runner,pos(f),i,f);
   c.restore();banner(c,caption,a?`${G.name(true)} attack  ↑`:`${G.name(false)} attack  ↓`,a?sky:gold)
  },done(){tick(Math.round(dt*1.65));done(last[1],last[2])}})
 }
 // Results and restarts share the last frame. Keep the attack alive on
 // a spill or deflection instead of silently advancing to midfield.
 function photo(pts,b,player,col,mark=''){
  const lens=camera;
  return (c,p=1)=>{
   focus(c,lens);pitch(c,a?0:1,lens[2]);
   const [x,y]=view(b),v=ease(p/.45);
   if(mark==='goal'||mark==='own'){
    const gy=view([412,71])[1];
    rect(c,370,a?gy-31:gy,84,31,col+'79');line(c,370,gy,454,gy,col,5)
   }
   if(mark==='high'||mark==='wide'){
    const bar=mark==='high',edge=bar?412:x<412?370:454;
    line(c,...view([edge-(bar?42:0),bar?70:42]),...view([edge+(bar?42:0),70]),col,5)
   }
   crew(c,pts,player);
   if(v<1){c.save();c.globalAlpha=1-v;circle(c,x,y,21+v*45,null,col,4);c.restore()}
   circle(c,x,y,17,null,ink,5);circle(c,x,y,17,null,col,3);sphere(c,b);c.restore()
  }
 }
 function outcome(event,reason,player,attacker=player){
  return (pts,b)=>{
   const yes=event==='goal'||event==='own';
   if(yes){if(a)us++;else them++}
   report((yes?club(a)+' score. ':'')+reason);
   if(event==='intercept'){
    interceptions[+a]++;record(player,{interceptions:1})
   }
   if(event==='offside')record(attacker,{offsides:1});
   if(event==='post'||event==='bar'||event==='block')record(player,{clearances:1});
   const good=yes===a,col=good?mint:'#ffab8a';
   const scorer=club(a)+' #'+ids[attacker],defender=club(!a)+' #'+ids[player];
   const margin=a?us-them:them-us;
   const impact=margin===0?'ties the match.':margin===1?'takes the lead.':margin>1?'extends the lead.':'pulls one back.';
   const [headline,detail]={
    goal:[a?'GOAL!':'GOAL ALLOWED',scorer+' '+impact],
    own:['OWN GOAL!',defender+' turns it in. Goal for the '+club(a)+'.'],
    save:[a?'SHOT SAVED':'SAVE!',defender+' stops '+(a?'your shot.':`the ${G.name(false)}’ shot.`)],
    wide:['SHOT WIDE',scorer+' misses the goal. Goal kick.'],
    high:['OVER THE BAR',scorer+' shoots too high. Goal kick.'],
    intercept:['PASS INTERCEPTED',defender+' wins the ball before a shot.'],
    caught:['CROSS CAUGHT',defender+' catches the cross before a shot.'],
    offside:['OFFSIDE!',scorer+' went early. '+club(!a)+' free kick.'],
    block:['SHOT BLOCKED!',defender+' blocks the shot and clears.'],
    post:['OFF THE POST!',defender+' secures the loose ball.'],
    bar:['OFF THE BAR!',defender+' secures the loose ball.']
   }[event];
   const cue={headline,detail,tag:stamp(clock)+`   /   ${G.name(true).toUpperCase()} `+us+`   ${G.name(false).toUpperCase()} `+them,
    tone:good?'good':'bad',duration:yes?1.8:1.43,top:!a};
   const paint=photo(pts,b,player,col,event);
   score(yes?'Goal':event==='offside'?'Offside':'Stopped');
   G.result(cue,paint,()=>{
    if(lastAttack()||halftime())return board(paint);
    idx++;start({event,player,pts,b})
   })
  }
 }
 // Every card belongs to one shirt. The second caution dismisses that
 // player and a short-handed defense must rotate its surviving backs.
 function foul(pts,b,j,inside){
  const defending=!a,index=+a,slot=j%11,n=ids[j],sideName=club(defending);
  fouls[index]++;
  const previous=cautions[index].has(slot),eligible=ejected[index].size<3;
  const roll=rand(),straight=eligible&&roll<(inside?.031:.016),yellow=eligible&&!straight&&roll<(inside?.32:.24);
  const dismissed=straight||yellow&&previous;
  record(j,{fouls:1,yellowCards:+yellow,redCards:+dismissed});
  if(yellow){yellows[index]++;cautions[index].add(slot)}
  const name=inside?'Penalty kick':'Free kick',by=sideName+' #'+n,meaning=club(a)+' win a '+name.toLowerCase()+'.';
  const words=by+' fouls #'+ids[9]+(inside?' in the box.':' outside the box.');
  report(words+' '+meaning);
  score('Foul');
  const detail=inside?'Contact in the box. '+club(a)+' go to the spot.':by+' trips the runner. '+club(a)+' free kick.';
  const arrange=()=>setPiece(inside?'penalty':'free',pts,b);
  G.result({...signal(inside?'PENALTY!':'FOUL!',detail,a),tag:by+'   /   '+stamp(clock)},photo(pts,b,j,gold),()=>{
   if(!yellow&&!straight)return arrange();
   const color=dismissed?'#ff5246':'#ffe050';
   const title=straight?'RED CARD!':dismissed?'SECOND YELLOW!':'YELLOW CARD';
   const body=dismissed?by+' is sent off. '+sideName+' play with '+(10-ejected[index].size)+'.':by+' is booked. Another yellow means red.';
   const exit=[pts[j][0]<412?-45:869,396];
   report(title+' '+body);
   score(dismissed?'Red card':'Yellow card');
   G.animate({...eventData(dismissed?'red':'yellow',defending),breakCard:true,kicker:by,title,body,duration:dismissed?2.48:1.88,draw(c,t){
    const p=calm?1:t,enter=ease(p/.29),leaving=dismissed?ease((p-.48)/.52):0;
    const staged=move(pts,{[j]:lerp(pts[j],exit,leaving)});
    pitch(c,a?0:1);crew(c,staged,j);sphere(c,b);
    circle(c,...view(staged[j]),25+9*Math.sin(p*Math.PI),null,color,4);
    const y=a?498:142;
    c.save();c.translate(0,(1-enter)*(a?170:-170));
    rect(c,93,y-76,638,152,'#061930f6',10,color,2);
    function card(x,off,angle,col){
     c.save();c.translate(x,y+off);c.rotate(angle);
     rect(c,-37,-54,74,108,col,6,w,2);
     rect(c,-28,-44,56,4,'#ffffff69',2);c.restore()
    }
    const two=yellow&&dismissed;
    if(two)card(163,0,-.16,'#ffe050');
    card(two?201:173,two?(1-ease((p-.21)/.23))*310:0,.26*(1-enter)+.08,color);
    label(c,by.toUpperCase(),272,y-40,19,dim,'left',900);
    label(c,two?'YELLOW → RED':title,272,y+3,35,color,'left',900);
    label(c,dismissed?'Player off. No replacement.':'One more caution sends #'+n+' off.',272,y+43,20,w,'left',800);
    c.restore()
   },done(){
    if(dismissed){
     ejected[index].add(slot);cautions[index].delete(slot);
     score('Red card')
    }
    G.note({...signal(title,body,defending,j),tone:defending?'bad':'good'});
    arrange()
   }})
  })
 }
 function pulse(c,where,u,col){
  const [x,y]=view(where);c.save();c.globalAlpha=1-clamp(u);
  circle(c,x,y,13+clamp(u)*41,null,col,4);
  for(let m=0;m<8;m++){
   const d=m*Math.PI/4,r=21+u*32;
   line(c,x+Math.cos(d)*r,y+Math.sin(d)*r,x+Math.cos(d)*(r+9),y+Math.sin(d)*(r+9),col,3)
  }
  c.restore()
 }
 // The freeze frame marks the line at the moment of the pass. The
 // runner goes beyond the last outfield defender before collecting it.
 function infraction(event,pts,b,i,room,taker){
  const j=back([12,13,15][i]),id=i+8,from=ids[taker];
  if(event==='offside'){
   const beyond=[i===0?172:i===2?652:414,166],end=plus(beyond,0,25);
   const start=move(pts,{[id]:beyond,[j]:[beyond[0]+45,226],11:[412,108]});
   for(let n=12;n<22;n++)if(n!==j)start[n]=[start[n][0],Math.max(231,start[n][1])];
   const finish=move(start,{[id]:plus(beyond,0,-24),[j]:plus(end,19,12)});
   const beats=[[.54,start,plus(b,0,-8),-1,'Runner goes early',id],[.64,start,plus(b,0,-8),0,'Offside at release',id],
    [.69,finish,end,13,'Flag up',j]];
   return play('Through ball','Run behind the line','Watch #'+ids[id]+' when #'+from+' plays the pass.',pts,b,beats,
    outcome('offside',club(a)+' #'+ids[id]+' is offside. '+club(!a)+' take an indirect free kick.',j,id),'offside',a,
    (c,p,q,at,k,f)=>{
     if(!k)return;
     const y=view([0,226])[1];
     rect(c,33,a?71:y,758,155,'#fb434b2b');
     line(c,34,y,790,y,ink,6);line(c,34,y,790,y,'#ffcb50',3,true);
     circle(c,...view(q[id]),25,null,'#ffaf83',3);
     const x=beyond[0]<412?680:146;
     rect(c,x-82,y-19,164,38,ink,6);
     label(c,'OFFSIDE LINE',x,y+1,16,gold);
     if(k===2){
      const h=59*ease(f/.7);line(c,x,y-16,x,y-16-h,w,4);
      for(let d=0;d<4;d++)rect(c,x+22*(d%2),y-16-h+15*Math.floor(d/2),22,15,d===0||d===3?gold:'#ff523b')
     }
    })
  }
  if(event==='touch'){
   const left=i===0||i===1&&rand()<.5,x=left?0:824,sign=left?1:-1;
   const edge=[x+sign*55,319],out=[x+sign*11,270];
   const step=move(pts,{[j]:plus(edge,sign*17,14),[id]:plus(edge,sign*50,-36)});
   const beats=[[.84,step,edge,8,'Defender stretches',j],[.47,step,out,15,'Out off #'+ids[j],j]];
   return play('Wide pass','Race to the line','A defender tries to get a foot to the ball.',pts,b,beats,(q,f)=>{
    report('The last touch is off '+club(!a)+' #'+ids[j]+'. '+club(a)+' throw-in.');
    G.result(signal('THROW-IN!',club(!a)+' touch it last. '+club(a)+' throw in.',a),photo(q,f,j,gold),()=>setPiece('throw',q,f))
   },'touchline',!a,(c,p,q,pos,k,f)=>{if(k)line(c,x+sign*32,234,x+sign*32,346,gold,5)})
  }
  const inside=rand()<(i===1?.108:.041),x=i===0?247:i===1?412:577;
  const where=[x,inside?221:288],run=plus(where,0,23),direction=x>412?-1:1;
  const approach=move(pts,{9:run,[j]:plus(where,direction*61,-5)});
  const trip=move(approach,{9:plus(run,-21*direction,-17),[j]:plus(run,14*direction,-15)});
  const beats=[[.83,approach,where,6,'Runner breaks through',9],[.38,trip,plus(where,-6*direction,-9),-1,'Late challenge',j],
   [.4,trip,plus(where,-6*direction,-9),0,'Whistle',j]];
  return play('Challenge','#'+ids[j]+' steps in','Watch the contact and the edge of the penalty area.',pts,b,beats,(q,f)=>foul(q,f,j,inside),'foul',!a,
   (c,p,q,pos,k,f)=>{
    if(k===1&&f>.48)pulse(c,where,(f-.48)*1.8,gold);
    if(k===2){
     rect(c,186,71,452,185,'#ffcd4c27',0,gold,3);
     circle(c,...view(where),27,null,gold,3)
    }
   })
 }
 // A touchline restart, a corner, a wall or the penalty spot gets its
 // own overhead camera. No set piece consumes another scheduled attack.
 function setPiece(type,pts,b){
  const pk=type==='penalty',fk=type==='free',corner=type==='corner',dead=pk||fk;
  const left=b[0]<=412,flip=p=>left?p:[824-p[0],p[1]],taker=dead?9:left?8:10;
  const at=dead?(pk?[412,194]:b):flip(corner?[41,80]:[33,274]);
  const setup=dead?move(pts,{9:plus(at,0,42),11:[412,88]}):move(pts,{
   [taker]:flip(corner?[54,47]:[23,277]),[left?10:8]:flip([491,152]),9:flip([327,151]),
   6:flip([264,296]),[left?5:7]:flip([111,195]),[left?7:5]:flip([539,325]),
   11:[412,93],12:[248,178],13:[357,195],14:[468,205],15:[571,138],16:[184,309],17:[415,295],18:[573,242]});
  if(dead){
   for(let i=1;i<22;i++)if(i!==9&&i!==11){
    const n=i<9?i-1:i===10?8:i-12;
    setup[i]=[(i<11?104:139)+n*65,(pk?300:444)+(i<11?0:44)]
   }
   if(fk){
    const mid=lerp(at,[412,71],.47),lineup=[12,13,14,15,16,17,18].filter(active).slice(0,3);
    lineup.forEach((d,i)=>setup[d]=plus(mid,40*(i-1),0));
    setup[8]=[207,243];setup[10]=[604,204]
   }
  }
  if(!dead)clearSpace(setup,[11,taker,9]);
  const lens=pk?[412,160,2.04]:fk?[406,231,1.42]:corner?[left?340:484,268,1.2]:[left?350:474,273,1.18];
  const title=pk?'Penalty kick':fk?'Free kick':corner?'Corner kick':'Throw-in';
  provider=null;
  if(corner){corners[+!a]++;record(taker,{corners:1})}
  phase=type;
  const body=club(a)+' #'+ids[taker]+(pk?' steps up to the spot.':fk?' faces the wall.':corner?' takes the corner.':' throws from the sideline.');
  const old=camera;
  score(title);
  G.animate({...eventData(type+'-setup',a),kicker:club(a)+'  /  '+stamp(clock),title,body,breakCard:true,duration:1.19,
   draw(c,t){
    const u=calm?1:ease(t),next=lens.map((v,i)=>mix(old[i],v,u));
    focus(c,next);pitch(c,a?0:1,next[2]);
    const q=pts.map((v,i)=>lerp(v,setup[i],u));
    crew(c,q,taker);sphere(c,lerp(b,at,u),14*Math.sin(Math.PI*u),u*12);c.restore();
    banner(c,title.toUpperCase(),club(a)+' #'+ids[taker],a?sky:gold)
   },
   done(){
    camera=lens;tick(3);
    if(dead)return placeKick(setup,at,taker,pk);
    service(setup,at,taker,left,corner,flip)
   }
  })
 }
 function placeKick(pts,b,id,pk){
  const hint=pick(three),mode=pk?'penalty':'free';
  const name=pk?'Penalty kick':'Free kick',target=[[380,63],[412,61],[444,63]];
  const which=a?['Aim left','Down the middle','Aim right']:['Dive left','Hold center','Dive right'];
  const body=a?('Keeper #'+ids[11]+' is shading the '+lanes[hint]+'. '+(pk?'Pick a spot from the mark.':'Try to bend it around the wall.')):
   ('#'+ids[id]+' shapes to shoot '+lanes[hint]+'. '+(pk?'Time the dive.':'Watch for a curl past the wall.'));
  const q=move(pts,{11:a?[[397,89],[412,90],[427,89]][hint]:pts[11]});
  call(a?'Shooting':'Goalkeeper',name+'  /  '+stamp(clock),a?'Place the kick':'Defend the kick',body,q,b,a?id:11,
   which.map((label,i)=>[label,a?(i===1?'Go high over the keeper.':'Aim inside the post.'):(i===1?'Wait on the line.':'Commit to this corner.'),
    [[a?b:q[11],target[i]]],()=>strike(q,b,id,a?i:choose(hint,shotRead),0,a?hint:i,mode)]),
   name+'   /   #'+ids[id],a?'Chance to score':'Deny a goal on this kick',
   (a?'Estimate for this kick.':'The shooter follows the cue '+percent(shotRead)+' of the time.')+' A rebound leads to a separate call.',
   i=>shotForecast(i,0,hint,mode,id))
 }
 function service(pts,b,taker,left,corner,flip){
  const cue=pick(three),lanesHere=corner?['near post','far post','short pass']:['down the line','inside pass','long throw'];
  const dest=(corner?[[334,128],[487,123],[122,173]]:[[123,165],[245,269],[351,151]]).map(flip);
  const players=corner?[9,left?10:8,left?5:7]:[left?5:7,6,9];
  const names=a?(corner?['Near post','Far post','Play it short']:['Up the line','Inside pass','Long throw']):lanesHere.map(v=>'Cover '+v);
  const rates=(lane,read)=>{
   const cross=corner?lane!==2:lane===2,covered=lane===read;
   const caught=cross?(covered?.225:.13)+.23*keeper():0;
   const cut=Math.min(1-caught,clamp((covered?.42:.197)+(cross?.065:0)-balance()*.034+
    pressure(back([12,14,13][lane]))-distribution(taker)));
   return {caught,intercept:cut,play:1-cut-caught}
  };
  const odds=i=>{
   const p=k=>a?rates(i,cue)[k]:combine(cue,passRead,j=>rates(j,i)[k]);
   return {p:a?p('play'):1-p('play'),detail:percent(p('caught'))+' keeper catch · '+percent(p('intercept'))+' cut out'}
  };
  const hint=(a?'They guard the ':'Watch the ')+lanesHere[cue]+'. ';
  call(a?'Attack':'Defending',corner?'Corner kick':'Throw-in',a?'Find the runner':'Mark the run',hint+(a?'Play short for space or aim into the box.':'Protect one route. The other runners get space.'),pts,b,taker,
   names.map((name,i)=>[name,[(corner?'Attack the near side.':'Use the runner by the sideline.'),(corner?'Reach the far side of goal.':'Use the midfielder.'),(corner?'Hold the ball outside.':'Reach the box in one throw.')][i],
    [[a?b:pts[back([12,14,13][i])],dest[i]]],()=>{
     const lane=a?i:choose(cue,passRead),cover=a?cue:i,rec=players[lane],spot=dest[lane],r=resolved(rates(lane,cover));
     const marker=back([12,14,13][lane]),guard=r==='caught'?11:marker;
     const caught=r==='caught',lost=r!=='play',height=corner?lane===2?3:32:22;
     const take=lost?lerp(b,spot,caught?.88:.76):spot;
     const strikeAt=move(pts,{[taker]:plus(b,left?-1:1,15),[rec]:plus(spot,0,21),[guard]:lost?plus(take,0,-20):plus(spot,left?55:-55,18)});
     clearSpace(strikeAt,[11,lost?guard:rec,rec]);
     const beats=[[.31,pts,corner?b:plus(b,left?-8:8,-11),corner?0:10,corner?'Run up':'Overhead throw',taker],
      [1.16,strikeAt,take,height,lanesHere[lane],lost?guard:rec]];
     play(name,corner?'Corner in flight':'Ball back in play','Watch #'+ids[rec]+' and the nearest defender.',pts,b,beats,(q,f)=>{
      pass(taker,!lost);
      if(lost)return winBall(q,f,guard,caught);
      camera=wideView;phase='';
      const tight=corner?lane===2:lane!==2;
      return ready(q,f,rec,tight?-.11:.038,'The '+(corner?'corner':'throw-in')+' finds #'+ids[rec]+'.')
     },corner?'corner':'throw-in',a)
    }]),'Pick a route.',a?'Chance to find a teammate':'Stop the delivery',
    (a?'The defenders guard the indicated route.':'The delivery follows the cue '+percent(passRead)+' of the time.')+' Keeper catches and interceptions end the attack.',odds)
 }
 // All coordinates here follow the attacking team up a 1320-unit pitch.
 // Your team always attack up the screen, even after teams swap ends.
 const centre=[
  [412,1205],[127,978],[322,1028],[502,1028],[697,978],[238,819],[416,795],[585,814],[112,699],[412,683],[712,699],
  [412,110],[137,315],[327,263],[497,263],[687,315],[206,457],[393,413],[622,462],[257,578],[451,531],[574,564]
 ];
 const midfield=[
  [412,1201],[146,878],[326,935],[502,907],[651,876],[206,711],[448,704],[591,693],[154,552],[409,501],[663,555],
  [408,110],[165,354],[314,315],[504,333],[655,334],[258,557],[442,579],[599,518],[195,798],[373,767],[612,752]
 ];
 const atCentre=[412,660];
 const screen=(xy,cam)=>[xy[0],xy[1]-680*cam];
 function restartBanner(c,time,title,foot,ours,p){
  const accent=ours?sky:gold;
  c.save();c.translate(0,-74*(1-p));
  rect(c,0,0,824,65,'#041729f7');rect(c,0,62,824,3,accent);
  label(c,stamp(time),27,32,29,'#fff','left',900);
  line(c,132,14,132,50,'#496579',2);
  label(c,half().toUpperCase(),153,32,17,dim,'left',900);
  label(c,title,442,32,22,accent,'center',900);
  label(c,club(true).slice(0,3).toUpperCase()+'  '+us+'   –   '+them+'  '+club(false).slice(0,3).toUpperCase(),797,32,18,'#fff','right',900);
  c.restore();
  c.save();c.translate(0,82*(1-p));
  rect(c,0,574,824,66,'#041729f7');rect(c,0,574,824,3,accent);
  G.crest(c,ours,46,607,49);
  label(c,foot,84,607,20,'#fff','left',900);
  label(c,ours?'YOU ATTACK  ↑':'YOU DEFEND  ↓',793,607,21,accent,'right',900);
  c.restore()
 }
 function opening(){
  score('Kickoff');
  G.turn({ceremony:true,kicker:'Center circle  /  0–0',title:'Opening kickoff',intro,
   body:intro,hint:G.freeCoaching?'Click or press 1 to kick off.':'Click or press 1 to kick off. Starting play doesn’t count toward your eight decisions.',
   choices:[{name:'Kick off',run:()=>start({event:'opening'})}],draw(c){
    pitch(c,.5);
    const team=centre.map(pos=>screen(pos,.5));
    crew(c,team,9);sphere(c,[412,320]);
    restartBanner(c,0,'KICKOFF',club(first)+' #'+ids[9]+' starts the match',first,1)
   }})
 }
 // Follow the actual ball winner out of the previous view. A ball out of
 // play restarts from the goal area, and a goal requires a center kick.
 function buildUp(previous,pts,b,done){
  const {event,player}=previous;
  const kickoff=['opening','half','goal','own'].includes(event),kick=event==='wide'||event==='high';
  const title=({offside:'Indirect free kick',block:'Clearance',own:'Center restart',post:'Clearance',bar:'Clearance',opening:'Opening kickoff',half:'Second half',goal:'Center restart',save:'Keeper release',caught:'Keeper release',intercept:'Ball won',wide:'Goal kick',high:'Goal kick'})[event];
  const firstMan=kickoff?9:kick?0:player-11;
  const restart=kickoff?centre:centre.map((_,i)=>{
   const [x,y]=previous.pts[(i+11)%22];return [x,1320-y]
  });
  if(kick)restart[0]=[390,1218];
  const source=kickoff?atCentre:kick?[390,1194]:[previous.b[0],1320-previous.b[1]];
  const left=source[0]===412?idx%4<2:source[0]<412;
  // In a full-match role, add touches at eligible stages of the build-up.
  const featured=slots=>a&&idx%3!==0&&slots.find(i=>active(i)&&i!==firstMan&&G.lineup(true)[i].workload===3);
  const middle=featured([5,7])||(left?5:7),back=left?2:3;
  const release=kickoff?6:featured([1,2,3,4])||[back,left?3:2,1,4,5,7].find(i=>active(i)&&i!==firstMan&&i!==middle);
  const outlet=kickoff?move(centre,{9:[404,541],6:[437,780],5:[199,715],7:[598,708],20:[462,568]}):
    move(midfield,{1:[129,936],2:[316,1001],3:[473,1008],4:[672,949],5:[220,805],6:[418,785],7:[606,801],19:[153,874],20:[394,872],21:[681,860]});
  const stages=[[0,restart,firstMan,source],[.15,restart,firstMan,source],
   [.39,outlet,release,plus(outlet[release],0,kickoff?-23:23)],
   [.63,midfield,middle,plus(midfield[middle],0,-23)],
   [.93,pts,6,b],[1,pts,6,b]];
  const from=clock,to=Math.max(from,arrival()),team=club(a),accent=a?sky:gold;
  const foot=team+' #'+ids[firstMan]+(kickoff?' kicks off':kick?' takes the goal kick':event==='offside'?' restarts after offside':event==='intercept'?' comes away with it':' starts the counter');
  G.score(us,them,stamp(from)+' → '+stamp(to),strength(),title);
  G.animate({...eventData(event==='offside'?'indirect-free-kick':kick?'goal-kick':kickoff?'kickoff':'counter',a),breakCard:true,kicker:half()+'  /  '+stamp(from)+' – '+stamp(to),title,
   body:foot+'. Watch the accelerated build-up. '+(a?'You choose the final pass.':`Set your defense as the ${G.name(false)} approach.`),
   duration:calm?.7:kickoff?3.25:2.44,draw(c,t){
    const p=calm?.91:t;
    let n=1;
    while(n<stages.length-1&&p>stages[n][0])n++;
    const [prev,shape,owner,origin]=stages[n-1],[end,target,next,destination]=stages[n];
    const u=clamp((p-prev)/(end-prev)),s=ease(u),f=ease((u-.08)/.86);
    const height=(n===2&&!kickoff?27:n===4?13:5)*Math.sin(f*Math.PI);
    const world=lerp(origin,destination,f);
    // Pan across midfield continuously, including the change of possession.
    const cam=kickoff?.5*(1-ease((p-.39)/.54)):1-ease((p-.17)/.76);
    pitch(c,a?cam:1-cam);
    const roster=shape.map((point,i)=>screen(lerp(point,target[i],s),cam));
    const xy=screen(world,cam);
    if(next!==owner&&f>0&&f<1){
     const tail=view(screen(lerp(origin,destination,Math.max(0,f-.43)),cam));
     const tip=view(xy);
     line(c,...tail,tip[0],tip[1]-height,'#061b3b6b',6);line(c,...tail,tip[0],tip[1]-height,accent+'b0',2.5)
    }
    crew(c,roster,f>.58?next:owner);
    sphere(c,xy,height,p*37);
    const build=ease((p-.15)/.78);
    const time=Math.round(mix(from,to,build));
    const legend=p<.35?foot:team+'  /  #'+ids[release]+'   →   #'+ids[middle]+'   →   #'+ids[6];
    restartBanner(c,time,p<.35?title.toUpperCase():'BUILD-UP  ››',legend,a,1-ease((p-.92)/.08))
   },done(){
    clock=to;accrue();
    pass(firstMan,true);pass(release,true);pass(middle,true);provider=null;
    done()
   }})
 }
 function board(paint){
  const whistleFrom=clock,final=lastAttack(),title=final?(us===them?'A draw':club(us>them)+' win!'):'Halftime';
  const sub=final?'Full time. '+(us===them?'The match ends level.':club(us>them)+' win '+Math.max(us,them)+'–'+Math.min(us,them)+'.'):club(!first)+' kick off the second half.';
  clock=final?2*halfSeconds:halfSeconds;
  accrue();
  if(final){
   // Only a full-match goalkeeper earns an individual clean sheet.
   if(!them&&G.lineup(true)[0].id===startingKeeper)G.stat(G.lineup(true)[0],{cleanSheets:1});
   if(!us)G.stat(G.lineup(false)[0],{cleanSheets:1})
  }
  G.score(us,them,stamp(clock),final?'Full time':'Halftime',final?'Final':'Break');
  const draw=(c,p)=>{
   paint(c,1);
   const t=calm?1:ease(p/.30),color=us===them||us>them?sky:gold;
   c.save();c.globalAlpha=t;
   rect(c,0,0,824,640,'#051529e9');
   c.translate(0,25*(1-t));
   label(c,(final?'FINAL WHISTLE':'HALF-TIME WHISTLE')+'    /    '+stamp(Math.round(mix(whistleFrom,clock,t))),412,65,21,color,'center',900);
   c.font='65px Impact,"Arial Black",sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillStyle=w;
   c.fillText(title.toUpperCase(),412,129,733);
   for(let j=0;j<2;j++){
    const x=j?632:192,col=j?gold:sky,v=calm?1:ease((p-.08)/.41);
    c.save();c.globalAlpha*=v;c.translate((j?1:-1)*76*(1-v),0);
    G.crest(c,!j,x,230,102);
    label(c,club(!j).toUpperCase(),x,302,22,col,'center',900);
    c.restore()
   }
   rect(c,304,193,216,82,'#051528',8,'#e6f4ff33',2);
   label(c,us+' – '+them,412,234,53,w,'center',900);
   const statRows=[['SHOTS',shots],['SAVES',saves],['INTERCEPTIONS',interceptions],['CORNERS',corners],['FOULS',fouls],['YELLOW / RED',yellows.map((n,j)=>n+' / '+ejected[j].size)]];
   statRows.forEach(([what,stat],j)=>{
    const v=calm?1:ease((p-.20-j*.06)/.26),y=351+36*j;
    c.save();c.globalAlpha*=v;
    rect(c,145,y-16,534,32,'#21446199',7);
    label(c,what,412,y+1,18,w,'center',900);
    for(let i=0;i<2;i++)label(c,stat[i],i?632:192,y+1,23,i?gold:sky,'center',900);
    c.restore()
   });
   label(c,sub,412,587,22,'#fff','center',900);c.restore()
  };
  const headline={kicker:final?'Full time':'45 minutes played',title,body:sub};
  G.animate({...headline,duration:final?1.42:3.25,breakCard:true,draw,done(){
   if(final)return G.end({...headline,draw:c=>draw(c,1)});
   if(G.tactics)G.tactics.pause=true;
   idx++;start({event:'half'})
  }})
 }
 function start(previous){
  const swap=adjust();
  if(swap){report(swap.trim());G.note({headline:'SUBSTITUTION',tag:stamp(clock),detail:swap.trim(),tone:'neutral'})}
  a=idx%2?!first:first;phase='';camera=wideView;followups=0;provider=null;
  ids=a?our.concat(their):their.concat(our);
  const lane=pick(three),goalieX=pick([391,410,432]);
  const pts=[
   [412,1195],[129,758],[332,802],[480,803],[683,756],[233,520],[416,477],[586,519],
   [142,354],[402,323],[681,356],[goalieX,108],
   lane===0?[265,283]:[159,269],lane===1?[309,258]:[374,257],
   lane===1?[507,263]:[451,284],lane===2?[565,279]:[662,267],
   [205,406],[467,430],[608,394],[241,700],[418,723],[589,717]];
  const b=[413,453],targets=[[115,194],[405,186],[706,191]];
  const runs=move(pts,{5:[256,408],6:[417,352],7:[536,401],8:[127,214],9:[408,208],10:[693,212],16:[225,345],17:[469,364],18:[587,333]});
  // Keep the break at exactly 45:00. The kickoff and its first passes
  // belong to the second-half call, even during hands-free play.
  const resume=G.tactics&&previous.event==='half';
  if(resume)kickoffRun=next=>buildUp(previous,pts,b,next);
  const openingMove=resume?next=>next():next=>buildUp(previous,pts,b,next);
  openingMove(()=>{
  if(!a)return defend(pts,b,lane,targets,runs);
  call('Attack',lastAttack()?'Final attack  /  #'+ids[6]:'Midfield  /  #'+ids[6],'Find the run',
   ['Their left-side defender has moved inside. Can you get behind the line?','Their central defenders are spread wide. A pass between them could put you in on goal.','Their right-side defender is tucked inside. There’s room down the wing.'][lane],
   pts,b,6,three.map(i=>{
    const name=['Go left','Split the middle','Go right'][i];
    return [name+'  #'+ids[i+8],['Pass ahead of your left winger. Wide angle.','Play between defenders for a close shot. Risk a steal.','Send the right winger behind the defense.'][i],[[b,targets[i]],[pts[i+8],runs[i+8],sky]],()=>{
     const room=G.tactics?rand()<space(i,lane,G.tactics.response):i===lane;
     playPass(pts,b,runs,targets,i,room,name)
    }]
   }),'Attack the goal at the top.','Chance to complete the pass',
   'The percentage counts a pass reaching your runner. Compare the risk of offside and the chance of drawing a foul. A deflection out earns a throw-in.',i=>passForecast(i,lane),[8+lane,lane===1?'GAP':'SPACE',sky])
  })
 }
 function defend(pts,b,weak,targets,runs){
  const names=['Protect the left','Close the middle','Protect the right'];
  call('Defending',`${G.name(false)} possession  /  #`+ids[6],'Stop the break',
   ['The left winger has space.','The striker is making a run.','The right winger has room.'][weak]+' Cover a lane. A close challenge can win the ball or concede a foul.',
   pts,b,6,names.map((name,i)=>{
    const who=back([12,13,15][i]),guard=[[245,272],[407,264],[582,270]];
    return [name,['Close down the left pass.','Step in front of the striker.','Cut out the right pass.'][i],[[pts[who],guard[i]],[b,guard[i],sky]],()=>{
     const k=choose(weak,passRead);
     playPass(pts,b,runs,targets,k,i!==k,name)
    }]
   }),lastAttack()?'Last attack of the match':'Defend the goal at the bottom.','Chance to intercept',
   `The ${G.name(false)} follow the visible run `+percent(passRead)+' of the time. Closing that lane improves your odds of an interception and raises the foul risk.',
   i=>defendForecast(i,weak),[8+weak,'THREAT',gold])
 }
 function playPass(pts,b,runs,targets,i,room,name){
  const event=resolved(challenge(i,room));
  if(G.tactics&&a)G.tactics.record(+(i!==1),+(event==='play'));
  if(event!=='foul')pass(6,event==='play');
  if(event==='touch'||event==='foul')record(back([12,13,15][i]),{tackles:1,tacklesWon:+(event==='touch')});
  if(!['play','intercept'].includes(event))return infraction(event,pts,b,i,room,6);
  const lost=event==='intercept',defender=back([12,13,15][i]),dest=targets[i],x=dest[0],screen=pick([0,1]);
  let end=move(runs,{12:[223,220],13:[323,240],14:[491,243],15:[607,226],
   11:[i===1?pick([393,412,431]):412+(x-412)*.092,119],
   [defender]:i===1?[room?326:363,231]:[x+(i===0?1:-1)*(room?116:72),227]});
  if(i!==1){
   const sign=i===0?1:-1;
   end[back(sign===1?13:14)]=screen?[412-136*sign,342]:[412-57*sign,207];
  }
  const intercept=lerp(b,dest,.71);
  if(lost)end=move(end,{[defender]:plus(intercept,19,-8),[8+i]:plus(intercept,i===2?49:-48,15)});
  clearSpace(end,[11,lost?defender:8+i,8+i]);
  const beats=[[.32,move(pts,{6:[411,450]}),[409,429],-1,'#'+ids[6]+' looks up',6],[lost?1.11:1.47,end,lost?intercept:dest,i===1?4:15,'Pass into space',8+i]];
  if(lost)beats.push([.51,move(end,{[defender]:plus(intercept,53,34)}),plus(intercept,41,52),-1,'Intercepted',defender]);
  play(name,'Pass ahead','Watch the run and the nearest defender.',pts,b,beats,(q,f)=>{
   if(lost)return outcome('intercept',club(!a)+' #'+ids[defender]+' takes the pass.',defender)(q,f);
   if(i===1)return ready(q,f,9,middleQuality(room),'The pass splits the back line.');
   wing(q,f,i,room,screen)
  },lost?'interception':'pass',lost?!a:a)
 }
 function wing(pts,b,i,room,screen){
  const left=i===0,id=8+i;
  report(club(a)+' #'+ids[id]+' receives the pass on the '+lanes[i]+' wing.');
  if(!a){
   const choice=G.tactics&&rand()<.65?(screen?0:1):pick([0,0,1,2]);
   if(choice===2)return ready(pts,b,id,directQuality(room),'The winger is taking a tight-angle shot.',false,true);
   return delivery(pts,b,i,room,screen,choice,`${G.name(false)} on the wing`)
  }
  G.note(signal('PASS COMPLETE','#'+ids[id]+' controls the ball on the '+lanes[i]+' wing.',a,id));
  const ax=left?1:-1,x=left?376:448,late=left?5:7;
  const targets=[[x,134],[412+ax*27,214],[left?380:444,63]];
  const names=['Cross in front','Pull it back','Shoot from here'];
  call('Attack','On the wing  /  #'+ids[id],'Use the space',
   (room?'You’re clear. ':'A defender closes in. ')+(screen?'Your striker is out front. A trailing runner is marked.':'Your striker is marked. A teammate is arriving behind the play.'),
   pts,b,id,names.map((name,j)=>[name,[
    'Lift it to your striker. The keeper can cut it out.',
    'Pass back to a late runner for a wider shot.',
    'Aim inside the near post from a tight angle.'
   ][j],j===2?[[b,targets[j]]]:[[b,targets[j]],[pts[j===0?9:late],plus(targets[j],0,19),sky]],()=>{
    if(j===2)return strike(pts,b,id,i,directQuality(room),1,'direct');
    delivery(pts,b,i,room,screen,j,name)
   }]),'Play the ball into the box or shoot.','Chance to score on the next shot',
    'The estimate includes the risk of losing the pass. Completed deliveries average across the keeper’s positions and all three shot choices. Rebounds get new odds.',
    j=>wingForecast(i,j,screen,room),[screen?9:late,screen?'FREE':'TRAILING',sky])
 }
 function delivery(pts,b,i,room,screen,j,name){
  const left=i===0,ax=left?1:-1,id=8+i,x=left?376:448,step=back(left?12:15);
  const runner=[x,157],other=left?10:8,late=left?5:7;
  const target=j?[412+ax*27,214]:[x,134],rec=j?late:9;
  const lost=rand()<(j?pullLoss:crossLoss)(screen,room,i);
  const shift=move(pts,{[id]:[b[0]+ax*48,b[1]-39],9:runner,[late]:[412+ax*44,265],[other]:[412+ax*142,158],
   [step]:[b[0]+ax*102,b[1]-9],13:[332,163],14:[481,183],11:[412-ax*21,103]});
  const spot=plus(shift[id],0,-17),cut=lerp(spot,target,.74),inter=j?back(left?13:14):11;
  let end=move(shift,{[id]:plus(spot,ax*27,14),[rec]:plus(target,0,21),11:[pick([397,412,427]),91],13:[326,191],14:[481,193],17:[458,292],6:[350,278]});
  if(lost)end=move(end,{[inter]:plus(cut,-6,-21)});
  clearSpace(end,[11,lost?inter:rec,rec]);
  const beats=[[.66,shift,spot,-1,'Down the wing',id],[1.08,end,lost?cut:target,j?4:31,j?'Pass back into space':'Cross into the box',rec]];
  play(name,'Into the box','Track #'+ids[rec]+' arriving in front of goal.',pts,b,beats,(q,f)=>{
   pass(id,!lost);
   if(lost)return winBall(q,f,inter,!j);
   ready(q,f,rec,passQuality(j,room),j?'A late runner meets the pass.':'The striker meets the cross.')
  },j?'cutback':'cross',a)
 }
 function winBall(pts,b,id,caught){
  const team=club(!a)+' #'+ids[id],end=move(pts,{[id]:plus(pts[id],0,22)});
  play('Possession change',caught?'Keeper comes out':'Pass intercepted',team+(caught?' attacks the cross.':' cuts off the pass.'),pts,b,
   [[.3,pts,plus(pts[id],0,12),caught?16:3,caught?'Keeper jumps':'Cut out',id],
    [.51,end,plus(end[id],0,19),0,caught?'Cross secured':'Ball won',id]],
   outcome(caught?'caught':'intercept',team+(caught?' catches the cross.':' wins the ball.'),id),
   caught?'catch':'interception',!a,(c,p,q,pos)=>pulse(c,pos,p,gold))
 }
 function ready(pts,b,id,quality,why,second=false,direct=false){
  const cue=a?keeperSide(pts[11][0]):pick(three),who=club(a)+' #'+ids[id];
  const mode=second?'rebound':direct?'direct':'open';
  if(!second){
   report(why+' '+who+' has a shot.');
   G.note({headline:a?'SHOT CREATED':'SHOT COMING',tag:club(a).toUpperCase()+'   /   '+stamp(clock),tone:'neutral',
    detail:a?'Your pass puts #'+ids[id]+' in position to shoot.':who+' is through. You control keeper #'+ids[11]+'.'})
  }
  const hint=a?['The keeper leans left.','The keeper steps forward.','The keeper leans right.']:
    ['Their hips point left.','A short swing hints at a central shot.','Their hips point right.'];
  const names=a?['Left corner','Lift it over','Right corner']:['Dive left','Hold the center','Dive right'];
  const desc=a?['Drive low inside the left post.','Chip over the keeper.','Drive low inside the right post.']:
    ['Commit early to the left corner.','Wait for the shot. Cover the middle.','Commit early to the right corner.'];
  const spots=[[379,67],[412,64],[445,67]];
  call(a?'Shooting':'Goalkeeper',second?'Loose ball  /  '+who:who+'  /  In front of goal',
   second?(a?'Finish the rebound':'Defend the rebound'):a?'Pick your spot':'Make the save',why+' '+hint[cue],pts,b,a?id:11,
   names.map((n,i)=>[n,desc[i],[[a?b:pts[11],spots[i]]],()=>strike(pts,b,id,a?i:choose(cue,shotRead),quality,a?cue:i,mode)]),
   a?'Beat the keeper.':'Choose the keeper’s move.',a?'Chance to score':'Deny a goal on this shot',
   (a?(G.tactics?'The keeper follows the visible lean '+percent(shotRead)+' of the time.':'Placement and coverage affect this shot.'):`The ${G.name(false)} follow the cue `+percent(shotRead)+' of the time.')+' A block, loose ball or corner can extend the attack. Each new shot gets its own odds.',
   i=>shotForecast(i,quality,cue,mode,id),[id,second?'REBOUND':'SHOOTER',a?sky:gold])
 }
 // Resolve shots from either side with the same outcome tree. The first
 // two deflections can stay live. After that, clearances go upfield.
 function strike(pts,b,id,lane,quality,guard,mode){
  const pk=mode==='penalty',fk=mode==='free',dead=pk||fk,direct=mode==='direct';
  if(G.tactics&&a&&mode!=='direct')guard=choose(guard,shotRead);
  const shape=shotRates(lane,quality,guard,mode,id);
  const result=resolved(shape),wood=result==='wood',block=result==='block',goal=result==='goal',miss=result==='wide';
  const save=result==='save',central=lane===1,post=central?'bar':'post';
  const kind=wood?post:miss?(central?'high':'wide'):result;
  const later=rand(),fresh=followups<2;
  const own=block&&later<ownRisk(mode);
  const spilled=save&&fresh&&later<.065;
  const corner=fresh&&!own&&(block&&later<.37||save&&!spilled&&later<.244);
  const loose=fresh&&!own&&!corner&&(wood&&later<.48||block&&later<.53||spilled);
  const outX=[379,412,445][lane],shapeX=lane===1?(b[0]<412?1:-1):lane===0?-1:1;
  const scored=[outX,53],missAt=[central?412:lane===0?337:485,central?26:48];
  const hit=central?[412,71]:[412+42*shapeX,71];
  const saveAt=[outX,106],defender=back(shapeX===1?14:13);
  const start=dead?move(pts,{[id]:plus(b,0,21)}):move(pts,{[id]:plus(pts[id],0,-11)});
  const stop=fk?lerp(b,[412,71],.47):lerp(b,[outX,85],.47);
  const target=goal?scored:miss?missAt:wood?hit:block?stop:saveAt;
  const where=save?[outX,89]:block?[412,107]:[379+guard*33,102];
  const end=move(start,{11:where});
  if(block)end[defender]=plus(stop,-15,-8);
  clearSpace(end,[11,block?defender:id,id]);
  const initial=dead?.48:mode==='rebound'?.18:.26,flight=pk?.72:fk?1.15:direct?1.18:.89;
  const kicks=club(a)+' #'+ids[id],keeper=club(!a)+' #'+ids[11],backName=club(!a)+' #'+ids[defender];
  const beats=[[initial,start,b,-1,dead?'Run up':'First touch',id]];
  const mid=lerp(b,target,.43);
  const lift=central?21:8;
  if(fk)mid[0]+=(shapeX>0?1:-1)*(block?5:61);
  const moving=move(start,{11:lerp(pts[11],where,.5)});
  beats.push([flight*.45,moving,mid,lift,'#'+ids[id]+' shoots',id]);
  beats.push([flight*.55,end,target,central&&miss?18:5,block?'Blocked!':wood?central?'Crossbar!':'Post!':goal?'Goal!':save?'Glove to ball':'Off target',block?defender:11]);
  if(wood||block||spilled||corner){
   const message=spilled?'Keeper loses the ball!':wood?(central?'Off the bar!':'Off the post!'):block?'Blocked by #'+ids[defender]:'Tipped behind';
   beats.push([.36,end,spilled?plus(target,shapeX*8,8):target,spilled?8:0,message,block?defender:11])
  }
  if(miss||goal||save&&!spilled&&!corner)beats.push([.26,end,goal?plus(target,0,4):target,0,goal?'In the net':miss?'Out of play':'Ball secured',11]);
  const fx=(c,p,q,f,k,t)=>{
   if(k===3&&(block||wood||save))pulse(c,target,t,wood?gold:mint);
   if(k===3&&wood){
    const segment=central?[[371,71],[453,71]]:[[hit[0],47],hit];
    line(c,...view(segment[0]),...view(segment[1]),gold,5)
   }
   if(goal&&k===3){
    const y=view([412,71])[1];line(c,371,y,453,y,mint,4)
   }
  };
  const display=pk?'Penalty kick':fk?'Free kick':mode==='rebound'?'Second shot':'Shot at goal';
  const ev=pk?'penalty':fk?'free-kick':mode==='rebound'?'rebound-shot':kind;
  const strikeSide=pk||fk||mode==='rebound'?a:block||save?!a:a;
  play(kicks,display,'Follow the shot and the keeper’s first step.',pts,b,beats,(q,f)=>{
   shots[+!a]++;
   record(id,{shots:1,goals:+goal,shotsOnTarget:+(goal||save)});
   if(goal||save||own)record(11,{shotsFaced:+(goal||save),saves:+save,goalsAllowed:+(goal||own)});
   if(block)record(defender,{blockedShots:1,ownGoals:+own});
   if(provider!==null&&provider!==id)record(provider,goal?{assists:1}:{keyPasses:1});
   provider=null;
   if(save)saves[+a]++;
   if(goal)return outcome('goal',kicks+' scores'+(pk?' from the spot.':fk?' from a free kick.':'.'),id)(q,f);
   if(miss)return outcome(kind,kicks+(central?' shoots over the crossbar.':' misses the goal.'),id)(q,f);
   if(save&&!corner&&!spilled)return outcome('save',keeper+' holds the shot.',11)(q,f);
   const why=block?backName+' blocks the shot.':wood?kicks+' hits the '+(central?'crossbar.':'post.'):spilled?keeper+' spills the save.':keeper+' tips the shot behind.';
   const nearSide=shapeX<0?8:10,runner=id!==9?9:nearSide;
   const landing=[412+shapeX*87,182];
   const card=block?'SHOT BLOCKED!':wood?central?'CROSSBAR!':'OFF THE POST!':spilled?'KEEPER SPILL!':'TIPPED WIDE!';
   const endPoint=own?[412-29*shapeX,56]:corner?[412+shapeX*141,44]:landing;
   const endQ=move(q,{11:[412+(own?shapeX:0)*33,94]});
   if(own)endQ[defender]=plus(stop,-15,-10);
   if(loose||!corner&&!own){
    endQ[runner]=plus(landing,loose?0:55,loose?21:27);
    endQ[defender]=plus(landing,loose?-64:-17,loose?-10:-12);
    if(id===9)endQ[id]=[396,224];
    clearSpace(endQ,[11,loose?runner:defender,runner])
   }
   const tag=own?'own-goal':spilled?'keeper-spill':corner?'corner-won':wood?'ricochet':'deflection';
   const subtitle=own?'Deflection toward goal':corner?'Behind for a corner':loose?'Loose ball':'Defender recovers';
   const nextLabel=own?'Off #'+ids[defender]+' and in':corner?'Behind the goal':loose?'Race for the rebound':'Cleared';
   const action=own?[.84,endQ,endPoint,9,nextLabel,defender]:[corner?.76:.91,endQ,endPoint,corner?11:19,nextLabel,corner?11:loose?runner:defender];
   play(display,subtitle,why,q,f,[action],(r,g)=>{
    if(own)return outcome('own',backName+' turns the ball into their own net.',defender)(r,g);
    if(!corner&&!loose)return outcome(wood?post:'block',why+' '+club(!a)+' recover.',defender)(r,g);
    followups++;
    const detail=corner?club(a)+' have a corner.':club(a)+' #'+ids[runner]+' gets the rebound.';
    report(why+' '+detail);score(corner?'Corner kick':'Rebound');
    const cue=signal(corner?'CORNER KICK!':card,detail,a,corner?'':runner);
    cue.tag=stamp(clock)+'  /  '+(corner?card:'BALL STILL LIVE');
    G.result(cue,photo(r,g,corner?-1:runner,a?mint:gold),()=>{
     if(corner)return setPiece('corner',r,g);
     const from=camera;
     phase='rebound';
     const chase=move(r,{[runner]:plus(landing,0,16),11:[412,99]});
     G.animate({...eventData('rebound',a),kicker:club(a)+' #'+ids[runner],title:'Second chance',body:detail,duration:.89,draw(c,p){
      const u=calm?1:ease(p),lens=from.map((v,i)=>mix(v,wideView[i],u));
      focus(c,lens);pitch(c,a?0:1,lens[2]);
      const pos=r.map((xy,i)=>lerp(xy,chase[i],u)),ballAt=lerp(g,plus(g,0,-5),u);
      crew(c,pos,runner);sphere(c,ballAt,Math.sin(u*Math.PI)*6,u*9);
      circle(c,...view(pos[runner]),24+15*(1-u),null,gold,3);c.restore();
      banner(c,'SECOND CHANCE',club(a)+' #'+ids[runner],a?sky:gold)
     },done(){camera=wideView;ready(chase,plus(g,0,-5),runner,.02,detail,true)}})
    })
   },tag,own||spilled||block&&!corner?!a:a,(c,u)=>pulse(c,f,u,wood?gold:mint))
  },ev,strikeSide,fx)
 }
 if(G.tactics?.preview){
  a=true;
  return G.tactics.grid((wide,coverage)=>{
   let p=0;
   for(const lane of three){
    const options=wide?(lane===1?[0,2]:[lane]):[1];
    for(const i of options)p+=attackRates(i,lane,1-coverage).play/options.length;
   }
   return p/3
  })
 }
 opening()
})
})();
}
if(typeof globalThis!=='undefined')globalThis.liveField=liveField;
if(typeof module!=='undefined')module.exports=liveField;
