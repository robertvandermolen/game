/* Shared Week 7 court engines. Draws are presentation only. */
function liveCourt(register,createCanvas){
// Basketball • Half-court reads
(() => {
'use strict'
const PI=Math.PI, rim=[412,137]
const clamp=u=>Math.max(0,Math.min(1,u)), smooth=u=>clamp(u)**2*(3-2*clamp(u)), lerp=(a,b,u)=>a.map((v,i)=>v+(b[i]-v)*u), P=(v,a,b)=>smooth((v-a)/(b-a))
function path(c,pts,col,w=2.4,dash=[]){
 c.save(); c.strokeStyle=col; c.lineWidth=w; c.setLineDash(dash)
 c.beginPath(); pts.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y)); c.stroke(); c.restore()
}
function disk(c,x,y,r,col,stroke,w=1,s=0,e=2*PI){
 c.beginPath(); c.arc(x,y,r,s,e)
 if(col){c.fillStyle=col;c.fill()}
 if(stroke){c.strokeStyle=stroke;c.lineWidth=w;c.stroke()}
}
function caption(c,t,x,y,size,fill,font='Arial, sans-serif',max=790){
 c.save();c.font='900 '+size+'px '+font;c.fillStyle=fill;c.textAlign='center';c.textBaseline='middle';c.fillText(t,x,y,max);c.restore()
}
register('basketball',function(G,variant){
let wood
function court(c){
 if(wood)return c.drawImage(wood,0,0,824,640)
 wood=createCanvas(1648,1280)
 const b=wood.getContext('2d'); b.scale(2,2)
 const box=(x,y,w,h,col)=>{b.fillStyle=col;b.fillRect(x,y,w,h)}
 let seed=153;const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
 const grad=(x,y,x1,y1,stops)=>{const g=b.createLinearGradient(x,y,x1,y1);stops.forEach(([n,k])=>g.addColorStop(n,k));return g}
 box(0,0,824,640,'#eab979')
 for(let y=0;y<640;y+=10.5){
  for(let x=-170*rand();x<824;){
   let w=94+96*rand(),noise=rand()
   box(x,y,w,10.5,noise<.5?'rgba(117,53,21,'+noise*.28+')':'rgba(255,243,199,'+(noise-.5)*.66+')')
   for(let j=0;j<9;j++){
    let yy=y+rand()*9.6
    path(b,[[x+rand()*w*.25,yy],[x+w*.5,yy+rand()-.5],[x+w*.7+rand()*w*.3,yy]],j%3?'#84432310':'#fff9ca2d',.25+.48*rand())
   }
   path(b,[[x,y+10.3],[x,y],[x+w,y]],'#71370e38',.62)
   path(b,[[x+.6,y+10.1],[x+w,y+10.1]],'#fff9c665',.47)
   x+=w
  }
 }
 // The arc meets the two short corner lines.
 const arc=Math.acos(325/332)
 b.beginPath();b.moveTo(87,58);b.lineTo(87,137+332*Math.sin(arc));b.arc(...rim,332,PI-arc,arc,true);b.lineTo(737,58)
 b.fillStyle='#ffeabc60';b.fill();b.strokeStyle='#1a3459';b.lineWidth=3.1;b.stroke()
 let paint=grad(0,58,0,343,[[0,'#081e4af0'],[1,'#113d77f0']])
 box(322,58,180,285,paint)
 disk(b,412,343,90,null,'#142d53',3,0,PI)
 b.setLineDash([16.4,9.3]);disk(b,412,343,90,null,'#ffffffe8',2.7,PI,2*PI);b.setLineDash([])
 path(b,[[322,58],[322,343],[502,343],[502,58]],'#122d56',3.3)
 path(b,[[324,58],[324,341],[500,341],[500,58]],'#fffdf5',2.3)
 for(const d of [-1,1]){
  for(const y of [163,223,268,313])box(d===1?503:309,y,12,y===163?13:3,'#132e56')
  path(b,[[412+60*d,137],[412+60*d,116]],'#fff',2.5)
 }
 disk(b,...rim,60,null,'#fff',2.5,0,PI)
 disk(b,412,763,148,'#163760d9','#143364',4)
 disk(b,412,763,140,null,'#95d6fa',2.6,PI,2*PI)
 const floor=grad(0,0,824,0,[[0,'#081d49f9'],[.5,'#153c73f5'],[1,'#081d49f9']])
 box(0,0,824,58,floor);box(0,58,37,582,floor);box(787,58,37,582,floor)
 for(const x of [36,787]){path(b,[[x,58],[x,640]],'#fff',3);path(b,[[x+(x===36?-7:7),58],[x+(x===36?-7:7),640]],'#71c9ff',1.5)}
 path(b,[[34,58],[790,58]],'#fff',3);path(b,[[0,2],[824,2]],'#65b0ee',4)
 b.save();b.translate(412,29);b.transform(1,0,-.12,1,0,0)
 const venue=Array.from(G.name(G.home).toUpperCase()),spacing=Math.min(39,325/venue.length)
 for(const [i,ch] of venue.entries()){
  const size=Math.min(spacing,34),x=(i-(venue.length-1)/2)*spacing
  caption(b,ch,x,2,size,'#081d49','Impact,Arial,sans-serif')
  caption(b,ch,x,0,size,'#f5fbff','Impact,Arial,sans-serif')
 }
 for(const d of [-1,1])for(const [i,l] of [151,188,113].entries())path(b,[[d*184,6*i-6],[d*(184+l),6*i-6]],i===1?'#a4e3fe':'#58afe3',3)
 b.restore()
 box(0,0,824,640,grad(0,0,824,550,[[0,'#00081820'],[.23,'#fffbeb1a'],[.34,'#ffffff00'],[.62,'#ffffff00'],[.78,'#fffced21'],[1,'#040c181e']]))
 // Glass, shadow, rim
 b.save();b.shadowColor='#05091485';b.shadowOffsetX=7;b.shadowOffsetY=9;b.shadowBlur=6
 box(367,113,90,8,'#071a35')
 disk(b,...rim,11.75,'#0816335d','#041226',5);b.restore()
 box(368,114,88,5,'#b6e6f8');box(369,114,86,2,'#fff');box(405,118,14,7,'#ff5213')
 disk(b,...rim,11.4,null,'#ff5012',4)
 disk(b,...rim,9.4,null,'#ffcc84',1.3)
 c.drawImage(wood,0,0,824,640)
}
 const {marker,ball,arrow,rand,pick,sky,mint,gold}=G,w=variant==='wbb'
 const lineups=[G.lineup(true),G.lineup(false)]
 const jerseys=lineups.map(row=>row.map(p=>p.number))
 const start=[[412,529],[61,174],[144,377],[739,342],[534,258],[412,425],[136,185],[226,338],[664,290],[489,217]]
 const sets=[
  {name:'Screen right',get desc(){return 'Use #'+jerseys[0][4]+' as a shield, then turn the corner.'},live:'Around the screen',how:'The big player blocks the defender’s path, then cuts toward the basket.',
   end:[[562,366],[62,200],[270,491],[762,175],[478,261],[532,314],[132,198],[287,396],[696,186],[464,208]],
   via:{0:[527,460],4:[468,437],5:[405,394],9:[489,313]},
   handle:0,ids:[4,0,3],ds:[9,5,8],names:['Feed the cutter','Pull up for two','Corner three'],value:[2,2,3],
   reads:['The big player slipped inside.','The guard has room to shoot.','The corner is wide open.'],
   verbs:['Pass inside for a layup.','Stop and shoot from here.','Pass right for a long shot.'],
   opens:[[591,302],[475,401],[555,228]]},
  {name:'Drive left',desc:'Get inside. If help arrives, pass to the corner.',live:'Into the lane',how:'Your guard drives past the first defender. Watch the left corner.',
   end:[[274,240],[61,154],[219,475],[693,408],[490,241],[321,203],[124,167],[252,390],[617,352],[472,193]],
   via:{0:[255,368],5:[306,307]},
   handle:0,ids:[0,4,1],ds:[5,9,6],names:['Finish at the rim','Pass across','Corner three'],value:[2,2,3],
   reads:['The guard has a step inside.','The help defender left the far side.','Help came from the corner.'],
   verbs:['Take it all the way in.','Find the far side for two.','Pass left for a long shot.'],
   opens:[[282,314],[369,178],[252,186]]},
  {name:'Post up',desc:'Pass to your big player beside the basket.',live:'Down low',how:'The ball goes inside. A teammate cuts to the rim as the defense reacts.',
   end:[[610,472],[62,159],[214,462],[360,241],[530,208],[566,390],[143,183],[278,390],[365,183],[476,180]],
   via:{0:[461,486],3:[594,310],8:[523,283]},
   handle:4,ids:[4,3,0],ds:[9,8,5],names:['Turn and shoot','Hit the cutter','Pass back for three'],value:[2,2,3],
   reads:['The big player has inside position.','The cutter is free in the lane.','The guard is open outside.'],
   verbs:['Spin to the rim for two.','Pass inside for a layup.','Find the guard for three.'],
   opens:[[567,273],[441,263],[494,279]]}
 ]
 const defense=[['Protect the rim','Bring help inside. Their guards get space.'],['Pressure the ball','Hunt a steal. Risk a reach-in foul.'],['Guard the arc','Stay close to shooters. Leave the lane thin.']]
 const periods=w?4:2,periodLength=w?600:1200,extraLength=300
 const format=w?'Four 10-minute quarters.':'Two 20-minute halves.'
 let us=0,them=0,period=1,time=periodLength,ot=0,attack=false,prev='',intro=format
 let series=0,fouls=[0,0],shotTime=4,shotLeft=30,arrowHome=null
 const stats=[0,1].map(()=>({attempts:0,goals:0,threes:0,fta:0,ft:0,steals:0,blocks:0,turnovers:0,off:0,def:0,fouls:0}))
 const clock=()=>Math.floor(time/60)+':'+String(time%60).padStart(2,'0')
 const periodName=()=>ot?'OT '+ot:w?'Q'+period:period===1?'1st half':'2nd half'
 const finalPeriod=()=>ot>0||period===periods
 const teamName=home=>G.name(home)
 const openingRole=()=>attack?'You have the ball.':'You defend first.'
 const calm=!!G.reduced
 const hurry=mine=>finalPeriod()&&time<=65&&(mine?them-us:us-them)>0
 const periodEnd=mine=>time<=(hurry(mine)?9:24)
 const athlete=(mine,k)=>lineups[+!mine][k%5]
 const credit=(mine,k,stats)=>G.stat(athlete(mine,k),stats)
 const seconds=[new Map(),new Map()]
 G.details.regulationMinutes=40
 G.details.overtimes=0
 // The clock, including short possessions, belongs to the five on the court.
 // Carry seconds across stints, then distribute rounding minutes at the horn.
 function spend(dt){
  time-=dt
  lineups.forEach((line,i)=>line.forEach(p=>{
   const before=seconds[i].get(p)||0,after=before+dt
   seconds[i].set(p,after)
   const minutes=Math.floor(after/60)-Math.floor(before/60)
   if(minutes)G.stat(p,{minutes})
  }))
 }
 function reconcileMinutes(){
  seconds.forEach(ledger=>{
   const rows=Array.from(ledger).sort((a,b)=>b[1]%60-a[1]%60)
   const carry=rows.reduce((sum,row)=>sum+row[1]%60,0)/60
   for(let i=0;i<carry;i++)G.stat(rows[i][0],{minutes:1})
  })
 }
 function boardCredit(mine,k){
  credit(k<5?mine:!mine,k,{rebounds:1,[k<5?'offensiveRebounds':'defensiveRebounds']:1})
 }
 function fieldGoal(mine,j,points,made,source){
  const stats={fga:1}
  if(points===3)stats.threePa=1
  if(made){
   stats.fgm=1;stats.points=points
   if(points===3)stats.threePm=1
   if(source!==j)credit(mine,source,{assists:1})
  }
  credit(mine,j,stats)
 }
 function score(role){
  G.score(us,them,periodName()+'  •  '+clock(),time?noteScore():'Buzzer',role)
 }
 function useClock(mine,initial){
  // Consume only the buildup. Leave the shot and its outcome to the coach.
  const slow=rand()<slowRate(mine,initial)
  const {low,count}=pace(mine,initial)
  const run=low+Math.floor(rand()*count)
  const total=slow?shotLeft:Math.min(shotLeft,periodEnd(mine)?time:Math.min(run,time-1))
  shotTime=Math.min(slow?3:4,total)
  spend(total-shotTime);shotLeft-=total-shotTime
 }
 function jumpBall(){
  const win=rand()<.5,name=teamName(win),guard=jerseys[+!win][0]
  const tag=ot?'Overtime '+ot+'  /  Jump ball':'Opening tip'
  const detail=name+' #'+guard+' takes control. '+(win?'Call your offense.':'Set your defense.')
  const tip={headline:win?'YOUR BALL!':'YOU DEFEND',tag:name+' win the tip',detail,tone:win?'good':'neutral',duration:1.45,ceremony:true}
  G.score(us,them,periodName()+'  •  '+clock(),'Jump ball','Tip-off')
  G.animate({eventKind:'tip-off',eventSide:win,breakCard:true,kicker:tag,title:'Ball in the air',body:'Watch the tip and see which guard comes away with the ball.',duration:calm?.65:2.6,
   draw(c,p){tipArt(c,calm?1:p,win)},done(){
    attack=win;arrowHome=!win
    if(!ot){intro=format+' '+name+' win the opening tip. '+openingRole()}
    prev=name+' win the tip.'
    score(win?'Offense':'Defense')
    G.result(tip,c=>tipArt(c,1,win),()=>{
     if(calm)return call(null,tip)
     G.animate({breakCard:true,openingResult:tip,kicker:tag,title:win?'Your ball':G.name(false)+' ball',body:detail,duration:.97,
      draw(c,p){tipAdvance(c,p,win)},done(){call(null,tip)}})
    })
   }
  })
 }
 function opening(){
  G.score(0,0,periodName()+'  •  '+clock(),'Center court','Tip-off')
  G.turn({ceremony:true,metric:'Opening tip',kicker:'Center court  /  0–0',title:'Opening tip-off',
   intro:format+' The tip decides who gets the first possession.',
   body:format+' Watch #'+jerseys[0][4]+' jump against #'+jerseys[1][4]+'. The team that controls the tip gets the first play.',
   hint:G.freeCoaching?'Click or press 1 to start.':'Click or press 1 to start. The tip doesn’t count toward your eight decisions.',
   choices:[{name:'Tip off',p:.5,run:jumpBall}],draw(c){tipArt(c,-1,false)}})
 }
 // The tip establishes the arrow. Each held ball and period restart flips it.
 function nextPeriod(){
  const half=period===periods/2,title=half?'HALFTIME':'END OF Q'+period
  if(half&&G.tactics)G.tactics.pause=true
  period++;time=periodLength;fouls=[0,0]
  attack=arrowHome;arrowHome=!arrowHome
  const next=w?'Q'+period:'the second half',poss=teamName(attack)+' start '+next+' with the ball.'
  prev=poss
  G.score(us,them,half?'Halftime':'End of Q'+(period-1),periodName()+' next',attack?'Your ball':'You defend')
  G.animate({breakCard:true,kicker:G.name(true)+' '+us+'  /  '+G.name(false)+' '+them,title:half?'Halftime':'End of Q'+(period-1),
   body:poss,duration:2.85,draw:(c,p)=>scoreBoard(c,p,title,poss,attack),
   done(){call()}
  })
 }
 function scoreBoard(c,t,title,sub,home,background){
  const final=!!background,ink=home?sky:gold
  const p=calm?(final?1:.65):t,enter=P(p,0,final?.39:.18),out=final?0:P(p,.77,1)
  if(background)background(c,1)
  else overview(c,-1,0,attack)
  c.save();c.globalAlpha=enter*(1-out)
  G.rect(c,0,0,824,640,'#04152ce3')
  c.translate(0,(1-enter)*25-out*34)
  const heavy='Impact, Arial Black, sans-serif'
  if(final){
   caption(c,ot?'FINAL   /   OT '+ot:'FINAL BUZZER',412,43,19,ink)
   for(const side of [-1,1])G.line(c,412+side*94,42,412+side*201*enter,42,ink,3)
  }
  caption(c,title,412,final?94:79,final?59:58,'#fff',heavy)
  c.save();c.translate(0,-38)
  for(const i of [0,1]){
   const x=i?575:249,col=i?gold:sky
   const pop=final?P(p,.13+i*.07,.65+i*.07):1
   c.save();c.globalAlpha*=pop;c.translate((i?1:-1)*54*(1-pop),0)
   if(final&&home===!i){
    const pulse=P(p,.58,.98)
    disk(c,x,224,55,'#081f39',col,2.5)
    if(pulse<1){c.save();c.globalAlpha*=1-pulse;disk(c,x,224,55+38*pulse,null,col,3);c.restore()}
   }
   G.crest(c,!i,x,224,95)
   caption(c,G.name(!i).toUpperCase(),x,300,20,col,'Arial',290)
   caption(c,String(i?them:us),x,361,76,'#fff',heavy)
   c.restore()
  }
  G.line(c,412,182,412,385,'#ffffff40',2)
  c.restore()
  const rows=[
   ['Field goals',v=>v.goals+' / '+v.attempts],
   ['Free throws',v=>v.ft+' / '+v.fta],
   ['Steals',v=>v.steals],
   ['Offensive rebounds',v=>v.off],
   ['Blocks',v=>v.blocks],
   ['Turnovers',v=>v.turnovers],
   ['Total fouls',v=>v.fouls]]
  G.rect(c,134,362,556,190,'#06182ce6',13,'#7aa2bf60',1.3)
  rows.forEach(([title,get],j)=>{
   const lift=calm?1:P(p,.18+j*.047,.48+j*.047),y=379+26*j
   c.save();c.globalAlpha*=lift;c.translate(0,(1-lift)*8)
   if(j%2)G.rect(c,139,y-12,546,24,'#16355693',3)
   caption(c,title,412,y,18,'#d0e6f5')
   for(const i of [0,1])caption(c,String(get(stats[i])),i?590:234,y,21,i?gold:sky)
   c.restore()
  })
  c.globalAlpha*=calm?1:final?P(p,.52,.82):1
  G.rect(c,119,563,586,49,'#071b31',8,ink,2)
  caption(c,sub,412,589,21,'#fff');c.restore()
 }
 function finalBuzzer(background,body){
  reconcileMinutes()
  const home=us>them,title=teamName(home)+' win!',by=Math.abs(us-them)
  const text=teamName(home)+' win by '+by+(by===1?' point.':' points.')
  const draw=(c,p)=>scoreBoard(c,p,title.toUpperCase(),text,home,background)
  G.score(us,them,'Final',ot?'Overtime '+ot:'Regulation','Final')
  const last={kicker:'Final buzzer',title,body}
  G.animate({...last,breakCard:true,duration:1.35,draw,done(){
   G.end({...last,box:stats.map(x=>({...x})),draw:c=>draw(c,1)})
  }})
 }
 function spot(c,pt,text,col=gold,onCourt=[]){
  c.save(); c.font='bold 15px Arial,sans-serif';const l=c.measureText(text).width+23
  const candidates=[[0,48],[-45,51],[45,51],[0,-48],[-l/2-36,0],[l/2+36,0],[0,77]]
  let x=pt[0],y=pt[1]+46
  for(const [dx,dy] of candidates){
   x=Math.max(l/2+6,Math.min(818-l/2,pt[0]+dx));y=pt[1]+dy
   if(y<77||y>618)continue
   if(!onCourt.some(([X,Y])=>Math.abs(X-x)<l*.5+24&&Math.abs(Y-y)<39))break
  }
  G.rect(c,x-l/2,y-14,l,28,'#081a32f2',14);G.label(c,text,x,y+.5,15,col);c.restore()
 }
 function players(c,a,mine,holder=-1,future=-1){
  for(let i=9;i>=0;i--){const home=i<5?mine:!mine
   marker(c,...a[i],jerseys[+!home][i%5],home,18,i===holder||i===future)
  }
 }
 function track(c,a,b,col=gold,pass=false){
  let d=Math.hypot(a[0]-b[0],a[1]-b[1]);if(d<46)return
  let s=lerp(a,b,21/d),e=lerp(a,b,1-22/d)
  arrow(c,...s,...e,'#061623cc',8,pass);arrow(c,...s,...e,col,4.3,pass)
 }
 function bent(c,a,b,d,col=gold){
  const start=lerp(a,b,22/Math.hypot(a[0]-b[0],a[1]-b[1]))
  const end=lerp(d,b,21/Math.hypot(d[0]-b[0],d[1]-b[1]))
  path(c,[start,b],'#061623cc',8); arrow(c,...b,...end,'#061623cc',7)
  path(c,[start,b],col,4.2); arrow(c,...b,...end,col,4.2)
 }
 function hand(pos,dribble=1){return [pos[0]+19,pos[1]+dribble*9]}
 function rock(c,pt,r=9,a=0){ball(c,...pt,'basketball',r,a)}
 const afterTap=[[366,263],[682,117],[689,513],[502,426],[516,201],
                [493,285],[730,185],[739,440],[603,365],[626,309]]
 function fullCourt(c,rotation){
  court(c)
  for(let i=0;i<3;i++)c.drawImage(wood,0,1016,1648,164,0,640+82*i,824,82)
  c.save();c.translate(824,1526);c.rotate(PI);court(c);c.restore()
  disk(c,412,763,148,'#113262','#102c51',4)
  disk(c,412,763,140,null,'#95d6fa',2.8)
  path(c,[[36,763],[787,763]],'#fff',3)
  c.save();c.globalAlpha=.45;c.translate(412,763);c.rotate(-rotation);G.crest(c,G.home,0,0,174/.748);c.restore()
 }
 // Center court. Both teams are in the same positions until the tip.
 // The direction of play is mirrored, never the numbers on their jerseys.
 function tipArt(c,p,winner){
  const t=clamp(p),tip=.455,caught=.735
  const home=!!winner,side=home?1:-1
  const slot=[[171,249],[350,151],[350,489],[216,413],[365,320]]
  const orient=([x,y],s)=>[412+(x-412)*s,y]
  const launch=[412,276],apex=[412,277],drop=orient([210,242],side)
  // The same hardwood and paint as the possession camera, centered on midcourt.
  c.save()
  c.translate(412,320);c.rotate(PI/2);c.scale(.748,.748);c.translate(-412,-763)
  c.fillStyle='#081d49';c.fillRect(-18,199,860,1128)
  fullCourt(c,PI/2)
  c.restore()
  const seats=[G.name(true).toUpperCase(),G.name(false).toUpperCase()]
  for(const [k,name] of seats.entries()){
   const x=k?633:191,col=k?gold:sky
   G.crest(c,!k,x-91,619,32)
   caption(c,name+'   #'+jerseys[k][4],x+18,620,17,col,'Arial',180)
  }
  path(c,[[412,606],[412,633]],'#a9dbff74',2)
  const head=t<.1?'JUMP BALL':t<tip?'BALL IN THE AIR':t<caught?'TIPPED BACK':seats[+!home]+' CONTROL'
  caption(c,head,412,20,19,t<caught?'#fff':home?sky:gold)
  for(const d of [-1,1])for(let k=0;k<3;k++)
   path(c,[[412+d*137,14+6*k],[412+d*[228,314,260][k],14+6*k]],k===1?'#a4e3fe':'#58afe3',2.6)
  // The referee tosses the ball straight up, then steps clear.
  const release=P(t,.012,.103),step=P(t,.109,.545)
  c.save();c.translate(412,252+29*release-215*step)
  c.globalAlpha=1-P(t,.397,.54)
  disk(c,0,2,16,'#03142750')
  disk(c,0,0,15,'#1a2330','#0d1b2d',1.8)
  for(let j=-1;j<=1;j++){const h=j===0?12:10;path(c,[[j*8,-h],[j*8,h]],'#e6f1f8',4)}
  c.restore()
  const rise=clamp((t-.103)/(tip-.103)),alt=3.15*rise*(1-rise)+.81*rise*rise
  const flight=clamp((t-tip)/(caught-tip)),flag=P(t,caught,caught+.081)
  const jump=P(t,.29,.435)-P(t,.46,.609)
  const at=(i,u)=>{
   const k=i%5,ours=i<5,s=ours?1:-1
   const isLead=ours===home,base=orient(slot[k],s)
   const end=orient(afterTap[k+(isLead?0:5)],side)
   if(k===4){
    const drive=P(u,.233,.432),push=P(u,.56,.994)
    const x=base[0]+s*(15*drive-4*Math.sin(PI*drive))
    const y=base[1]-jump*12+(isLead?-10:10)*P(u,tip,.566)
    return lerp([x,y],end,push)
   }
   const grab=k===0&&isLead
   const run=P(u,grab?caught:k===0?.63:tip+.014*k,1)
   const pt=grab?lerp(base,orient([189,251],s),P(u,tip,caught)):base
   const r=lerp(pt,end,run)
   r[1]+=Math.sin(PI*run)*(k===1?-28:k===2?22:k===3?29:grab?24:-12)
   return r
  }
  const from=home?4:9,guard=home?0:5,positions=Array.from({length:10},(_,i)=>at(i,t))
  const pulse=(pos,u,r,col)=>{
   if(u<=0||u>=1)return
   c.save();c.globalAlpha=(1-u)*.97;disk(c,...pos,r+42*u,null,col,4-2*u);c.restore()
  }
  if(t>tip)positions.forEach((pt,i)=>{
    const a=at(i,Math.max(tip,t-.052))
    if(Math.hypot(a[0]-pt[0],a[1]-pt[1])>12){
     path(c,[a,pt],'#09193473',7)
     path(c,[a,pt],i<5?sky:gold,3.1)
    }
  })
  // A short deflection to the guard follows the vertical toss.
  const tipBall=f=>[412+(drop[0]-412)*f,apex[1]+(drop[1]-apex[1])*f-27*Math.sin(PI*f)]
  const carry=clamp((t-caught)/(1-caught)),bounce=Math.sin(PI*carry*2)**2
  const pt=t<tip?[launch[0],launch[1]+29*release-28*alt/.81]:t<caught?tipBall(flight):
   [positions[guard][0]+side*(21+4*bounce),positions[guard][1]-9+18*bounce]
  const high=t<tip?alt:.81*(1-flight*flight)
  if(high>0)disk(c,pt[0]+16*high,pt[1]+47*high,10+3*high,'#091a2e66')
  for(let i=0;i<10;i++){
   const [x,y]=positions[i],k=i%5,h=k===4?jump:0
   if(h)disk(c,x+6*h,y+18*h,18,'#06142b66')
   marker(c,x,y,jerseys[+(i>=5)][k],i<5,18+5*h,
     i===guard&&t>=caught||i===from&&t>tip&&t<.58)
  }
  if(t>tip&&t<caught)for(let k=7;k>=1;k--){
   const u=flight-.022*k
   if(u>=0)disk(c,...tipBall(u),10-k,'#fff5bcad')
  }
  if(t>tip){
   const q=clamp((t-tip)/.178)
   pulse(apex,q,23,'#fff0ab')
   if(q<1)for(let k=0;k<8;k++){
    const point=r=>[412+Math.cos(k*PI/4)*r,apex[1]+Math.sin(k*PI/4)*r]
    path(c,[point(20+34*q),point(32+27*q)],'rgba(255,240,171,'+(1-q)+')',3.3)
   }
  }
  pulse(positions[guard],clamp((t-caught)/.208),22,home?sky:gold)
  rock(c,pt,10+12*high-2*bounce,t*13+flight*5)
  if(flag>0){
   c.save();c.globalAlpha=flag
   spot(c,positions[guard],'#'+jerseys[+!home][0]+' has it',home?sky:gold,positions)
   c.restore()
  }
 }
 // Follow the winning guard into the half-court playbook. The same end
 // positions and court dimensions are used on both sides of the camera move.
 function tipAdvance(c,p,home){
  const side=home?1:-1,t=smooth(p),turn=side*PI/2*(1-t),zoom=.748+.252*t,mid=763-443*t
  const ca=Math.cos(turn),sa=Math.sin(turn)
  const view=([x,y])=>[412+zoom*((x-412)*ca-(y-mid)*sa),320+zoom*((x-412)*sa+(y-mid)*ca)]
  c.save();c.fillStyle='#081d49';c.fillRect(0,0,824,640)
  c.translate(412,320);c.rotate(turn);c.scale(zoom,zoom);c.translate(-412,-mid)
  fullCourt(c,turn);c.restore()
  // Offsets at mid-stride keep the wings separated as the camera turns.
  const lanes=home
   ?[[6,2],[50,35],[6,0],[-2,7],[2,7],[3,-9],[12,15],[0,-42],[12,21],[3,-29]]
   :[[11,-20],[-9,0],[2,-11],[-6,6],[-20,14],[0,20],[9,-22],[-7,-9],[11,-1],[17,-11]]
  const pts=afterTap.map(([x,y],i)=>{
   const from=[412+side*(y-320)/.748,763-(x-412)/.748]
   return view(lerp(from,start[i],t).map((v,k)=>v+lanes[i][k]*Math.sin(PI*t)))
  })
  players(c,pts,home,0)
  const angle=home?-.405+.85*t:-PI+.405+PI*t
  const reach=23+3*Math.sin(4*PI*t)
  rock(c,[pts[0][0]+Math.cos(angle)*reach,pts[0][1]+Math.sin(angle)*reach],10-t,p*11)
  if(p>.84)spot(c,pts[0],home?'Your ball':G.name(false)+' ball',home?sky:gold)
 }
 // Travel to the opposite hoop without rotating the jersey numbers. The
 // last frame maps back onto the exact positions in the next playbook.
 function nextPossession(ours,{z,whoGets},made,points,shooter,formation=null,mode=null){
  const from=z.slice(5).concat(z.slice(0,5)), to=(formation||start).map(([x,y])=>[824-x,1526-y])
  const team=jerseys[+!ours], inbound=made||mode==='inbound'
  const distance=i=>Math.hypot(from[i][0]-412,from[i][1]-137)
  const outlet=mode==='inbound'?whoGets-5:inbound?[1,2,3,4].reduce((a,b)=>distance(a)<distance(b)?a:b):whoGets-5
  const release=inbound?.18:.07, receive=inbound?.37:.27
  const lanes=[[412,688],[741,888],[616,720],[86,850],[273,673],[412,869],[667,970],[549,821],[155,936],[302,843]]
  function run(i,t){
   const serving=inbound&&i===outlet
   const a=serving?(mode==='inbound'?[from[i][0]<412?23:801,286]:[346,36]):from[i], b=to[i]
   if(serving&&t<release)return lerp(from[i],a,P(t,0,release))
   const u=P(t,serving?release:0,.98), mid=lerp(a,b,.5)
   const pt=lerp(a,b,u).map((v,k)=>v+(lanes[i][k]-mid[k])*Math.sin(PI*u))
   pt[0]=Math.max(54,Math.min(770,pt[0]))
   if(mode==='break')pt[1]+=(i<3?92:i>=5?-43:0)*Math.sin(PI*u)
   return pt
  }
  return {type:'possession',ours,points:made?points:0,shooter,handler:team[0],rebounder:made?null:team[outlet],
   draw(c,p){
    const out=P(p,.05,.35),back=P(p,.64,.98),wide=out-back
    const theta=-(out+back)*PI/2, scale=1-.53*wide, y=320-76*wide, mid=320+443*(out+back)
    const project=([x,v])=>[412+scale*((x-412)*Math.cos(theta)-(v-mid)*Math.sin(theta)),y+scale*((x-412)*Math.sin(theta)+(v-mid)*Math.cos(theta))]
    c.save()
    c.fillStyle='#061933';c.fillRect(0,0,824,640)
    c.translate(412,y);c.rotate(theta);c.scale(scale,scale);c.translate(-412,-mid)
    fullCourt(c,theta)
    c.restore()
    const spots=from.map((_,i)=>project(run(i,p)))
    const pass=outlet?P(p,release,receive):1, lift=Math.sin(PI*pass)
    const holder=pass===1?0:pass===0?outlet:-1
    const r=18*Math.sqrt(scale)
    // Brief streaks show which end each team is running toward.
    if(wide>0)spots.forEach((pt,i)=>{
     const trail=[project(run(i,p-.048)),project(run(i,p-.024)),pt]
     path(c,trail,'#08193561',7*wide)
     path(c,trail,(i<5?ours:!ours)?sky:gold,3*wide)
    })
    for(let i=9;i>=0;i--){
     const home=i<5?ours:!ours
     marker(c,...spots[i],jerseys[+!home][i%5],home,r,i===holder)
    }
    const pulse=clamp((p-(outlet?receive:.08))/.23)
    if(pulse>0&&pulse<1)disk(c,...spots[0],r+7+25*pulse,null,'rgba(255,242,182,'+(1-pulse)+')',4)
    const dribble=1-1.8*Math.sin(p*PI*6)**2
    const grip=(i,d=1)=>[spots[i][0]+r+1,spots[i][1]+d*r*.5]
    let pos=lerp(grip(outlet),grip(0,dribble),pass)
    if(made)pos=lerp(project(rim),pos,P(p,0,.105))
    rock(c,[pos[0],pos[1]-lift*22],r/2+lift*4,p*18)
    if(!formation&&p>=.98)spot(c,spots[0],ours?'Your ball':G.name(false)+' ball',ours?sky:gold)
   }}
 }
 function mini(c,route,color=gold){
  path(c,[[2,51],[2,5],[74,5],[74,51]],'#6083a2',1.25)
  path(c,[[28,5],[28,29],[48,29],[48,5]],'#6083a2',1.3)
  disk(c,38,11,30,null,'#6083a2',1.3,0,PI);disk(c,38,11,2.4,'#f47f46')
  route.forEach((pts,i)=>{
   const col=i?sky:color
   if(pts.length>2)path(c,pts.slice(0,-1),col,2.4)
   const a=pts[pts.length-2],b=pts[pts.length-1],t=Math.atan2(b[1]-a[1],b[0]-a[0])
   path(c,[a,b],col,2.4)
   path(c,[-.55,0,.55].map((v,i)=>i===1?b:[b[0]-7*Math.cos(v+t),b[1]-7*Math.sin(v+t)]),col,2.5)
   disk(c,...pts[0],3.7,col)
  })
 }
 const diagram=[
  [[[38,52],[54,42],[54,31]],[[49,22],[44,40],[40,22]]],
  [[[38,52],[23,39],[23,22]],[[12,36],[8,16]]],
  [[[38,52],[49,21]],[[65,35],[34,22]]],
  [[[13,23],[31,19]],[[61,26],[45,19]]],
  [[[21,33],[31,41]],[[55,33],[45,41]]],
  [[[33,19],[10,27]],[[43,19],[66,27]]]]

 function overview(c,h,t,mine){
  court(c)
  if(h>=0&&h<3){
   if(mine){
    const s=sets[h]
    if(h===0){bent(c,start[4],s.via[4],s.end[4],sky)}
    if(h===2){track(c,start[0],s.end[4],gold,true);track(c,start[3],s.end[3],sky)}
    else{bent(c,start[0],s.via[0],s.end[0])}
   }else{
    const to=[[[336,230],[483,224]],[[377,473],[470,479]],[[109,187],[697,326]]][h]
    const from=[[7,8],[5,7],[7,8]][h]
    from.forEach((v,i)=>track(c,start[v],to[i],sky))
   }
  }
  players(c,start,mine,0)
  rock(c,hand(start[0],Math.sin(t*5)));spot(c,start[0],mine?'Your ball':G.name(false)+' ball',mine?sky:gold)
 }
 // The preview and the live shot use the same coverage, passing and shooting rules.
 const attacks=w?[0,0,1,2]:[0,1,2,2]
 const openLanes=(mine,att,i)=>mine?[0,1,2]:[att===0?[1,2]:[2],att===0?[0,0,2]:[1,1,2],[0,1]][i]
 const passes=(open,i)=>i===open?[open,open,(i+1)%3,(i+1)%3,(i+1)%3,(i+2)%3]:[open,open,open,(i+1)%3]
 const limit=(v,lo,hi)=>Math.max(lo,Math.min(hi,v))
 // Different opportunities feed different branches. A three never enters
 // the two-point denominator. A reserve uses their own observations.
 const skills=new Map()
 function skill(mine,slot){
  const p=athlete(mine,slot)
  if(skills.has(p))return skills.get(p)
  const s=p.stats||{},attempts=s.fga-s.threePa,made=s.fgm-s.threePm
  const two=attempts>0&&made>=0&&made<=attempts?(made+90*.49)/(attempts+90):.49
  const value={
   two:limit((two-.49)*.68,-.095,.095),
   three:limit((G.rate(p,'threePm','threePa',.335,48)-.335)*.9,-.09,.09),
   free:limit(G.rate(p,'ftm','fta',.745,42),.5,.94),
   steal:limit(G.rate(p,'steals','minutes',.04,240)-.04,-.023,.025),
   loose:limit(G.rate(p,'turnovers','minutes',.07,240)-.07,-.04,.04),
   block:limit(G.rate(p,'blocks','minutes',.03,240)-.03,-.024,.055),
   off:limit(G.rate(p,'offensiveRebounds','minutes',.055,240)-.055,-.045,.07),
   def:limit(G.rate(p,'defensiveRebounds','minutes',.125,240)-.125,-.09,.11)
  }
  // Match-day form belongs to this athlete in this fixture. Keep the
  // same branch probabilities in the playbook and on the court.
  if(p.form){
   const [shot,range,line,handle,defend,board]=p.form
   value.two+=.048*shot
   value.three+=.034*shot+.076*range
   value.free=limit(value.free+.07*line,.38,.985)
   value.loose-=.055*handle
   value.steal+=.029*defend
   value.block+=.019*defend
   value.off+=.053*board
   value.def+=.054*board
  }
  skills.set(p,value);return value
 }
 function shot(mine,s,open,choice,initial,target,coverage){
  const j=s.ids[target],points=s.value[target]
  // A help defender leaves their own assignment open. Passing away from
  // the double team is a real counter, including on a correctly read cut.
  const openShot=mine?open===target:choice!==target&&(open===target||s.ds[(choice+1)%3]===s.ds[target])
  const short=points===2&&!(s===sets[0]&&target===1)
  const odds=points===3?(openShot?.418:.295):short?(openShot?.643:.455):(openShot?.489:.357)
  const ability=skill(mine,j)[points===3?'three':'two']
  const contest=mine?0:(target===choice?.036:(initial===0&&short||initial===1&&j===s.handle||initial===2&&points===3)?.022:0)
  // Late help arrives after the initial read. The comparison weights
  // both rotations. The live attempt faces the committed defense.
  const value=odds+ability+(s.fast&&short?.045:0)-contest
  let chance=limit(value,.055,.94)
  if(mine&&G.tactics){
   const rate=d=>limit(value+(points===3?(d===1?-.069:.107):(d===0?-.157:.109)),.055,.94)
   const p=G.tactics.rate()
   chance=coverage==null?p*rate(0)+(1-p)*rate(1):rate(coverage)
  }
  return {points,openShot,short,chance}
 }
 // The projection and the play use one tree. A whistle before the shot can
 // return the ball without an attempt. Future calls after a reset are not
 // charged to this one. Include FT points and the front end of a one-and-one.
 const teamSlot=mine=>mine?0:1
 const roster=(mine,j)=>jerseys[teamSlot(mine)][j%5]
 const foulCount=mine=>fouls[teamSlot(mine)]
 const freeRate=(mine,j)=>skill(mine,j).free
 const bonus=n=>w?(n>=5?2:0):n>=10?2:n>=7?1:0
 const plural=n=>n===1?'':'s'
 const add=(mine,v)=>{if(mine)us+=v;else them+=v}
 const stat=mine=>stats[teamSlot(mine)]
 const tally=()=>us===them?'Tied '+us+'–'+them+'.':(us>them?'You lead ':G.name(false)+' lead ')+Math.max(us,them)+'–'+Math.min(us,them)+'.'
 const noteScore=()=> 'Fouls '+fouls.join('–')+(bonus(foulCount(!attack)+1)?' · Bonus':'')
 const slowRate=(mine,i)=>time>shotLeft&&shotLeft>5?(!mine&&i===1?.118:i===2?.088:.064):0
 // The setup forecast integrates rushed and settled looks. Once the action
 // is on screen, use the exact remaining clock instead of the mixture.
 const pace=(mine,i)=>hurry(mine)?{low:6,count:5}:{low:i===2?14:12,count:11}
 const clockRisk=(mine,i,read)=>{
  if(time<=shotLeft)return 0
  if(read||shotLeft<=4)return shotLeft<=4?1:0
  if(periodEnd(mine))return 1
  const {low,count}=pace(mine,i),late=slowRate(mine,i)
  return late+(1-late)*clamp((low+count-shotLeft)/count)
 }
 const shotsFor=(s,mine,open,choice,initial,target,read=true,coverage)=>{
  const base=shot(mine,s,open,choice,initial,target,coverage)
  const {openShot,short,points}=base,j=s.ids[target],pass=j!==s.handle,press=!mine&&initial===1
  const defender=skill(!mine,s.ds[target])
  const steal=limit(.026+(pass?.042:0)+(openShot?0:.037)+(press?.071:0)+(s.second?0:mine&&initial===2?.018:0)+defender.steal*.72+skill(mine,s.handle).loose*.46,.009,.225)
  const reach=.031+(press?.055:0)+(openShot?0:.021)
  const whistle=(short?.169:points===3?.032:.079)+(openShot?0:.044)+(press?.024:0)
  const contest=base.chance*(short?.58:.53)
  const rebound=(points===3?.224:short?.302:.254)+(!mine&&initial===0?-.071:press?.04:0)+skill(mine,4).off-.55*skill(!mine,4).def
  const events={
   travel:(s.fast?.023:.008)+(short&&!openShot?.008:0),
   double:(press?.009:.0025)+(!pass?.002:0),
   out:pass?(openShot?.013:.033)+(s.fast?.012:0):0,
   charge:short?(openShot?.007:.026)+(!mine&&initial===0?.015:0):0,
   held:(openShot?.004:.013)+(s.second?.017:0),
   clock:clockRisk(mine,initial,read)*(pass?.219:.105),
   block:((short?.059:points===3?.014:.023)*(openShot?.23:1)+(!mine&&initial===0&&short?.032:0))*(1+14*defender.block)
  }
  const errors=events.travel+events.double+events.out+events.clock+events.charge
  const dead=errors+events.held+events.block
  return {...base,events,dead,errors,steal,reach,whistle,contest,rebound,j,ft:freeRate(mine,j),
    bank:bonus(foulCount(!mine)+1),line:freeRate(mine,s.handle)}
 }
 function shotOdds(mine,i,s=null,whoOpen,initial,coverage){
  let basket=0,expected=0,take=0,foul=0,blocks=0,clockOut=0
  const plays=s?[s]:mine?[sets[i]]:attacks.map(n=>sets[n])
  for(const play of plays){
   const lanes=s?[whoOpen]:openLanes(mine,sets.indexOf(play),i)
   for(const open of lanes){
    const choice=s?i:open,targets=mine?[choice]:passes(open,choice)
    for(const target of targets){
     const {points,chance,steal,reach,whistle,contest,ft,bank,line,events,dead,errors}=shotsFor(play,mine,open,choice,s?initial:i,target,!!s,coverage)
     const weight=1/(plays.length*lanes.length*targets.length),attempt=1-steal-reach-dead
     const earned=bank===0?0:bank===1?line:1-(1-line)**2
     const shotScore=contest+(1-contest)*(1-(1-ft)**points)
     const shotPoints=contest*(points+ft)+(1-contest)*points*ft
     basket+=weight*(reach*earned+attempt*((1-whistle)*chance+whistle*shotScore))
     expected+=weight*(reach*(bank===1?line*(1+line):bank*line)+attempt*((1-whistle)*chance*points+whistle*shotPoints))
     take+=weight*(steal+(mine?errors+(arrowHome===mine?0:events.held):0))
     blocks+=weight*events.block;clockOut+=weight*events.clock
     foul+=weight*(reach+attempt*whistle)
    }
   }
  }
  return {expected,p:mine?basket:1-basket,detail:(mine?'Expected points':'Expected points allowed')+'  '+expected.toFixed(2)+'   ·   '+(mine?'Turnover ':'Steal ')+(take*100).toFixed(1)+'%   ·   Block '+(blocks*100).toFixed(1)+'%   ·   Defensive foul '+(foul*100).toFixed(1)+'%'+(clockOut?'   ·   Clock violation '+(clockOut*100).toFixed(1)+'%':'')}
 }
 function hoopMetric(mine,read){
  const note=(mine?'Chance to score':'Chance the '+G.name(false)+' go scoreless')+' on this play, including blocks, violations, steals and free throws. A recovery or retained possession leads to a new call.'+(read?'':' Assumes help goes to the open player on defense and the open player shoots on offense.')
  return {metric:mine?'Chance to score':'No points allowed',note}
 }
 function coach(mine,s,open){
  // The two calls share a possession key, including in overtime.
  const inside=open===1?1:0;
  // Both instructions keep the named emphasis. Mix the playbook on a
  // repeating possession schedule without consulting any future draw.
  const mix=series%4
  const plans=mine?[
   {name:'Attack the basket',desc:'Feed the post or use a screen and find a two near the rim.',index:s?inside:mix===0?0:2},
   {name:'Look for three',desc:'Look for a three first and mix in drives when the arc is covered.',index:s?open===2||mix<2?2:inside:mix===3?0:1}
  ]:[
   {name:'Protect the basket',desc:'Send help inside. Mix in ball pressure and rotate to the arc.',index:s?open===2&&mix<2?2:inside:mix===3?1:0},
   {name:'Take away the three',desc:'Favor the arc. Send help inside when the lane opens.',index:s?open===2||mix===0?2:inside:mix===1?1:2}
  ];
  const urgent=finalPeriod()&&Math.abs(us-them)<=6&&(s?time<=shotTime:time<=40)?
   (time===shotTime&&s?'Last shot. ':clock()+' left. ')+(mine?s?'Choose who shoots.':'Call the next play.':'Defend the next shot.'):''
  const remaining=Math.ceil((time+(periods-period)*periodLength)/30)
  return {plans,unit:'possession',key:'possession'+series,half:periodName(),intro,urgent,remaining}
 }
 function call(change=null,openingResult=null,sameTeam=false){
  const mine=attack
  if(!sameTeam){series++;shotLeft=30}
  score(mine?'Offense':'Defense')
  const offerFoul=lateWindow()&&!mine&&them>us
  if(lateWindow()&&mine&&us>them&&(time<=21||rand()<.55))return pressureTurn(change)
  const diff=them-us, situation=diff===0?'Tie game.':diff>0?'Down '+diff+'.':'Up '+(-diff)+'.'
  const cue=mine?(periodEnd(mine)?(!finalPeriod()?'Last shot of the '+(w?'quarter.':'half.'):diff===3?'A three can tie it.':diff===2?'Two ties it. Three wins it.':diff>3?'Take the best shot you can get.':'This is the last shot.'):'Pick a move. Watch who gets free.'):'Choose what to defend first.'
  const choices=sets.map((s,i)=>({...shotOdds(mine,i),playerId:athlete(true,mine?s.handle:[2,0,1][i]).id,name:mine?s.name:defense[i][0],desc:mine?s.desc:defense[i][1],icon:c=>mini(c,diagram[i+(mine?0:3)]),run:()=>setup(mine,i)}))
  const strategy=coach(mine),metric=hoopMetric(mine,false)
  if(offerFoul){
   const foul=stopCall(false)
   choices[2]={...foul.offer(0),playerId:athlete(true,0).id,name:'Foul now',desc:'Try to stop play. A foul gives '+foul.gift+'.',icon:c=>mini(c,diagram[4]),run:()=>clockFoul(false,0)}
   strategy.plans[1]={name:'Stop the clock',desc:'Foul now to leave time for an answer.',index:2}
   strategy.urgent='Down '+diff+' with '+clock()+' left. Foul or defend?'
   strategy.closeLate=true
   metric.note+=' You could steal it first. A foul gives the '+G.name(false)+' '+foul.gift+'. They can keep possession without scoring.'
  }
  G.turn({grid:{us:mine,actorId:athlete(mine,0).id},change,openingResult,coach:strategy,...metric,kicker:mine?'Your ball  /  #'+jerseys[0][0]:G.name(false)+' ball  /  #'+jerseys[1][0], title:offerFoul?'Foul or defend?':mine?'Call a play':'Set your defense',
   body:offerFoul?'Down '+diff+' with '+clock()+' left. Defend the next shot or foul #'+roster(false,0)+' to save time.':(prev?prev+' ':'')+situation+' '+cue,
   choices,draw(c,h,t){
    overview(c,offerFoul&&h===2?-1:h,t,mine)
    if(offerFoul&&h===2)track(c,start[5],start[0],gold)
    clocks(c,mine)
   }})
 }
 function setup(mine,i){
  const att=mine?i:pick(attacks),s=sets[att]
  const open=pick(openLanes(mine,att,i))
  const a=s.end.slice();a[s.ds[open]]=s.opens[open]
  G.animate({eventKind:'setup',eventSide:mine,kicker:mine?s.name:defense[i][0],title:mine?s.live:G.name(false)+' attack',body:mine?s.how:'They run “'+s.name+'.” Watch the ball and the shooter outside.',duration:1.88,
   draw(c,p){
    court(c);const u=P(p,0,.97)
    const z=a.map((v,k)=>{
     const via=s.via[k],mid=k===4&&att===0?.35:.52
     if(!via)return lerp(start[k],v,u)
     return p<mid?lerp(start[k],via,P(p,0,mid)):lerp(via,v,P(p,mid+(k===4&&att===0?.13:0),1))
    })
    // Carry the open-player cue into the second decision without a pause.
    if(p>.70){
     const reveal=P(p,.7,.98),idx=s.ids[open],pt=z[idx]
     disk(c,...pt,44-19*reveal,null,'rgba(4,23,48,'+reveal+')',6)
     disk(c,...pt,44-19*reveal,null,'rgba(255,226,116,'+reveal+')',3)
     if(reveal>.72)spot(c,pt,'Open',gold,z)
    }
    players(c,z,mine,att===2?(p<.18?0:p>.55?4:-1):0)
    if(att===2){
     const u=P(p,.18,.55);rock(c,lerp(hand(z[0]),hand(z[4]),u),9+Math.sin(u*PI)*4,p*8)
    }else rock(c,hand(z[0],Math.cos(p*23)),8+Math.cos(p*23),p*12)
   },done(){
    useClock(mine,i)
    const free=jerseys[+!mine][s.ids[open]],team=G.name(mine)
    G.report?.(team+' #'+free+' gets open for '+(s.value[open]===3?'three.':'two.'));
    G.note({headline:'#'+free+' IS OPEN',tag:team.toUpperCase()+'  /  '+(time===shotTime?(finalPeriod()?'FINAL SHOT':'BEFORE THE BUZZER'):'SHOT COMING'),
     detail:team+' #'+free+' has room for '+(s.value[open]===3?'three.':'two.')+' '+(time===shotTime?clock()+' left.':'Choose the finish.'),tone:'neutral'})
    read(mine,s,a,open,i)
   }
  })
 }
 const insideLook=(s,open)=>s!==sets[0]&&open===1?1:0
 let attempted=null
 function settle(){
  if(attempted){
   G.tactics.record(attempted.zone,us-attempted.before)
   attempted=null
  }
 }
 function read(mine,s,a,open,initial){
  const source=s.handle,nums=jerseys[+!mine]
  const shoot=i=>s.ids[i]
  const who=i=>(mine?s.names[i]:'Cover #'+nums[shoot(i)])
   score(mine?'Offense':'Defense')
  const advise=shotLeft<=4&&time>shotLeft?shotLeft+' seconds on the shot clock!':time===shotTime?clock()+' until the buzzer.':s.second?'Shoot quickly or pass out.':'Take the shot or make a pass.'
  const tactics=G.tactics&&mine?[[insideLook(s,open)],[2]]:null
  G.turn({tactics,grid:{us:mine,actorId:athlete(mine,s.handle).id},coach:coach(mine,s,open),...hoopMetric(mine,true),kicker:(G.name(mine))+'  /  #'+nums[source]+' has it',title:s.fast?(mine?'Fast break!':'Stop the break'):s.second?(mine?'Second chance':'Defend the rebound'):mine?'Find the shot':'Who gets help?',body:(s.second?(mine?'You kept it. ':'They kept it. '):'')+s.reads[open]+' '+(mine?advise:'Send a second defender. They may pass.'),
   choices:s.ids.map((j,i)=>({...shotOdds(mine,i,s,open,initial),playerId:athlete(true,mine?j:s.ds[(i+1)%3]).id,name:who(i),desc:mine?'#'+nums[j]+'  ·  '+s.verbs[i]+' '+(i===open?'Open.':'Guarded.'):(i===open?'Open. ':'Guarded. ')+(i===2?'Stop the three.':'Deny the two.')+' '+(j===source?'On the ball.':'Off the ball.'),
    icon:c=>{
     const sm=p=>[6+p[0]*.078,2+p[1]*.099]
     let at=sm(a[j]),from=sm(a[source])
     mini(c,[mine?(j===source?[at,[38,11]]:[from,at,[38,11]]):[sm(a[s.ds[(i+1)%3]]),at]],mine?gold:sky)
    },run:()=>finish(mine,s,a,open,i,initial,who(i))})),
   draw(c,h,t){
    court(c);clocks(c,mine);let valid=h>=0&&h<3,j=s.ids[h],d=s.ds[(h+1)%3]
    if(valid){
     if(mine){
      if(j!==source)track(c,a[source],a[j],gold,true)
      track(c,a[j],rim,sky)
     }else track(c,a[d],a[j],sky)
    }
    players(c,a,mine,source,valid?(mine?j:d):-1)
    rock(c,hand(a[source],Math.sin(t*4)))
    spot(c,a[valid?j:s.ids[open]],valid?'#'+nums[j]+'   ·   '+s.value[h]+' PTS':'Open',valid?gold:mint,a)
   }})
 }
 // Keep the same lane assignments across attempts. Only a live miss
 // releases a rebound. z is the exact frame handed to the next play.
 function freeThrowScene(mine,j,attempt,total,made,board,conditional){
  const live=!made&&board!=null,last=attempt===total
  const shooter=jerseys[+!mine][j],color=mine?sky:gold
  const homeBoard=board<5?mine:!mine,ink=homeBoard?sky:gold
  const [left,right,wing,trail]=[4,3,2,1,0].filter(k=>k!==j)
  const rows=[
   [j,412,371,412,329],
   [9,297,199,354,173],[8,527,199,470,173],
   [left,297,245,345,233],[right,527,245,479,233],
   [6,297,291,314,283],[7,527,291,510,283],
   [wing,202,451,230,383],[trail,622,451,594,383],[5,412,522,412,451]
  ]
  const at=[],z=[]
  for(const [k,x,y,a,b] of rows){
   at[k]=[x,y]
   z[k]=live?[a,b]:at[k]
   // A tap back to a guard can go long. A rebounder near the basket
   // instead steps across the lane, between the ball and the opponent.
   if(live&&k===board){
    if(k===j)z[k]=[409,281]
    else if(k===5)z[k]=[468,400]
    else z[k]=[a+(x<412?1:-1)*(y<270?26:18),b-12]
   }
  }
  const origin=[412,343],target=made?rim:[412+(live&&z[board][0]>412?11:-11),144]
  const loose=live?hand(z[board]):[380,205]
  const arc=u=>{
   const [x,y]=lerp(origin,target,u),lift=Math.sin(PI*u)
   return [x+6*lift,y-41*lift]
  }
  function draw(c,t){
   const p=calm?1:clamp(t),release=.33,arrive=.668,caught=.925
   const u=clamp((p-release)/(arrive-release)),lift=Math.sin(PI*u),bounce=clamp((p-arrive)/(caught-arrive))
   const grab=live&&p>=caught,firstTouch=live&&p>=arrive
   court(c)
   c.save()
   const a=at.map((pt,i)=>{
    const start=i===j||pt[1]>410?arrive:release
    const step=P(p,start,i===board?caught:.98)
    return lerp(pt,z[i],step)
   })
   players(c,a,mine,grab?board:p<release?j:-1)
   if(p<release){
    const dribble=Math.abs(Math.sin(PI*2*clamp(p/.225))),gather=P(p,.217,release)
    const h=[412+23*Math.cos(gather*PI/2),369+13*dribble-26*Math.sin(gather*PI/2)]
    disk(c,h[0]+7*(1-dribble),h[1]+6,8,'#05163055')
    rock(c,h,10-3*dribble,p*18)
   }else if(p<arrive){
    const [x,y]=arc(u)
    disk(c,x+29*lift,y+55*lift,9+lift*2,'#02142b54')
    for(let k=1;k<=6;k++)if(u>.026*k)disk(c,...arc(u-.026*k),11-k*1.55,'#fff4c892')
    rock(c,[x,y],9+9*lift,PI*2*u)
   }else if(made){
    const k=P(p,arrive,.94)
    if(k<.32)rock(c,rim,9*(1-k/.32),p*11)
    c.save();c.globalAlpha=1-k
    disk(c,...rim,12+39*k,null,mint,3.7)
    for(let i=0;i<10;i++){
     const ang=i*PI/5,pt=d=>[412+Math.cos(ang)*d,137+Math.sin(ang)*d]
     path(c,[pt(17+36*k),pt(23+45*k)],'#ffedb9',3)
    }
    c.restore()
   }else{
    const k=live?bounce:P(p,arrive,1),b=lerp(target,loose,k),pop=Math.sin(PI*k)
    disk(c,b[0]+10*pop,b[1]+7,9,'#031a3644')
    rock(c,[b[0],b[1]-pop*28],9+5*pop,k*9)
    if(grab){
     const wave=P(p,caught,1)
     disk(c,...z[board],26+14*wave,null,'rgba(255,251,203,'+(1-wave)+')',4)
     spot(c,z[board],(G.name(homeBoard))+' #'+jerseys[+!homeBoard][board%5]+' rebounds',ink,a.concat([rim,[412,85]]))
    }
   }
   // Fixed top strip keeps the shooter, basket and lower-third results clear.
   G.rect(c,0,0,824,58,'#061b35')
   G.rect(c,0,0,824,3,color)
   G.rect(c,0,56,824,2,color)
   G.line(c,232,14,232,45,'#426282',2)
   G.line(c,592,14,592,45,'#426282',2)
   caption(c,G.name(mine).toUpperCase()+'  #'+shooter,115,31,19,color,'Arial',220)
   caption(c,conditional?'ONE-AND-ONE':'FREE THROW   '+attempt+' OF '+total,412,31,25,'#fff')
   if(!firstTouch){
    for(const x of [610,618])G.rect(c,x,22,5,17,gold,1)
    caption(c,'CLOCK STOPPED',715,31,17,'#fff')
   }else caption(c,grab?'REBOUND':'LIVE BALL',708,31,20,grab?ink:mint)
   if(p>=arrive){
    const k=P(p,arrive,.73)
    const text=made?'GOOD!   +1':live?'OFF THE RIM':last?'MISSED':'MISS'
    const tint=made?mint:gold
    c.globalAlpha*=k
    G.rect(c,322,69,180,31,'#041933f5',8,tint,1.6)
    caption(c,text,412,85,18,tint)
   }
   c.restore()
  }
  return {draw,z,at,whoGets:board??5}
 }
 // Keep the foul book by jersey so a substitute never inherits the starter's fouls.
 const book=[new Map(),new Map()]
 const bench=[true,false].map(side=>G.bench(side).slice())
 const starters=lineups.map(line=>line.slice())
 const personals=(home,k)=>book[teamSlot(home)].get(roster(home,k))||0
 // A planned rotation changes the athletes only during a dead ball. A
 // disqualified athlete is removed from the pool for the entire game.
 const partners=starters.map((line,i)=>line.map(p=>{
  const plan=!i&&G.plan&&G.plan.starterId===p.id?G.plan:null
  return {p,other:bench[i].find(r=>r.position===p.position&&(!plan||r.id===plan.reserveId)),
   length:p.workload===1?710:p.workload===3?65:plan?{more:460,same:255,less:85}[plan.direction]:255}
 }))
 function substitute(i,k,next,disqualified){
  bench[i].splice(bench[i].indexOf(next),1)
  if(!disqualified)bench[i].push(lineups[i][k])
  lineups[i][k]=next
  jerseys[i][k]=next.number
 }
 function rotateAtWhistle(mine,z,done){
  const elapsed=(period-1)*periodLength+periodLength-time,half=elapsed%1200
  const swaps=[]
  partners.forEach((line,i)=>line.forEach(({p,other,length},k)=>{
   if(!other)return
   const start=p.workload===1?160+k*45:215+k*95
   const wanted=!ot&&half>=start&&half<start+length?other:p
   if(!bench[i].includes(wanted))return
   const index=k+((!i)===mine?0:5)
   swaps.push({i,k,index,next:wanted,old:lineups[i][k]})
  }))
  if(!swaps.length)return done()
  const body=swaps.map(({i,next,old})=>G.name(!i)+' #'+next.number+' replaces #'+old.number+'.').join(' ')
  G.animate({eventKind:'substitution',eventSide:!swaps[0].i,breakCard:true,kicker:periodName()+' / '+clock(),
   title:'Substitution',body,duration:1.3,draw(c,t){
    const u=calm?1:t
    court(c)
    for(let index=0;index<10;index++){
     const team=index<5?mine:!mine,slot=swaps.find(item=>item.index===index),here=z[index]
     if(!slot){marker(c,...here,roster(team,index),team,18);continue}
     const exit=here[0]<412?-23:847
     marker(c,...lerp(here,[exit,380],P(u,0,.55)),slot.old.number,team,18,true)
     marker(c,...lerp([exit,240],here,P(u,.4,1)),slot.next.number,team,18,true)
    }
    signal(c,'SUBSTITUTION',clock(),sky)
   },done(){
    swaps.forEach(({i,k,next})=>substitute(i,k,next,false))
    done()
   }})
 }
 const jerseyName=(home,k)=>teamName(home)+' #'+roster(home,k)
 const signal=(c,title,right,tint=sky)=>{
  G.rect(c,0,0,824,58,'#061b35')
  G.rect(c,0,55,824,3,tint)
  c.save();c.fillStyle=tint;c.font='900 22px Arial';c.textBaseline='middle';c.textAlign='left';c.fillText(title,28,29,434)
  c.fillStyle='#fff';c.textAlign='right';c.font='900 19px Arial';c.fillText(right,796,29,317);c.restore()
 }
 function pulse(c,pt,t,tint){
  c.save();c.globalAlpha*=1-clamp(t)
  disk(c,...pt,18+42*clamp(t),null,tint,4)
  c.restore()
 }
 function whistle(mine,k){
  const i=teamSlot(mine),num=roster(mine,k),n=personals(mine,k)+1
  fouls[i]++;stat(mine).fouls++;book[i].set(num,n)
  credit(mine,k,{fouls:1})
  const replacement=n===5?(bench[i].find(p=>p.position===athlete(mine,k).position)||bench[i][0]):null
  return {mine,k:k%5,num,n,replacement,next:replacement&&replacement.number}
 }
 const foulDetail=f=>teamName(f.mine)+' #'+f.num+'   /   Foul '+f.n+'   /   Team '+foulCount(f.mine)
 function foulStep(f,z,text,done){
  if(f.n<4)return done(text)
  const {mine,k,num,n,next}=f,side=teamSlot(mine),exits=!!f.replacement
  // A very short bench can be exhausted in a long game. Keep the last
  // five on the floor under the fictional league's minimum-five rule.
  // Continue recording every foul and the normal bonus/free throws.
  if(n>=5&&!exits){
   const note=text+' No reserves remain. #'+num+' stays on the floor under the five-player rule.'
   G.report(note)
   return done(note)
  }
  const club=teamName(mine),name=club+' #'+num,col=mine?sky:gold
  const title=exits?'FOULED OUT!':'FOUL TROUBLE'
  const body=exits?name+' has five. #'+next+' replaces #'+num+'.':name+' has four fouls. One more ends the game for #'+num+'.'
  const log=text+' '+body
  G.report(log)
  const index=k+(mine===attack?0:5),orig=z[index],out=[orig[0]<412?-32:856,382]
  const entering=[out[0],251]
  G.animate({breakCard:true,eventKind:exits?'foul-out':'foul-trouble',eventSide:mine,kicker:club+'  /  #'+num,title,body,duration:exits?2.05:1.58,
   draw(c,t){
    const p=calm?1:t
    court(c)
    const old=exits?lerp(orig,out,P(p,.08,.65)):orig
    const incoming=lerp(entering,orig,P(p,.42,.95))
    for(let i=0;i<10;i++){
     const team=i<5?attack:!attack
     marker(c,...(i===index?old:z[i]),i===index?num:roster(team,i),team,18,i===index)
    }
    if(exits)marker(c,...incoming,next,mine,18,true)
    c.save()
    c.globalAlpha*=P(p,0,.16)
    signal(c,title,name.toUpperCase(),exits?'#ff9673':gold)
    const y=orig[1]>324?86:466
    G.rect(c,137,y,550,132,'#041934f5',10,col,2)
    G.crest(c,mine,206,y+64,94)
    caption(c,'#'+num+'   /   '+n+' PERSONAL FOULS',461,y+26,21,col)
    for(let i=0;i<5;i++){
     const v=P(p,.05+.07*i,.2+.07*i)
     G.rect(c,311+62*i,y+48,52,15,'#44566d',4)
     if(i<n&&v>0)G.rect(c,311+62*i,y+48,52*v,15,exits?'#ff8a71':gold,4)
    }
    caption(c,exits?'#'+num+' OUT    →    #'+next+' IN':'ONE FOUL FROM THE LIMIT',461,y+96,23,'#fff')
    c.restore()
   },done(){
    if(exits)substitute(side,k,f.replacement,true)
    done(log)
   }})
 }
 // A dead-ball giveaway is inbounded from the nearest boundary. The camera
 // crosses midcourt continuously and the next screen opens on the same players.
 function giveAway(mine,z,text,event,who=7){
  attack=!mine
  const target=teamName(attack),color=attack?sky:gold
  const position=who===5?7:who,move=nextPossession(attack,{z,whoGets:position},false,0,0,null,'inbound')
  prev=event[0]+event.slice(1).toLowerCase().replace(/!$/,'')+'. '+target+' ball.'
  G.score(us,them,periodName()+'  •  '+clock(),'Inbound',attack?'Your ball':'You defend')
  G.animate({eventKind:'turnover-inbound',eventSide:attack,breakCard:true,title:attack?'Your ball':'You defend',kicker:event,body:target+' inbound to #'+roster(attack,0)+'.',duration:1.83,
   draw(c,t){
    move.draw(c,calm?1:t)
    signal(c,target.toUpperCase()+' BALL','INBOUND   /   #'+roster(attack,position)+'  →  #'+roster(attack,0),color)
   },done(){call()}})
 }
 function breakaway(mine,state){
  const run=!mine,team=teamName(run),col=run?sky:gold
  const a=[[354,339],[63,185],[599,225],[233,544],[599,539],
           [386,261],[208,389],[537,424],[336,582],[491,564]]
  const s={handle:0,ids:[0,2,1],ds:[5,7,6],value:[2,2,3],fast:true,
   names:['Drive to the rim','Pass across','Corner three'],
   verbs:['Beat the last defender.','Find the cutter.','Take the open corner shot.'],
   reads:['The lane is open.','The cutter is ahead of the defense.','The corner shooter has space.']}
  const open=pick([0,1,1,2])
  if(open===0)a[5]=[498,249]
  if(open!==2)a[6]=[135,234]
  if(open!==1)a[7]=[540,242]
  const who=roster(run,state.whoGets),guard=roster(run,0)
  const move=nextPossession(run,state,false,0,0,a,'break')
  attack=run;series++;shotTime=Math.min(time,4);shotLeft=30
  score(attack?'Offense':'Defense')
  G.animate({eventKind:'fast-break',eventSide:run,breakCard:true,kicker:team+' #'+who+'  /  Steal',title:'Fast break!',duration:1.74,
   body:run?'You have numbers. Find the open runner.':'The '+G.name(false)+' are running. Protect the basket or cover a shooter.',
   draw(c,t){
    const p=calm?1:t
    move.draw(c,p)
    signal(c,'FAST BREAK!   /   '+team.toUpperCase(),'#'+guard+' PUSHES THE PACE',col)
    if(p>.88)spot(c,a[s.ids[open]],'Open',mint,a)
   },done(){read(run,s,a,open,-1)}})
 }
 // A live block is a missed field goal. The defense can start up the floor
 // immediately, or the offense can recover with time left on its shot clock.
 function swat(mine,s,a,j,d,points,short){
  const label=jerseyName(!mine,d),from=jerseyName(mine,j),h=s.handle,live=time>shotTime
  const hit=short?lerp(a[j],rim,.4):a[j]
  const tip=lerp(hit,rim,.25),side=tip[0]<412?1:-1,loose=[tip[0]+side*144,Math.min(505,tip[1]+123)]
  const keep=live&&shotLeft>shotTime&&rand()<.34
  const near=team=>[0,1,2,3,4].map(k=>k+(team?0:5)).filter(k=>k!==d&&k!==j).sort((i,k)=>Math.hypot(a[i][0]-loose[0],a[i][1]-loose[1])-Math.hypot(a[k][0]-loose[0],a[k][1]-loose[1]))[0]
  const k=near(keep),other=near(!keep),z=a.map(v=>v.slice())
  z[j]=hit;z[d]=[tip[0]-side*23,tip[1]-19]
  if(live){z[k]=loose;z[other]=[loose[0]-side*51,loose[1]-12]}
  const winner=jerseyName(keep?mine:!mine,k),tint=mine?gold:sky
  const draw=(c,t)=>{
   const p=calm?1:t,catchAt=h===j?0:.166,u=P(p,catchAt,.37),touch=P(p,.37,.52),skip=P(p,.52,.95)
   const pos=a.map((v,i)=>lerp(v,z[i],i===j?u:i===d?P(p,.16,.51):P(p,.49,.95)))
   court(c);players(c,pos,mine,p<.18?h:p<.46?j:live&&p>.89?k:d)
   let ballPos
   if(p<catchAt)ballPos=lerp(hand(a[h]),hand(a[j]),P(p,0,catchAt))
   else if(p<.52)ballPos=lerp(hand(pos[j]),tip,touch)
   else{
    ballPos=lerp(tip,live?hand(loose):loose,skip)
    ballPos[1]-=Math.abs(Math.sin(skip*PI*2))*32*(1-skip)
    if(p<.83){contact(c,tip,p-.52);path(c,[tip,ballPos],'#fff3b4b8',4)}
    pulse(c,tip,P(p,.52,.87),tint)
   }
   rock(c,ballPos,9+7*Math.sin(PI*touch)+4*Math.sin(PI*skip),p*18)
   if(p>=.52)signal(c,'BLOCK!   /   '+label.toUpperCase(),live?p>.91?winner.toUpperCase()+' RECOVERS':'LOOSE BALL':'AT THE HORN',tint)
   if(live&&p>.91)spot(c,z[k],keep?'Kept it!':'Recovered!',keep===mine?mint:gold,z)
  }
  G.animate({eventKind:'block',eventSide:!mine,kicker:from+'  /  '+points+' points',title:'Contested shot',body:label+' jumps to challenge the shot.',duration:2.34,draw,done(){
   spend(shotTime);shotLeft-=shotTime;stat(mine).attempts++;stat(!mine).blocks++
   fieldGoal(mine,j,points,false,h)
   credit(!mine,d,{blocks:1})
   if(live){stat(keep?mine:!mine)[keep?'off':'def']++;boardCredit(mine,k)}
   const message=label+' blocks '+from+'! '+(live?winner+' recovers.':hornLine())
   const detail=live?winner+' recovers. '+(keep?'Same team keeps the ball.':'Possession changes.'):tally()+hornLine()
   G.report(message);score('Blocked')
   G.result({headline:'BLOCKED SHOT!',tag:label+'  /  '+clock(),detail,tone:mine?'bad':'good',duration:1.38},c=>draw(c,1),
    ()=>handoff(mine,{z,whoGets:k,blocked:true},draw,'board',0,message))
  }})
 }
 const verdicts={
  travel:['TRAVELING','Extra step','moves the pivot foot before releasing the ball.'],
  double:['DOUBLE DRIBBLE','Dribble picked up','stops dribbling, then starts again.'],
  out:['OUT OF BOUNDS','Pass to the wing','throws the pass past the receiver.'],
  charge:['CHARGE!','Drive into the lane','runs into a defender who was set. Offensive foul.'],
  clock:['SHOT CLOCK VIOLATION','Beat the clock','doesn’t get a shot away in time.'],
  held:['HELD BALL','Two hands on the ball','and a defender tie up the ball.']
 }
 function infraction(mine,s,a,j,kind){
  settle()
  const [title,captionText,detail]=verdicts[kind],h=s.handle,d=5+h,from=a[h],num=roster(mine,h)
  const name=jerseyName(mine,h),club=teamName(mine),back=teamName(!mine)
  const held=kind==='held',charge=kind==='charge',lob=kind==='out',late=kind==='clock',twice=kind==='double'
  const keep=held&&arrowHome===mine,recipient=keep?club:back
  const z=a.map(v=>v.slice()),step=from[0]>412?-1:1
  const high=from[1]<265,side=a[j][0]<412?-1:1
  const past=[side===-1?14:809,Math.max(104,a[j][1]-12)]
  const center=[from[0]+step*47,from[1]+(high?13:-39)]
  const set=lerp(from,rim,.48)
  const dir=[set[0]-from[0],set[1]-from[1]]
  const norm=Math.max(1,Math.hypot(...dir))
  const along=x=>[set[0]+dir[0]/norm*x,set[1]+dir[1]/norm*x]
  if(lob)z[j]=[side===-1?61:763,past[1]+25]
  else if(held){z[h]=[center[0]-20,center[1]];z[d]=[center[0]+20,center[1]]}
  else if(charge){z[h]=along(-42);z[d]=along(17)}
  else if(late){z[d]=lerp(a[d],from,.66);z[h]=[from[0]+step*16,from[1]+8]}
  else z[h]=[from[0]+step*(twice?74:94),from[1]+(high?26:-65)]
  const text=name+' '+detail
  const label=held?'Possession arrow gives it to the '+recipient+'.':charge?back+' ball. No free throws.':back+' get the ball.'
  const draw=(c,t)=>{
   const p=calm?1:t
   court(c)
   let carrier=0,ballPos=null,size=9
   const pos=a.map((v,i)=>lerp(v,z[i],P(p,.04,.70)))
   if(lob){
    const u=P(p,.09,.82),ballStart=hand(from)
    ballPos=lerp(ballStart,past,u);ballPos[1]-=34*Math.sin(PI*u)
    size+=6*Math.sin(PI*u)
    path(c,[ballStart,ballPos],'#0a214c8f',6);path(c,[ballStart,ballPos],gold,2.2,[7,5])
    if(u>.89){
     const x=side<0?36:787
     G.line(c,x,past[1]-40,x,past[1]+45,'#ff7155',6)
     pulse(c,[x,past[1]],P(u,.9,1),'#ff8265')
    }
   }else if(held){
    const wrestle=Math.sin(33*p)*P(p,.42,.6)*(1-P(p,.79,.92))*9
    pos[h][1]+=wrestle;pos[d][1]+=wrestle
    ballPos=lerp(hand(pos[h]),[center[0],center[1]+wrestle],P(p,.2,.6))
    if(p>.57)disk(c,...ballPos,25+8*Math.sin(PI*p),null,'#ffd865',3)
   }else if(charge){
    const crash=P(p,.42,.68)
    pos[d]=lerp(a[d],set,P(p,0,.23));pos[d]=lerp(pos[d],z[d],crash)
    pos[h]=lerp(from,along(-31),P(p,.12,.43));pos[h]=lerp(pos[h],z[h],crash)
    disk(c,...pos[d],24,null,'#0a2038',6);disk(c,...pos[d],24,null,sky,3)
    if(p>.4)contact(c,along(-15),p-.4)
    ballPos=lerp(hand(pos[h]),[pos[h][0]+55*step,pos[h][1]+45],P(p,.43,.8))
   }else if(late){
    const remain=Math.ceil(shotLeft*(1-P(p,0,.77)))
    signal(c,club.toUpperCase()+'   /   SHOT CLOCK',remain?'0:0'+remain:'0:00   /   VIOLATION',remain>2?sky:'#ff9377')
    ballPos=hand(pos[h],Math.sin(PI*p*6))
    if(!remain){G.line(c,365,114,459,114,'#ff5038',6);pulse(c,pos[h],P(p,.76,1),gold)}
   }else if(twice){
    const bounce=p<.26?Math.sin(PI*p/.26):p>.56&&p<.85?Math.sin(PI*(p-.56)/.29):0
    const grip=P(p,.25,.39)-P(p,.54,.67)
    pos[h]=lerp(from,z[h],P(p,0,.25)*.44+P(p,.57,.84)*.56)
    ballPos=[pos[h][0]+21-16*grip,pos[h][1]+bounce*20-grip*22]
    size=10-3*bounce
    signal(c,'#'+num+'   /   '+(p<.25?'DRIBBLE':p<.57?'GATHER':'SECOND DRIBBLE'),p<.57?'BALL IN HAND':'VIOLATION',gold)
    if(p>.57)pulse(c,ballPos,P(p,.57,.92),gold)
   }else{
    // Leave three alternating foot marks leading to the illegal step.
    const u=P(p,0,.81)
    pos[h]=lerp(from,z[h],u)
    for(let q=0;q<3;q++)if(u>q/3){
     const here=lerp(from,z[h],q/3),x=here[0]+(q%2?6:-6),y=here[1]+8
     disk(c,x,y,12,q===2?'#ac2331':'#0a2547','#fff',1.8)
     caption(c,String(q+1),x,y,15,'white')
    }
    ballPos=[pos[h][0]+18,pos[h][1]-12]
    if(u>.73)signal(c,'EXTRA STEP   /   #'+num,'PIVOT FOOT MOVED',gold)
   }
   players(c,pos,mine,lob&&p>.13?-1:h,held||charge?d:-1)
   rock(c,ballPos,size,p*9)
   if(held&&p>.73){
    const left=arrowHome
    signal(c,'POSSESSION ARROW',recipient.toUpperCase()+' BALL',left?sky:gold)
    const len=73*P(p,.73,.97)
    if(len>1)arrow(c,412+(left?len:-len),29,412+(left?-len:len),29,left?sky:gold,5)
   }
   if(p>.79&&!held&&!late)spot(c,lob?z[j]:z[h],title,'#ffb17f',z)
  }
  G.animate({eventKind:kind,eventSide:mine,kicker:name,title:captionText,body:held?'Watch the possession arrow.':late?'The clock is running down. Watch for the release.':'Watch the ball and the defender.',duration:late?2.05:1.66,draw,done(){
   const cost=late?shotLeft:Math.min(time-1,held?shotLeft-1:shotLeft,Math.ceil(shotTime/2))
   spend(cost);shotLeft-=cost
   const foul=charge?whistle(mine,h):null
   const key={travel:'travels',double:'doubleDribbles',charge:'charges',clock:'shotClockViolations',held:'heldBalls',out:'outOfBounds'}[kind]
   credit(mine,h,keep?{[key]:1}:{[key]:1,turnovers:1})
   if(!keep)stat(mine).turnovers++
   score(keep?'Possession kept':'Turnover')
   const record=text+' '+label
   G.report(record)
   const cue={headline:title,tag:charge?foulDetail(foul):held?'Jump ball   /   '+recipient+' arrow':name+'   /   '+clock(),
    detail:held?label:charge?'Defender set. '+label:late?'No shot before zero. '+label:kind==='travel'?'Extra step. '+label:twice?'Dribble restarted. '+label:'Pass over the sideline. '+label,
    tone:keep===mine?'good':'bad',duration:1.58,top:!late&&z[h][1]>391}
   G.result(cue,c=>draw(c,1),()=>{
    if(held)arrowHome=!arrowHome
    if(keep){prev=label;return sideIn(mine,{z,held:true})}
    const inbound=msg=>giveAway(mine,z,msg,title,d)
    if(foul)return foulStep(foul,z,record,inbound)
    inbound(record)
   })
  }})
 }
 // A close finish changes the setup decision. The coach on defense chooses
 // whether to stop the clock. On offense, beat a planned foul with a receiver.
 // The defense keys on the most reliable foul shooter. Getting the ball
 // to a less closely guarded teammate trades line accuracy for possession.
 const denyRisk=j=>j===0?.123:j===1?.055:.015
 const lateWindow=()=>finalPeriod()&&time>1&&time<=32&&Math.abs(them-us)<=7
 function stopCall(mine){
  const b=bonus(foulCount(!mine)+1)
  const late=[0,1,4]
  const gift=b===2?'two free throws':b?'a one-and-one':'a sideline inbound'
  function offer(j){
   const ft=freeRate(mine,j),risk=denyRisk(j)
   const p=(1-risk)*(b===2?1-(1-ft)**2:b?ft:0)
   const ep=(1-risk)*(b===2?2*ft:b?ft*(1+ft):0)
   const danger=(100*risk).toFixed(1)+'% chance of a steal'
   return {p:mine?b?p:1-risk:1-p,detail:danger+' before the foul. '+(b?'Free throw '+(ft*100).toFixed(1)+'%   ·   Expected points '+ep.toFixed(2):'No bonus. A foul gives the offense an inbound.')}
  }
  return {gift,offer,late,b}
 }
 function pressureTurn(change){
  const {gift,offer,late,b}=stopCall(true)
  const introText='Up '+(us-them)+'. The '+G.name(false)+' are trying to foul. Avoid a steal to earn '+gift+'.'
  const p=coach(true)
  p.plans=p.plans.map((v,i)=>{
   const k=i?0:2
   return {name:'Find #'+roster(true,late[k]),desc:i?'Keep the ball with your guard.':'Get the ball to the least guarded player.',index:k}
  })
  p.urgent='The '+G.name(false)+' want to stop the clock. Choose who gets the ball.'
  p.closeLate=true
  G.turn({grid:{us:true,actorId:athlete(true,0).id},coach:p,change,title:'They’re trying to foul',kicker:'Clock management  /  '+clock(),body:introText,
   metric:b?'Chance to score':'Chance to keep the ball',
   note:'The '+G.name(false)+' may steal it before the foul. '+(b?'Percentages include that risk and the chance of making at least one free throw.':'A foul earns a sideline inbound. The next call determines whether you score.'),
   choices:late.map((j,i)=>({...offer(j),playerId:athlete(true,j).id,
    name:'Give it to #'+roster(true,j),desc:i===0?'Keep it with your guard.':i===1?'Pass left.':'Find the post.',
    icon:c=>mini(c,diagram[i]),run:()=>clockFoul(true,j)})),
   draw(c,h,t){
    overview(c,-1,t,true)
    const j=late[h]??0
    if(j)track(c,start[0],start[j],gold,true)
    spot(c,start[j+5],'#'+roster(false,j)+' closing',gold,start)
    clocks(c,true)
   }})
 }
 function clockFoul(mine,j){
  const guard=5+j,num=roster(!mine,guard),team=teamName(mine)
  if(rand()<denyRisk(j)){
   shotTime=1
   return takeAway(mine,{handle:0},start,guard,j,true)
  }
  const z=start.map(x=>x.slice())
  const end=z[j]
  z[guard]=[end[0]+(end[0]<412?31:-31),end[1]-18]
  const draw=(c,t)=>{
   const p=calm?1:t,u=P(p,j?.35:0,.71),pass=j?P(p,.02,.35):1
   const pos=start.slice()
   pos[guard]=lerp(start[guard],z[guard],u)
   court(c)
   players(c,pos,mine,pass===1?j:0,guard)
   rock(c,lerp(hand(start[0]),hand(end),pass),9+5*Math.sin(pass*PI),p*15)
   if(p>.65){contact(c,z[guard],p-.65);spot(c,end,'Clock stopped',gold,pos)}
   signal(c,teamName(!mine).toUpperCase()+'   /   STOP THE CLOCK','#'+num+'   •   '+clock(),gold)
  }
  G.animate({eventKind:'intentional-foul',eventSide:!mine,breakCard:true,kicker:clock()+'  /  '+teamName(!mine),title:'Foul to stop the clock',
   body:teamName(!mine)+' reach for the ball. A whistle will stop the clock.',duration:1.6,draw,done(){
    spend(1)
    const foul=whistle(!mine,guard),n=foulCount(!mine),b=bonus(n)
    const text=jerseyName(!mine,guard)+' fouls '+jerseyName(mine,j)+' to stop the clock at '+clock()+'.'
    const extra=b===2?'Two free throws.':b?'One-and-one.':'No shots. '+team+' keep the ball.'
    G.report(text+' '+extra);score('Clock stopped')
    G.result({headline:'CLOCK STOPPED',tag:foulDetail(foul),detail:clock()+' left. '+extra,tone:mine?'good':'trade',duration:1.6,top:end[1]>390},c=>draw(c,1),()=>{
     foulStep(foul,z,text+' '+extra,log=>b?stripe(mine,j,2,b===1,log,z):handoff(mine,{z},draw,'keep',0,log))
    })
  }})
 }

 function clocks(c,mine){
  const trouble=jerseys[0].filter((n,k)=>personals(true,k)>=4)
  const tint=shotLeft<=5&&time>shotLeft?'#ff8d79':sky
  const left=trouble.length?'4 FOULS   '+trouble.map(n=>'#'+n).join('  '):'ARROW   /   '+teamName(arrowHome).toUpperCase()
  const right=time<=shotLeft?'GAME CLOCK   '+clock():'SHOT CLOCK   '+shotLeft
  G.rect(c,0,2,237,54,'#06182f')
  G.rect(c,587,2,237,54,'#06182f')
  c.save();c.font='900 17px Arial';c.textBaseline='middle';c.textAlign='center'
  c.fillStyle=trouble.length?'#ffb468':arrowHome?sky:gold;c.fillText(left,119,29,211)
  c.fillStyle=tint;c.fillText(right,705,29,209);c.restore()
 }
 function handoff(mine,state,draw,kind,points,text,shooter){
  settle()
  prev=text
  if(time===0){
   if(!finalPeriod())return nextPeriod()
   if(us===them){ot++;G.details.overtimes=ot;time=extraLength;return jumpBall()}
   return finalBuzzer(draw,text+' Final score, '+G.name(true)+' '+us+', '+G.name(false)+' '+them+'.')
  }
  if(kind==='keep'){prev=teamName(mine)+' keep the ball.';return sideIn(mine,state)}
  if(kind==='steal')return breakaway(mine,state)
  if(kind==='board'&&state.whoGets<5)return secondChance(mine,state)
  const inbound=()=>{
   attack=!mine
   call(nextPossession(attack,state,kind==='basket',points,shooter))
  }
  if(kind==='basket')return rotateAtWhistle(mine,state.z,inbound)
  inbound()
 }
 // A sideline inbound after a non-shooting foul. Stay on this half court.
 function sideIn(mine,{z,held=false}){
  if(!held)shotLeft=Math.max(20,shotLeft)
  const out=[28,358],num=roster(mine,2),team=teamName(mine)
  const detail=team+' #'+num+' passes in to #'+roster(mine,0)+'. Same team keeps the ball.'
  G.animate({eventKind:'side-in',eventSide:mine,breakCard:true,title:'Sideline inbound',kicker:team+' ball',body:detail,duration:1.5,
   draw(c,t){
    const p=calm?1:t,to=z.map((v,k)=>lerp(v,start[k],P(p,0,.64)))
    to[2]=p<.4?lerp(z[2],out,P(p,0,.4)):lerp(out,start[2],P(p,.58,1))
    const fly=P(p,.45,.76)
    court(c);players(c,to,mine,p<.45?2:p>.76?0:-1)
    rock(c,lerp(hand(to[2]),hand(to[0]),fly),9+4*Math.sin(fly*PI),p*8)
    spot(c,to[0],team+' ball',mine?sky:gold,to)
   },done(){call(null,null,true)}})
 }
 // A live offensive board leaves the original attacking team on this end.
 // Re-space from the actual catch, with the actual rebounder at the rim.
 function secondChance(mine,{z,whoGets:k,blocked=false}){
  if(!blocked)shotLeft=20
  const comp=[4,3,2,1,0].filter(i=>i!==k)
  const ids=[k,comp[0],comp[3]],ds=ids.map(i=>5+i)
  const onLeft=z[k][0]<=412
  const dest=[[344,205],[502,232],[689,177],[412,520],[148,371]]
  const def=[[365,162],[466,202],[625,201],[421,422],[217,342]]
  const open=pick([0,1,2,2]),a=[]
  for(const [i,j] of [k,comp[0],comp[3],comp[2],comp[1]].entries()){
   const flip=([x,y])=>[onLeft?x:824-x,y]
   a[j]=flip(dest[i]);a[j+5]=flip(i===open?[[282,263],[546,323],[534,247]][i]:def[i])
  }
  const s={handle:k,ids,ds,value:[2,2,3],second:true,
    names:['Put it back','Pass inside','Kick out for three'],
    verbs:['Shoot off the rebound.','Find the other side of the rim.','Pass out to the corner.'],
    reads:['The rebounder has space at the rim.','The other side of the lane is open.','The corner shooter is open.']}
  const num=roster(mine,k),team=teamName(mine),col=mine?sky:gold
  shotTime=Math.min(time,shotLeft,4)
  score(mine?'Offense':'Defense')
  G.animate({eventKind:'second-chance',eventSide:mine,breakCard:true,kicker:team+' #'+num+'  /  Same basket',title:'Second chance',body:team+' keep the ball. Watch the rebounder and the corner shooter.',duration:1.15,
   draw(c,p){
    const u=calm?1:P(p,0,.95),to=z.map((v,i)=>lerp(v,a[i],u))
    court(c);players(c,to,mine,k)
    rock(c,hand(to[k],Math.cos(u*10)),9,u*13)
    G.rect(c,0,0,824,58,'#061b35');G.rect(c,0,55,824,3,col)
    caption(c,'SECOND CHANCE    /    '+team.toUpperCase()+' BALL',412,29,25,col)
    if(u>.73)spot(c,to[ids[open]],'Open',mint,to)
   },done(){read(mine,s,a,open,-1)}})
 }
 function boardText(mine,k){
  const home=k<5?mine:!mine
  return teamName(home)+' #'+roster(home,k)+(k<5?' grabs the offensive rebound.':' grabs the defensive rebound.')
 }
 function boardCue(mine,k,from){
  const side=k<5?mine:!mine
  return {tag:from+'  /  '+teamName(side)+' #'+roster(side,k),headline:k<5?'OFFENSIVE REBOUND!':'DEFENSIVE REBOUND',
   detail:k<5?(mine?'You keep the ball. Choose a second shot.':'The '+G.name(false)+' keep it. Defend the second shot.'):teamName(side)+' take the ball the other way.',
   tone:side?'good':'bad',duration:1.3}
 }
 function hornLine(){
  if(time)return ''
  if(finalPeriod())return us===them?' Tied at the buzzer. Overtime next.':' Final buzzer.'
  return period===periods/2?' Halftime.':' End of '+periodName()+'.'
 }
 function stripe(mine,j,n,front,prior,from){
  const ft=freeRate(mine,j),num=roster(mine,j),team=teamName(mine),label=team+' #'+num
  let count=0
  const shots=[]
  function attempt(i){
   const made=rand()<ft,last=i===n||front&&!made,live=last&&!made&&time>0
   const k=live?(rand()<.148?pick([4,3,2].filter(x=>x!==j)):pick([8,9,8,9,6])):null
   const state=freeThrowScene(mine,j,i,n,made,k,front&&i===1)
   const seq=front&&i===1?'One-and-one':i+' of '+n
   const message=front&&i===1?'Make this shot to earn a second.':i===n?'A miss is live if time remains.':'One point for each make.'
   G.score(us,them,periodName()+'  •  '+clock(),front&&i===1?'One-and-one':'Free throw '+i+' of '+n,'Clock stopped')
   const setup=i===1&&!calm?.86:0,cast=last?2.21:1.86
   const draw=(c,t)=>{
    const seconds=(setup+cast)*t
    if(seconds>=setup)return state.draw(c,(seconds-setup)/cast)
    const u=P(seconds/setup,0,1),pos=from.map((v,k)=>lerp(v,state.at[k],u))
    court(c);players(c,pos,mine,j)
    G.rect(c,0,0,824,58,'#061b35');G.rect(c,0,55,824,3,mine?sky:gold)
    caption(c,label.toUpperCase()+'   /   TO THE LINE',412,29,24,mine?sky:gold)
    const v=P(u,.48,1)
    if(v>0)rock(c,lerp([620,118],[435,369],v),9+Math.sin(PI*v)*3,v*12)
   }
   G.animate({eventKind:'free-throw',eventSide:mine,breakCard:true,kicker:label+'  /  '+seq,title:'Free throw  ·  '+Math.round(ft*1000)/10+'%',body:message,duration:setup+cast,draw,
    done(){
     stat(mine).fta++
     credit(mine,j,made?{fta:1,ftm:1,points:1}:{fta:1})
     if(made){count++;stat(mine).ft++;add(mine,1)}
     shots.push(made?'made':'missed')
     G.score(us,them,periodName()+'  •  '+clock(),front&&i===1?'One-and-one':'Free throw '+i+' of '+n,made?team+' +1':'Missed')
     if(!last)return attempt(i+1)
     if(live){stat(k<5?mine:!mine)[k<5?'off':'def']++;boardCredit(mine,k)}
     const desc=label+' makes '+count+' of '+i+' at the line.'
     const text=prior+' '+desc+' ('+shots.join(', ')+')'+(live?' '+boardText(mine,k):'')+hornLine()
     G.report(text)
     const cue=live?boardCue(mine,k,'FT '+count+' of '+i):
       {headline:made?(us===them?'TIE GAME!':'FREE THROW GOOD!'):'MISSED FREE THROW',
        tag:label+'  /  '+count+' OF '+i+' AT THE LINE',
        detail:tally()+(time?' '+teamName(!mine)+' inbound.':hornLine()),duration:1.35,tone:made===mine?'good':'bad'}
     cue.summary=desc+(live?' '+boardText(mine,k):time?' '+teamName(!mine)+' inbound.':hornLine())
     G.result(cue,c=>state.draw(c,1),()=>handoff(mine,state,state.draw,made?'basket':'board',1,desc+(live?' '+boardText(mine,k):''),num))
    }})
  }
  attempt(1)
 }
 function contact(c,pt,p){
  const u=P(p,0,.28)
  c.save();c.translate(...pt)
  for(let i=0;i<10;i++){
   const r=25+u*13,span=6+6*Math.sin(u*PI)
   c.rotate(PI/5);G.line(c,r,0,r+span,0,'#492216',6);G.line(c,r,0,r+span,0,'#ffda60',3)
  }
  c.restore()
 }
 function takeAway(mine,s,a,guard,j,stolen){
  const h=s.handle,team=teamName(mine),foe=teamName(!mine),num=roster(!mine,guard)
  const pass=stolen&&j!==h,owner=roster(mine,h),here=a[h],end=pass?lerp(here,a[j],.53):[here[0]+(here[0]<412?32:-32),here[1]-13]
  const text=stolen?foe+' #'+num+(pass?' intercepts the pass from #':' strips the ball from #')+owner+'.':foe+' #'+num+' fouls #'+owner+' before the shot.'
  const escape=[end[0]+(end[0]<412?54:-54),Math.min(542,end[1]+128)]
  const z=a.map(v=>v.slice());z[guard]=stolen?escape:end
  const draw=(c,t)=>{
   const p=calm?1:t,grab=P(p,0,.5),loose=P(p,.38,.64),run=P(p,.55,1)
   const pos=a.map(v=>v.slice())
   pos[guard]=lerp(lerp(a[guard],end,grab),z[guard],run)
   court(c)
   if(stolen&&p>.45)path(c,[end,pos[guard]],mine?gold:sky,5)
   players(c,pos,mine,p<.42?h:guard)
   const startBall=hand(here),at=hand(pos[guard],Math.cos(p*17))
   let pt=stolen?lerp(startBall,at,pass?P(p,.17,.51):loose):startBall
   if(pass&&p<.5){track(c,here,a[j],gold,true);pt[1]-=11*Math.sin(PI*P(p,.17,.51))}
   if(p>.4&&(!stolen||p<.75))contact(c,pos[guard],p-.4)
   rock(c,pt,9,p*11)
   if(p>.56)spot(c,pos[guard],stolen?'#'+num+' takes it!':'Reach-in foul',stolen&&!mine?mint:gold,pos)
  }
  G.animate({eventKind:stolen?'steal':'reach-in',eventSide:!mine,kicker:team+' #'+owner,title:pass?'Pass into traffic':'Ball pressure',body:foe+' #'+num+' closes on the ball.',duration:stolen?1.6:1.32,draw,done(){
   const cost=Math.min(Math.max(0,time-1),Math.ceil(shotTime/2))
   spend(cost);shotLeft-=cost
   const state={z,whoGets:guard}
   if(stolen){
    stat(!mine).steals++;stat(mine).turnovers++
    credit(!mine,guard,{steals:1});credit(mine,h,{turnovers:1})
    G.report(text);score(foe+' ball')
    return G.result({headline:'STEAL!',tag:foe+' #'+num+'  /  '+clock(),detail:text+' '+(mine?'Get back on defense.':'Your ball.'),tone:mine?'bad':'good',duration:1.38,top:escape[1]>390},c=>draw(c,1),()=>handoff(mine,state,draw,'steal',0,text))
   }
   const foul=whistle(!mine,guard);score('Foul')
   const n=foulCount(!mine),b=bonus(n)
   const extra=b===2?'Two bonus free throws.':b?'One-and-one. Make the first to earn the second.':team+' keep the ball.'
   G.report(text+' '+extra)
   G.result({headline:'REACH-IN FOUL',tag:foulDetail(foul),detail:extra,tone:mine?'good':'bad',duration:1.65,top:end[1]>395},c=>draw(c,1),
    ()=>foulStep(foul,z,text+' '+extra,log=>b?stripe(mine,h,2,b===1,log,z):handoff(mine,state,draw,'keep',0,log)))
  }})
 }
 function finish(mine,s,a,open,choice,initial,callName){
  const helper=s.ds[(choice+1)%3],source=s.handle
  const target=mine?choice:pick(passes(open,choice))
  const j=s.ids[target],shooter=jerseys[+!mine][j],guard=s.ds[target]
  if(G.tactics&&mine)attempted={zone:+(s.value[target]===3),before:us}
  const {points,openShot,short,chance,steal,reach,whistle:foulChance,contest,rebound:orb,events}=shotsFor(s,mine,open,choice,initial,target,true,G.tactics?.response)
  const action=rand()
  if(action<steal+reach)return takeAway(mine,s,a,action<steal?guard:s.handle+5,j,action<steal)
  let limit=steal+reach
  for(const [type,rate] of Object.entries(events)){
   limit+=rate
   if(action<limit)return type==='block'?swat(mine,s,a,j,guard,points,short):infraction(mine,s,a,j,type)
  }
  const foul=rand()<foulChance,made=rand()<(foul?contest:chance)
  const atHorn=time===shotTime,hasTime=!atHorn&&!foul,offensive=!made&&hasTime&&rand()<orb
  const catchTime=source===j?0:.21,release=.4,arrive=.734
  const goal=short?lerp(a[j],rim,.46):a[j],madeBall=made?rim:[402,145]
  const jumper=short?'at the rim':points===3?'for three':'from midrange'
  const who=G.name(mine),shotReason=openShot?'There’s room to shoot.':'A defender closes in.'
  const stateAt=p=>{
   const u=P(p,catchTime,release),flight=clamp((p-release)/(arrive-release)),after=P(p,arrive,1)
   const z=a.map(x=>x.slice())
   z[j]=lerp(a[j],goal,u)
   z[guard]=lerp(a[guard],lerp(goal,rim,.4),P(p,0,.41)*(foul?1:openShot?.25:.94))
   if(foul)z[guard]=lerp(a[guard],[goal[0]+(goal[0]<412?25:-25),goal[1]-19],P(p,0,.405))
   if(!mine&&(!foul||helper!==guard)){
    const threat=s.ids[choice],to=a[threat]
    z[helper]=lerp(a[helper],[to[0]+(to[0]<412?40:-40),to[1]+32],P(p,0,.4))
   }
   z.forEach((v,k)=>{
    if(k!==j)z[k]=lerp(v,rim,Math.min(.17,Math.max(0,(Math.hypot(v[0]-412,v[1]-137)-145)/500))*P(p,.4,.82))
   })
   let rebound=[320,270],whoGets=guard
   if(!made){
    const gaps=(offensive?z.slice(0,5):z.slice(5)).map(v=>Math.hypot(v[0]-320,v[1]-270))
    whoGets=(offensive?0:5)+gaps.indexOf(Math.min(...gaps))
    rebound=lerp(z[whoGets],[320,270],.33)
    if(hasTime)z[whoGets]=lerp(z[whoGets],rebound,after)
   }
   return {u,flight,after,z,rebound,whoGets}
  }
  const scene=(c,p)=>{
   court(c)
   const {u,flight,after,z,rebound,whoGets}=stateAt(p)
   players(c,z,mine,p<catchTime?-1:p<.86?j:!made&&hasTime?whoGets:-1)
   if(foul&&p>.36){
    contact(c,z[guard],p-.36)
    if(p>.5)spot(c,z[guard],'FOUL',gold,z.concat([rim,[412,90]]))
   }
   if(atHorn&&p>=release){
    // Red backboard light marks the horn after the shooter lets go.
    c.save();c.globalAlpha=P(p,release,release+.085)
    G.rect(c,361,108,102,16,'#fa56344c',5)
    G.line(c,365,114,459,114,'#ff443c',4)
    G.rect(c,634,66,133,36,'#450f1b',6,'#ff8175',1.7)
    caption(c,'0:00',700,85,24,'#ffe6df');c.restore()
   }
   const a0=hand(a[source],1),releaseAt=[goal[0]+16,goal[1]-11]
   if(p<catchTime)rock(c,lerp(a0,hand(a[j]),p/catchTime),9+4*Math.sin(PI*p/catchTime),p*13)
   else if(p<release)rock(c,lerp(hand(a[j]),releaseAt,u),9,p*7)
   else if(p<arrive){
    let pt=lerp(releaseAt,madeBall,flight),lift=Math.sin(PI*flight)
    disk(c,pt[0]+21*lift,pt[1]+22*lift,9+lift*3,'#03203a46')
    const curve=t=>{let v=lerp(releaseAt,madeBall,t);return [v[0],v[1]-Math.sin(PI*t)*(short?22:65)]}
    for(let v=1;v<=5;v++){
     const u=flight-.019*v
     if(u>=0)disk(c,...curve(u),11-v*1.6,'#fff2bd90')
    }
    rock(c,curve(flight),9+(short?4:9)*lift,p*15)
   }else{
    const k=clamp((p-arrive)/(1-arrive))
    if(made){
     if(k<.32)rock(c,rim,9*(1-k*3),p*9)
     disk(c,...rim,11+48*Math.sqrt(k),null,'rgba(153,255,201,'+(1-k)+')',5*(1-k)+.1)
     for(let i=0;i<10;i++){
      const a=i*PI/5,d=19+50*P(k,0,.75),pt=m=>[412+Math.cos(a)*m,137+Math.sin(a)*m]
      path(c,[pt(d),pt(d+13)],'rgba(255,226,128,'+(1-k)+')',3)
     }
    }else{
     const b=lerp(madeBall,hasTime?hand(rebound):[320,199],after)
     rock(c,[b[0],b[1]-30*Math.sin(k*PI)],9+4*Math.sin(k*PI),p*20)
    }
    // Mark the basket or the player who actually secured the rebound.
    // Keep the lower third clear for the result and the next possession.
    if(k>.42){
     const col=made===mine?mint:gold
     G.rect(c,360,77,104,32,'#06172ef5',12)
     G.label(c,made?'+'+points+' PTS':foul?'FOUL':'MISS',412,94,18,col,'center',900)
     if(!made&&hasTime&&k>.91)spot(c,z[whoGets],offensive?'Kept it!':'Rebound',offensive?mine?mint:gold:col,z)
    }
   }
  }
  const result=who+' #'+shooter+(made?' scores '+points+'.':' misses.')
  G.animate({eventKind:foul?'shooting-foul':'shot',eventSide:foul?!mine:mine,kicker:callName,title:'#'+shooter+' '+jumper,body:who+' '+(j===source?'keep the ball with #'+shooter:'find #'+shooter)+' '+jumper+'. '+shotReason,duration:2.18,draw:scene,
   done(){
    const wasAhead=mine?us>them:them>us
    spend(shotTime)
    if(!foul||made){stat(mine).attempts++;fieldGoal(mine,j,points,made,source)}
    if(made){add(mine,points);stat(mine).goals++;if(points===3)stat(mine).threes++}
    const tied=us===them,nowAhead=mine?us>them:them>us,goAhead=made&&!wasAhead&&nowAhead
    const zero=time===0,last=zero&&finalPeriod()&&!tied,finalState=stateAt(1),k=finalState.whoGets
    const team=teamName(!mine),value=points===3?'THREE':'TWO'
    if(foul){
     const called=whistle(!mine,guard)
     const n=made?1:points,defender=roster(!mine,guard)
     const tag=foulDetail(called)
     const detail=(made?'Basket counts! ':'')+who+' #'+shooter+' gets '+n+' free throw'+plural(n)+'.'
     const text=team+' #'+defender+' fouls '+who+' #'+shooter+' on a '+points+'-point shot.'+(made?' Basket counts.':'')
     G.report(text);score('Shooting foul')
     return G.result({headline:made?'AND ONE!':'SHOOTING FOUL!',tag,detail,tone:mine?'good':'bad',duration:1.72},c=>scene(c,1),()=>foulStep(called,finalState.z,text,log=>stripe(mine,j,n,false,log,finalState.z)))
    }
    let headline=!made?(points===3?'MISSED THREE':short?'MISS AT THE RIM':'MISSED TWO')
     :last&&goAhead?'BUZZER BEATER!':tied?'GAME-TYING '+value+'!':goAhead?'GO-AHEAD '+value+'!':points===3?'THREE POINTER!':short?'IN AT THE RIM!':'TWO POINTS!'
    const tag=who.toUpperCase()+' #'+shooter+'  /  '+(made?'+'+points:points+' PT TRY')+'  /  '+(zero?'BUZZER':clock())
    const detail=tally()+(zero?hornLine():made?' '+team+' get the ball.':' '+boardText(mine,k))
    const tone=last?(us>them?'good':'bad'):made===mine?'good':'bad'
    const board=!made&&hasTime
    if(board){stat(k<5?mine:!mine)[k<5?'off':'def']++;boardCredit(mine,k)}
    const message=result+(board?' '+boardText(mine,k):'')
    G.report(message+hornLine())
    G.score(us,them,periodName()+'  •  '+clock(),zero?'Buzzer':who+' #'+shooter,made?who+' +'+points:'Missed shot')
    const cue=board&&k<5?boardCue(mine,k,'Missed '+value):{headline,tag,detail,tone,duration:zero?1.82:made?1.44:1.26}
    G.result(cue,c=>scene(c,1),()=>handoff(mine,finalState,scene,made?'basket':'board',points,message,shooter))
   }})
 }
 if(G.tactics?.preview)return G.tactics.grid((zone,coverage)=>{
  let points=0
  sets.forEach((s,i)=>{
   for(const open of [0,1,2]){
    points+=shotOdds(true,zone===1?2:insideLook(s,open),s,open,i,coverage).expected
   }
  })
  return points/9
 })
 opening()
})
})();

;
// volleyball
(function(){
'use strict';
register('volleyball', function(G,variant){
 const {marker,ball,arrow,line,circle,rect,label,mix,clamp,lerp,ease,rand,pick,blue,sky,gold,mint}=G;
 const vb=variant==='wvb', ink='#0c2545', white='#fff', Y=[198,320,442], dirs=['top','middle','bottom'];
 // Keep your team on the left of the overhead view between sets.
 // First serve alternates through four sets. The decider has a fresh draw.
 const openingServe=rand()<.5;
 let us=0,them=0,ours=0,theirs=0,setNo=1,results=[],ourServe=openingServe,exchanges=0;
 const target=()=>setNo===5?15:25;
 const tally=()=>us+them+1;
 const team=ours=>G.name(ours);
 const setScore=()=>ours+'–'+theirs;
 const atPoint=()=>Math.max(us,them)<target()-1||us===them?'':(us>them?ours:theirs)===2?'Match point':'Set point';
 const level=()=>us===them&&us>=target()-1;
 const reduced=!!G.reduced;
 // Preserve the six service-order slots even while the libero is on.
 // Opposite pairs are S/OPP, OH1/OH2 and MB1/MB2. The server is at 5
 // for the left team and 9 for the right team on the overhead court.
 const lineups=[G.lineup(true),G.lineup(false)], starters=lineups.map(line=>line.slice())
 const reserve=G.plan&&G.bench(true).find(p=>p.id===G.plan.reserveId)
 const order=[[3,4,1,2,5,0],[1,4,3,0,5,2]]
 let home,away,rotation,appeared
 const athlete=id=>lineups[+(id>=6)][id%6]
 const attempts=new Map(),setAttempts=new Map()
 const allFeatured=starters[0].filter(p=>p.workload===3).length===3
 const credit=(id,stats)=>{
  const p=athlete(id)
  if(stats.attacks&&p.workload===3){
   attempts.set(p,(attempts.get(p)||0)+stats.attacks)
   setAttempts.set(p,(setAttempts.get(p)||0)+stats.attacks)
  }
  G.stat(p,stats)
 }
 G.details.format='Best of five, 25 points, fifth set 15, win by two'
 G.details.sets=results
 function selectSix(start){
  if(start){
   setAttempts.clear()
   appeared=new Set()
   rotation=order.map(row=>row.slice())
  }
  lineups.forEach((six,i)=>{
   const players=starters[i].slice()
   if(!i&&reserve&&(setNo===2&&G.plan.direction!=='less'||setNo>=3&&G.plan.direction==='more')){
    const slot=players.findIndex(p=>p.id===G.plan.starterId)
    if(slot>=0&&players[slot].position===reserve.position&&players[slot].workload!==3&&
       !G.rotation?.some(r=>r.sub===reserve))players[slot]=reserve
   }
   // The reserve takes the same service-order slot from set two. The
   // libero, service and front-row restrictions continue to use that slot.
   if(!i)for(const {index,p,sub} of G.rotation||[]){
    if(setNo>=2||G.plan?.starterId===p.id&&G.plan.direction==='more'&&us+them>=24)players[index]=sub
   }
   const active=rotation[i].map((slot,k)=>{
    const serving=(ourServe===!i)&&k===(i?3:5)
    return players[slot>=4&&k>=3&&!serving?6:slot]
   })
   six.splice(0,six.length,...active)
  })
  home=lineups[0].map(p=>p.number);away=lineups[1].map(p=>p.number)
 }
 function startRally(id){
  lineups.forEach(line=>line.forEach(p=>{
   if(!appeared.has(p)){G.stat(p,{sets:1});appeared.add(p)}
  }))
  credit(id,{serves:1})
 }
 function setPlayer(ours,receiver){
  const off=ours?0:6,line=lineups[+!ours]
  const setter=line.findIndex(p=>p.position==='S')+off
  if(setter!==receiver)return setter
  return [off+3,off+4,off+5].find(k=>k!==receiver&&athlete(k).position==='OH')
 }
 // The opposite attacks from behind the 3 m line when the setter is in
 // the front row. A player who handled touch two cannot take touch three.
 function hitter(ours,lane){
  // After service the front row can switch lanes. Find the outside and
  // middle from this rotation. A back-row opposite attacks behind the line.
  if(G.tactics&&ours){
   const role=['OH','MB','OPP'][lane]
   return lineups[0].findIndex((p,i)=>p.position===role&&(i<3||lane===2))
  }
  const offset=ours?0:6,id=offset+lane
  if(athlete(id).position!=='S')return id
  return offset+lineups[+!ours].findIndex(p=>p.position==='OPP')
 }
 const setBy=[]
 function kill(ours,lane){
  credit(hitter(ours,lane),{kills:1})
  credit(setBy[+!ours],{assists:1})
 }
 const depth=[0,1,2], roster=()=>home.concat(away);
 const uBase=[[310,201],[327,304],[309,434],[169,219],[134,323],[172,424]];
 const vBase=[[514,202],[497,329],[515,436],[647,216],[697,317],[647,421]];
 const all=uBase.concat(vBase);
 const place=(a,edits)=>a.map((v,i)=>edits[i]||v);
 const near=(a,x,y)=>[a[0]+x,a[1]+y];
 function clubLabel(c,i,x,y,ink,align,max){
  c.save()
  c.font='900 21px Arial,sans-serif';c.textBaseline='middle';c.textAlign=align
  c.fillStyle=ink;c.fillText(G.name(!i).toUpperCase(),x,y,max)
  c.restore()
 }
 function court(c){
  function shade(x,y,u,v,...cols){
   let g=c.createLinearGradient(x,y,u,v);
   cols.forEach((k,i)=>g.addColorStop(i/(cols.length-1),k));return g
  }
  rect(c,0,0,824,640,shade(0,0,0,640,'#074a61','#08868b','#0ea1a0','#098187','#064659'));
  rect(c,0,0,824,640,shade(0,0,824,0,'#001e3250','#d7fff914','#001e3250'));
  for(let i=-40;i<88;i++)line(c,i*22,0,i*22-640,640,'#aff6e709',2);
  for(let i=0;i<2;i++){
   const x=i?414:70;
   rect(c,x,149,341,342,shade(x,149,x,491,'#f8ad68','#ffc385','#f8a35f'));
   rect(c,i?414:298,149,113,342,shade(0,149,0,491,'#f69154','#ffaa69','#f99151'));
   for(let j=0;j<27;j++)rect(c,x,149+13*j,341,1,'#af501513');
   rect(c,x,149,341,342,shade(x,0,x+341,0,'#47240711','#fff8df08','#ffeed813','#fff8de00','#8e300c13'));
  }
  c.save();c.lineCap='butt';rect(c,70,149,684,342,null,0,'#fffefa',3.8);
  for(let x of [298,526]){
   c.setLineDash([8,6]);line(c,x,111,x,146,'#ffffffaa',2.5);line(c,x,494,x,529,'#ffffffaa',2.5);c.setLineDash([]);
   line(c,x,149,x,491,white,3.4);
  }
  for(let y of [149,491]){
   line(c,55,y,63,y,white,3);line(c,761,y,769,y,white,3)
  }
  c.restore();
  for(let i of [0,1]){
   const x=i?616:208;
   clubLabel(c,i,x,113,'#d0fff6','center',148)
   // Three markers show the race to three sets, even in a long rally.
   for(let j=0;j<3;j++){
    const filled=j<(i?theirs:ours),tint=i?gold:sky;
    rect(c,(i?679:75)+j*19,106,14,14,filled?tint:'#07384b',3,filled?white:'#87c5cd',1.3);
   }
  }
  line(c,421,125,421,519,'#15263735',16);
  line(c,410,119,410,521,'#12304d',13);
  for(let y=122;y<520;y+=7)line(c,405,y,415,y,'#8faaba',1.1);
  line(c,408,120,408,521,'#fff',5);line(c,418,119,418,522,'#122543',1.2);
  for(let y of [117,523]){
   circle(c,415,y+5,16,'#0a274164'); circle(c,412,y,15,'#163b68','#092442',2);
   circle(c,412,y,12,'#194a7b','#81bee2',1.6);circle(c,412,y,6,'#072c53');
  }
  for(let y of [149,491]){
   line(c,394,y,426,y,'#182b40',6);
   for(let i=0;i<6;i++)line(c,395+i*5,y,400+i*5,y,i%2?white:'#df3348',3.6)
  }
 }
 function head(c,note,count,foot,color=gold){
  rect(c,0,0,824,75,'#071c32ca');
  rect(c,0,73,824,2,'#7ad8e05e');
  rect(c,18,20,172,35,'#0b4660',7);
  label(c,'SET '+setNo+'  /  RALLY '+count,104,38,16,'#bceeff','center',900);
  label(c,note,212,38,21,white,'left',800);
  const pressure=atPoint();
  label(c,pressure?pressure.toUpperCase():level()?'WIN BY 2':'TO '+target()+'   /   WIN BY 2',797,38,16,pressure||level()?gold:'#bceeff','right',900);
  rect(c,0,568,824,72,'#071c32bd');
  rect(c,0,568,824,2,'#7ad8e05e');
  label(c,foot,412,604,20,color,'center',800);
 }
 function arc(c,p,q,col=gold,width=4,tip=true){
  const d=Math.max(0.01,Math.hypot(q[1]-p[1],q[0]-p[0]));
  let a=lerp(p,q,Math.min(.25,16/d)), b=lerp(p,q,Math.max(.75,1-13/d));
  line(c,...a,...b,ink+'80',width+3);arrow(c,...a,...b,col,width,tip)
 }
 function ring(c,p,r=15,col=gold){
  circle(c,...p,r,'#05204227',ink+'c8',5);circle(c,...p,r,null,col,3);circle(c,...p,4,col);
 }
 function volley(c,p,h,spin){
  c.save();c.translate(p[0]+2+h*.28,p[1]+4);c.scale(1,.52);
  circle(c,0,0,11-h*.056,'#17183351');c.restore();
  ball(c,p[0],p[1]-h,'volleyball',11+h*.09,spin);
 }
 function drawTeam(c,pts,ids,who){
  for(let i=0;i<12;i++)marker(c,...pts[i],ids[i],i<6,19,i===who);
 }
 function top(role,closed=false){
  const detail=closed?'':atPoint()||(level()?'Win by 2':'');
  G.score(us,them,'Set '+setNo,'Sets '+setScore()+(detail?' · '+detail:''),role,ours,theirs,results)
 }
 // The same branch rates drive the visible forecasts and the sampled play.
 const pct=p=>(100*p).toFixed(1).replace(/\.0$/,'')+'%';
 // One instruction stays in force throughout a rally. Read only visible cues.
 function gamePlan(role,n,forecast){
  const best=choices=>choices.reduce((left,right)=>forecast(right).p>forecast(left).p?right:left);
  const cue=best(depth);
  // Cycle the assistant’s routes by set, rally and exchange.
  // Use only the displayed percentages, never the hidden serve or swing.
  const wide=(n+setNo+exchanges)%2;
  const [safe,press]={
   Recovery:[0,1],Serving:[2,n%3?cue:wide],Receiving:[2,cue],Defending:[2,wide],
   Setting:[0,(n+exchanges)%3===0?2:cue],Attacking:[(n+exchanges)%7<2?0:2,best([0,1])]
  }[role];
  const plans=[
   {name:'Keep it in play',desc:'Serve and receive down the middle. Cover tips, set high outside and favor soft shots.',index:safe},
   {name:'Apply pressure',desc:'Vary serve depth, read the server, block at the net and mix straight and diagonal hits.',index:press}
  ];
  if(role==='Recovery'){
   plans[0].name='Clear the net';plans[0].desc='Send a high free ball to the middle.'
   plans[1].name='Drive it deep';plans[1].desc='Try to pin them near the end line.'
  }
  const first=role==='Serving'||role==='Receiving',pressure=atPoint();
  const urgent=first&&pressure?pressure+'. '+(us>them?'Win this rally to take the ':'Win this rally to stay in the ')+(pressure==='Match point'?'match.':'set.'):'';
  const remaining=Math.max(1,target()-Math.max(us,them))+(2-Math.max(ours,theirs))*15
  return {plans,unit:'rally',key:'volleyball-'+setNo+'-'+n,half:'Set '+setNo,urgent,remaining,
   intro:'Best of five. '+team(openingServe)+' serve first at 0–0. Sets go to 25, the fifth to 15. Win by two.'}
 }
 function ask(role,kicker,title,body,pts,b,active,note,hint,metric,explanation,forecast,opts,previous,tactics,assistant){
  top(role);const ids=roster(),n=tally();
  const serving=role==='Serving'||role==='Receiving';
  if(serving){
   const pressure=atPoint();
   if(n===1){
    const context=setNo===1?'Best of five. ':setNo===5?'Deciding set. ':'Set '+setNo+'. ';
    body=context+team(ourServe)+' serve first. '+body;
    hint='First to '+target()+', win by two. '+(setNo===5?'This set decides the match.':'Win three sets to take the match.')
   }else if(pressure){
    hint=pressure+' for the '+team(us>them)+'. '+(us>them?'One point to win.':'Win this rally to stay alive.');
    body=pressure+' for the '+team(us>them)+'. '+body
   }else if(level())hint='Tied at '+us+'. A two-point lead wins the set.'
  }
  const grid={us:active<6,actorId:athlete(active).id}
  const player=i=>role==='Setting'?hitter(true,i):role==='Receiving'?[3,5,4][i]:
   role==='Defending'?opts[i][4]:active
  // Handoffs can feature a hitter only when that athlete is eligible
  // in this rotation. The student can always choose any legal lane.
  if(role==='Setting'&&(n+exchanges)%3!==0){
   // When the full trio shares the focus, balance the extra sets across
   // their eligible rotations. For one or two hitters, stop seeking extra
   // chances once they have a busy set and return to the ordinary offense.
   const targets=depth.filter(i=>{
    const p=athlete(player(i))
    const busy=(p.position==='OPP'?10:6)*(setNo===5?.6:1)
    return p.workload===3&&(allFeatured||(setAttempts.get(p)||0)<busy)
   })
   const count=i=>attempts.get(athlete(player(i)))||0
   if(targets.length)assistant=targets.reduce((a,b)=>count(a)<=count(b)?a:b)
  }
  G.turn({grid,tactics,assistant,...(previous?{change:serviceMove(previous,pts,b,ids,active,n)}:{}),coach:gamePlan(role,n,forecast),kicker,title,body,metric,note:explanation,choices:opts.map(([name,desc,route,run],i)=>({name,desc,run,playerId:athlete(player(i)).id,...forecast(i),icon(c){
   const xy=([x,y])=>[4+x*.082,1+y*.09];
   rect(c,9,13,58,32,'#33759d44',1,'#7da9c6',1.4);
   line(c,38,9,38,49,'#adcadd',2);
   for(let [from,to,col] of route){
    const x=xy(from),y=xy(to);
    line(c,...x,...y,col||gold,2.5);
    circle(c,...x,3.4,sky,ink,1);circle(c,...y,3.2,col||gold,ink,1);
   }
  }})),draw(c,h,t){
   court(c);
   const opt=opts[h];
   if(opt)for(let [x,y,col] of opt[2]){
    arc(c,x,y,col);ring(c,y,14+Math.sin(t*4)*2,col)
   }
   if(serving)serverTag(c,pts[active],ids[active],active===5);
   // Highlight visible blockers only. Their actual jump and the shot are unresolved.
   if(!opt&&(role==='Attacking'||role==='Setting')){
    const close=role==='Attacking',color='#5acaff';
    for(let i=6;i<9;i++){
     if(!(close?pts[i][0]<460:pts[i][0]>520))continue;
     const [x,y]=pts[i];
     circle(c,x,y,26,null,ink,5);circle(c,x,y,26,null,color,3)
    }
   }
   drawTeam(c,pts,ids,active);
   volley(c,b,3+Math.sin(t*4)*1.6,t*.4);
   const read=role==='Setting'?'Blue ring • blocker off the net':role==='Attacking'?'Blue • active block':note;
   head(c,opt?note:read,n,opt?opt[0]:hint,opt?gold:'#e1f4fb')
  }})
 }
 // Every trajectory ends at the exact contact carried into the next call.
 function fly(kicker,title,body,start,b,beats,next){
  const ids=roster(),n=tally(),duration=beats.reduce((s,d)=>s+d[0],0);
  const last=beats[beats.length-1];
  G.animate({eventKind:beats.eventKind,eventSide:beats.eventSide,kicker,title,body,duration,draw(c,p){
   let t=p*duration,i=0;
   while(i+1<beats.length&&t>beats[i][0]){t-=beats[i][0];i++}
   const [d,end,to,height,step,focus]=beats[i],before=i===0?start:beats[i-1][1],from=i===0?b:beats[i-1][2];
   const phase=clamp(t/d),pt=lerp(from,to,phase),lift=Math.sin(Math.PI*phase)*height;
   court(c);
   for(let j=0;j<12;j++){
    const x=before[j],y=end[j];
    if(Math.hypot(x[0]-y[0],x[1]-y[1])>50)line(c,...x,...lerp(x,y,ease(phase)),'#23334523',7)
   }
   drawTeam(c,end.map((a,j)=>lerp(before[j],a,ease(phase))),ids,focus);
   for(let k=6;k>=1;k--){
    const f=Math.max(0,phase-k*.025/d),v=lerp(from,to,f);
    circle(c,v[0],v[1]-Math.sin(f*Math.PI)*height-3,10-k,'rgba(255,249,193,'+(.72-.11*k)+')')
   }
   volley(c,pt,lift+3,p*duration*12);
   if(phase>.82&&height)circle(c,...to,12+(phase-.82)*82,null,'#ffffffbd',2);
   faultMark(c,beats.flag,i,phase);head(c,kicker,n,step);
  },done(){next(last[1],last[2])}})
 }
 const rotate=(a,us)=> (us?[3,0,1,4,5,2]:[1,2,5,0,3,4]).map(i=>a[i]);
 function serverTag(c,pos,number,ours){
  const x=ours?72:752,y=ours?366:271;
  line(c,x,y,...pos,ink,5);
  line(c,x,y,...pos,gold,2);
  rect(c,x-60,y-16,120,32,ink,9,gold,1.8);
  label(c,'#'+number+' SERVES',x,y+1,16,gold,'center',900)
 }
 function serviceMove(previous,pts,b,ids,active,n){
  const ours=active===5,changed=previous.changed,newSet=!!previous.newSet;
  // Track jersey numbers within each team, even when both teams use the same number.
  // Use the rotation path of each slot, including a middle entering for a
  // libero. Equal numbers on the two teams never cross the center line.
  const start=ids.map((id,i)=>changed&&(i<6)===ours?
   (ours?[3,0,1,4,5,2]:[7,8,11,6,9,10])[i%6]:i)
  return {type:'serve',ours,changed,server:ids[active],newSet,set:setNo,point:atPoint(),rally:n,draw(c,p){
   court(c);
   const reset=ease(p/.27),turn=ease((p-.27)/.44),ready=ease((p-.71)/.21);
   const players=pts.map((target,i)=>{
    const origin=start[i],from=previous.pts[origin];
    if(newSet){
     // Two compact team huddles open out into the new receiving formation.
     const a=(i%6)*Math.PI/3+Math.PI/6,center=[i<6?222:602,306];
     return lerp(near(center,Math.cos(a)*51,Math.sin(a)*51),target,ease((p-.05)/.76))
    }
    if(!changed||(i<6)!==ours)return lerp(from,target,ease(p/.62));
    // Regroup at the old positions, rotate one place clockwise, then take the service line.
    const a=all[origin],z=all[i];
    if(p<.27)return lerp(from,a,reset);
    if(p>.71)return lerp(z,target,ready);
    const pos=lerp(a,z,turn);
    const bend=Math.sin(Math.PI*turn)*.095;
    return near(pos,(z[1]-a[1])*bend,(a[0]-z[0])*bend)
   });
   if(changed&&p>.13&&p<.76){
    c.save();c.globalAlpha*=.78*ease((p-.13)/.15)*ease((.76-p)/.19);
    for(let i=ours?0:6;i<(ours?6:12);i++){
     const a=all[start[i]],z=all[i];
     arrow(c,...lerp(a,z,.18),...lerp(a,z,.79),ink,3.6);
    }
    c.restore()
   }
   const flight=ease((p-(changed?.34:.16))/.58);
   const reveal=ease((p-(changed?.79:.59))/.15);
   if(reveal){
    c.save();c.globalAlpha*=reveal;
    serverTag(c,players[active],ids[active],ours);
    c.restore()
   }
   if(p>.1){
    const pulse=ease((p-.1)/.75);
    c.save();c.globalAlpha*=Math.sin(Math.PI*pulse);
    circle(c,...players[active],29+pulse*11,null,white,3);
    c.restore()
   }
   drawTeam(c,players,ids,p>.1?active:-1);
   volley(c,lerp(newSet?[412,163]:previous.b,b,flight),3*flight+47*Math.sin(Math.PI*flight),2*Math.PI*flight)
   if(newSet){
    const title=(setNo===5?'DECIDING SET':'SET '+setNo)+'   /   FIRST TO '+target()+'   /   WIN BY 2';
    rect(c,0,0,824,72,'#061d34ee');
    label(c,title,412,37,24,gold,'center',900)
   }
  }}
 }
 // Set-by-set lines appear on the winning rally, then remain at full time.
 function scorecard(freeze,win,final,nextServe){
  const winner=team(win),hue=win?sky:gold;
  const heading=final?winner+' win '+Math.max(ours,theirs)+'–'+Math.min(ours,theirs):winner+' win set '+setNo;
  const status=ours===theirs?'Match tied '+setScore():team(ours>theirs)+' lead '+Math.max(ours,theirs)+'–'+Math.min(ours,theirs);
  const nextSet=setNo===4?'Deciding set to 15':'Set '+(setNo+1)+' to 25';
  const foot=final?'Best of five   /   Final score in sets':nextSet+'   •   '+team(nextServe)+' serve first';
  const summary=final?'Set scores, '+G.name(true)+' first. '+results.map(pair=>pair.join('–')).join(', ')+'.':status+' in sets. '+foot+'.';
  function draw(c,p){
   freeze(c,1);
   const t=reduced?1:p,enter=1-(1-clamp(t/.32))**3;
   c.save();c.globalAlpha*=enter;
   rect(c,0,0,824,640,'#00162ade');
   c.translate(0,(1-enter)*100);
   const slide=ease(t/.55);
   line(c,412-282*slide,87,412+282*slide,87,hue,3);
   rect(c,289,65,246,44,'#082136',8);
   label(c,final?'MATCH COMPLETE':'END OF SET '+setNo,412,88,20,hue,'center',900);
   c.save();c.translate(412,166);c.transform(1,0,-.07,1,0,0);c.fillStyle=white;
   c.font='68px Impact, "Arial Black", sans-serif';c.textAlign='center';c.textBaseline='middle';
   c.fillText(heading.toUpperCase(),0,0,731);c.restore();
   const base=243;
   rect(c,41,base,742,205,'#071b31f7',13,'#8fb7ce85',1.5);
   rect(c,48,base+53+76*(win?0:1),728,68,win?'#10385a':'#382965',8);
   rect(c,49,base+59+76*(win?0:1),5,56,hue,2);
   label(c,'TEAM',123,base+28,17,'#b2c9d8','left',900);
   for(let j=0;j<5;j++){
    const x=309+j*79,pair=results[j],current=j===results.length-1;
    label(c,'S'+(j+1),x,base+28,18,current?hue:'#b2c9d8','center',900);
    for(let i=0;i<2;i++){
     const y=base+87+i*76,winner=pair&&pair[i]>pair[1-i],show=current?ease((t-.17)/.24):1;
     c.save();c.globalAlpha*=show;
     if(winner)rect(c,x-29,y-23,58,46,i?'#513d18':'#115473',6,i?gold:sky,1.5);
     label(c,pair?pair[i]:'–',x,y+1,27,winner?white:pair?'#b6c8df':'#506380','center',900);c.restore()
    }
   }
   line(c,672,base+11,672,base+193,'#7f9ebc80',2);
   label(c,'SETS',724,base+28,17,mint,'center',900);
   for(let i=0;i<2;i++){
    const y=base+87+i*76;
    G.crest(c,!i,88,y,54);
    clubLabel(c,i,123,y+1,white,'left',142)
    const a=(!i)===win?ease((t-.3)/.24):1;
    c.save();c.globalAlpha*=a;label(c,i?theirs:ours,724,y+1,38+8*Math.sin(Math.PI*a),mint,'center',900);c.restore()
   }
   c.globalAlpha*=ease((t-.35)/.23);
   if(!final)label(c,status.toUpperCase()+' IN SETS',412,495,24,white,'center',900);
   label(c,foot,412,final?510:543,23,final?mint:hue,'center',800);
   c.restore()
  }
  const intro=final?'Match complete':'End of set '+setNo;
  G.animate({eventKind:final?'match-end':'set-end',eventSide:win,kicker:intro,title:heading,body:summary,duration:final?1.9:2.68,breakCard:true,draw,done(){
   if(final){
    G.score(ours,theirs,'Final','Sets won','Final',ours,theirs,results);
    return G.end({kicker:'Final  /  Best of five',title:heading,body:summary,draw:c=>draw(c,1)})
   }
   if(G.tactics&&setNo===2)G.tactics.pause=true;
   us=them=exchanges=0;setNo++;
   ourServe=nextServe;selectSix(true)
   serve({newSet:true,pts:all,b:[412,163],ids:roster(),changed:false})
  }})
 }
 function point(win,reason,headline,landing='IN'){
  return (pts,b)=>{
   const ids=roster();if(win)us++;else them++;
   const end=Math.max(us,them)>=target()&&Math.abs(us-them)>=2;
   if(end){
    results=results.concat([[us,them]]);
    G.details.sets=results
    if(win)ours++;else theirs++
   }
   const final=ours===3||theirs===3,title=team(win)+' point',color=win?mint:'#ffab8a';
   const result=final?team(win)+' win the match.':end?team(win)+' win set '+setNo+'.':'';
   G.report?.(title+'. '+reason+' Set '+setNo+', '+us+'–'+them+'.'+(end?' '+result:''));
   const situation=final?'MATCH':end?'SET '+setNo+' WON':atPoint()||(us===them?'TIED':'SET '+setNo);
   const cue={headline,tag:G.name(true).toUpperCase()+' '+us+'   '+G.name(false).toUpperCase()+' '+them+'  /  '+situation,
    detail:title+'. '+reason,next:end?result:'',tone:win?'good':'bad',top:b[1]>415,duration:end?1.76:1.34};
   function freeze(c,p=1){
    court(c);
    const [x,y]=b,expand=ease(p/.45),pop=ease(p/.19);
    // Match the line call to the actual landing spot, even on a net fault.
    const edge=landing==='NET'?412:x<412?70:754;
    if(landing!=='IN'||Math.abs(x-edge)<70){
     const mid=Math.max(185,Math.min(455,y));
     line(c,edge,mid-36,edge,mid+36,ink,8);
     line(c,edge,mid-36,edge,mid+36,color,4)
    }
    drawTeam(c,pts,ids,-1);
    c.save();c.globalAlpha=1-expand;
    circle(c,x,y,20+expand*53,null,color,4);c.restore();
    ring(c,b,24,color);volley(c,b,0,0);
    const width=landing==='IN'?48:66;
    for(const [dx,dy] of [[0,-52],[0,52],[-72,0],[72,0],[-56,-48],[-56,48],[56,-48],[56,48]]){
     const X=x+dx,Y=y+dy;
     if(X<width/2+4||X>820-width/2||Y<(cue.top?208:98)||Y>(cue.top?548:434))continue;
     if(pts.some(([u,v])=>Math.abs(u-X)<width/2+21&&Math.abs(v-Y)<36))continue;
     c.save();c.globalAlpha=pop;
     line(c,...lerp(b,[X,Y],25/Math.hypot(dx,dy)),X,Y,ink,3);
     rect(c,X-width/2,Y-15,width,30,ink,6,color,2);
     label(c,landing,X,Y+1,17,color,'center',900);c.restore();break
    }
   }
   top(end?'Set over':win?'Our point':'Their point',end);
   G.result(cue,freeze,()=>{
    if(end){
     const nextServe=final?null:setNo===4?rand()<.5:setNo%2?!openingServe:openingServe;
     scorecard(freeze,win,final,nextServe)
    }else{
     const previous={pts,b,ids,changed:ourServe!==win};
     if(previous.changed){
      rotation[+!win]=rotate(rotation[+!win],win)
     }
     ourServe=win;exchanges=0;selectSix(false);serve(previous);
    }
   });
  }
 }
 const setBall=[316,359], setter=[291,377], vs=[508,271];
 const attacker=(i,ours)=>[hitter(ours,i)%6>=3?(ours?265:559):(ours?368:456),Y[i]];
 const toss=(i,ours)=>near(attacker(i,ours),ours?22:-22,-7);
 const attackRoute=(i,j,ours)=>{ // sideline, angle or tip
  let y=i===1?(j?412:320):j?Y[2-i]:Y[i];
  const x=ours?1:-1;
  return j===2?[412+x*116,i===1?320:mix(Y[i],320,.39)]:[412+x*(j?250:290),y+Math.sign(y-320)*22];
 };
 // Shared rates on both ends of the court. A bad first touch stays
 // playable, so the next decision can be a recovery instead of a set.
 const limit=(v,lo,hi)=>Math.max(lo,Math.min(hi,v))
 const form=(id,k)=>athlete(id).form?.[k]||0
 const serveErrors=(i,id)=>[.068,.125,.012][i]*limit(1+(G.rate(athlete(id),'serviceErrors','sets',.33,35)-.33)*1.8,.55,1.5)*(1-.34*form(id,0))
 function aceChance(base,server,receiver){
  const pressure=G.rate(athlete(server),'aces','sets',.25,35)-.25
  const coverage=G.rate(athlete(receiver),'receptionErrors','receptions',.075,60)-.075
  return clamp(base*limit(1+pressure*1.4+coverage*4.5,.44,1.65)*(1+.34*form(server,1)-.31*form(receiver,2)))
 }
 function reception(id,miss){
  credit(id,miss?{receptions:1,receptionErrors:1}:{receptions:1})
  if(miss)credit(id<6?9:5,{aces:1})
 }
 const serveExtras=i=>[.003,i===1?.009:.004]
 const passLoss=quality=>clamp(.070-quality*.28)
 function miscSet(i,quality,id){
  const p=athlete(id)
  const control=p.position==='S'?(G.rate(p,'assists','sets',9,35)-9)*.005:-.016
  return limit([.018,.039,.045][i]-quality*.058-control-.022*form(id,3),.004,.15)
 }
 const secondTouch=.005
 function blockOdds(base,id){
  return clamp(base*limit(1+(G.rate(athlete(id),'blocks','sets',.45,32)-.45)*.62,.68,1.42)*(1+.29*form(id,5)))
 }
 function killOdds(base,id,receiver){
  const attack=G.rate(athlete(id),'kills','attacks',.385,75)-.385
  const dig=G.rate(athlete(receiver),'digs','sets',2,40)-2
  const setter=setBy[+(id>=6)]
  const lift=.042*form(id,4)-.024*form(receiver,2)+(Number.isInteger(setter)?.03*form(setter,3):0)
  return clamp(base+limit(attack*.86,-.1,.1)-limit(dig*.027,-.04,.075)+lift)
 }
 const scrambleRates=[.974,.906,.83]
 // Outcomes are disjoint. A block that brushes a fingertip on its way
 // out is worth a point to the hitter. A clean stuff scores for the block.
 function contactRisk(lane,closing,id){
  const penalty=G.rate(athlete(id),'attackErrors','attacks',.16,70)-.16
  const err=[.083,.065,.017][lane]*limit(1+penalty*4,.62,1.45)*(1-.28*form(id,4)),touch=closing?.012:.003,tool=lane===2?0:closing?.047:.019
  return {err,touch,tool,play:1-err-touch-tool}
 }
 function tagBeat(beats,kind,ours,mark,at,from=beats.length-1){
  beats.eventKind=kind;beats.eventSide=ours;beats.flag={mark,at,from}
 }
 function faultMark(c,flag,index,t){
  if(!flag||index<flag.from||index>flag.from+1)return
  const q=index===flag.from?ease((t-.12)/.56):1
  if(!q)return
  const [x,y]=flag.at,k=flag.mark
  c.save();c.globalAlpha=q
  const X=Math.min(706,Math.max(118,x)),Y=y>380?y-77:y+75
  line(c,x,y,X,Y,'#061d32',5);line(c,x,y,X,Y,gold,2)
  circle(c,x,y,27+14*(1-q),null,'#071c31',6);circle(c,x,y,27+14*(1-q),null,gold,3)
  rect(c,X-101,Y-16,202,32,'#061932f8',6,gold,1.5)
  label(c,k,X,Y+1,16,gold,'center',900);c.restore()
 }
 function serviceFault(name,pts,b,ours,id,j,kind){
  const side=ours?1:-1,rotation=kind==='rotation',base=ours?0:6
  credit(id,{serviceErrors:1,[rotation?'rotationFaults':'footFaults']:1})
  const x=ours?70:754,spot=[x,pts[id][1]],front=base+1,back=base+4
  const changed=rotation?place(pts,{[front]:[ours?246:578,344],[back]:[ours?315:509,300]}):place(pts,{[id]:spot})
  const at=rotation?changed[back]:spot,body=team(ours)+(rotation?' line up out of rotation.':' step on the end line at contact.')
  const beats=[[.58,changed,[b[0],b[1]-17],24,'Watch the lineup and the end line',id],[.72,changed,[x+side*98,spot[1]-27],14,rotation?'Back row is ahead of the front row':'Foot on the line',id]]
  tagBeat(beats,kind,ours,rotation?'OUT OF POSITION':'ON THE LINE',at)
  fly(name,rotation?'Rotation fault':'Foot fault',body,pts,b,beats,point(!ours,body,rotation?'ROTATION FAULT':'FOOT FAULT','FAULT'))
 }
 function serveMistake(name,pts,b,ours,id,j){
  credit(id,{serviceErrors:1})
  const net=j===0,dir=ours?1:-1,target=net?[412-6*dir,326]:[412+380*dir,j===1?(ours?462:178):320]
  const release=place(pts,{[id]:[ours?107:717,pts[id][1]]})
  const beats=[[.32,pts,[b[0],b[1]-25],19,'Ball up',id],[net?.78:1.25,release,target,net?26:39,net?'Serve catches the tape':'Beyond the end line',id]]
  if(net)beats.push([.41,release,[412-55*dir,332],8,'Back on the server’s side',id])
  tagBeat(beats,net?'serve-net':'serve-long',ours,net?'NET':'LONG',target,1)
  fly(name,'Serve in flight','Follow the serve past the front row.',pts,b,beats,point(!ours,team(ours)+(net?' serve into the net.':' serve long.'),'SERVICE ERROR',net?'NET':'OUT'))
 }
 // All recovery paths finish at a legal first touch on the opposite
 // side. A forced free ball is handled before another set can go wrong.
 function returnBall(beats,pts,ours,from,high=true){
  const id=ours?10:4,target=ours?[643,312]:[181,328]
  const moved=place(all,{[id]:near(target,ours?18:-18,14)})
  beats.push([high?1.28:.78,moved,target,high?67:28,high?'Free ball over the net':'The pass crosses the net',id])
  exchanges++
  return ours?theirPass(beats,moved,-.055,id,true):ourPass(beats,moved,id,.07,false,true)
 }
 function rescue(ours,pts,b,id,beat){
  const choices=['High free ball','Aim for the line','Send it short'],a=ours?1:-1
  const target=i=>[[412+a*199,318],[412+a*315,442],[412+a*70,231]][i]
  function act(i){
   const receiver=ours?10:4,dest=target(i),lost=rand()>=scrambleRates[i]
   const end=place(all,{[receiver]:near(dest,a*20,16)})
   const beats=[[.26,pts,b,8,'Third touch  /  Get it across',id]]
   if(lost){
    if(i===1){
     credit(id,{attacks:1,attackErrors:1})
     const pt=[412+a*376,449]
     beats.push([1.04,end,pt,33,'The ball drifts long',receiver])
     tagBeat(beats,'free-long',ours,'OUT',pt)
     return fly(choices[i],'Emergency return','Watch the back line.',pts,b,beats,point(!ours,team(ours)+' send the free ball long.','FREE BALL OUT','OUT'))
    }
    const miss=[412-a*52,268],extra=ours?1:7
    credit(extra,{ballHandlingErrors:1})
    const stumble=place(pts,{[extra]:[412-a*69,288]})
    beats.push([.62,pts,[412-a*9,255],27,'Third touch into the tape',id],[.44,stumble,miss,14,'A teammate tries to help',extra],[.55,stumble,[412-a*117,299],36,'Touch four  /  Whistle',extra])
    tagBeat(beats,'four-touches',ours,'4TH TOUCH',miss)
    return fly(choices[i],'Scramble','Count the touches after the pass.',pts,b,beats,point(!ours,team(ours)+' use a fourth touch.','FOUR TOUCHES','FAULT'))
   }
   beats.push([i===2?.89:1.29,end,dest,[76,43,35][i],'A free ball clears the net',receiver])
   tagBeat(beats,'free-ball',ours,'FREE BALL',[412,286],1)
   exchanges++
   const done=ours?theirPass(beats,end,[-.09,.035,.066][i],receiver,true):ourPass(beats,end,receiver,[.09,-.035,-.066][i],false,true)
   fly(choices[i],'Free ball',team(ours)+' send the ball over on the last touch.',pts,b,beats,done)
  }
  if(!ours)return act(pick([0,0,1,2]))
  ask('Recovery',G.name(true)+'  /  Last touch','Get it over',beat+' #'+home[id]+' has the last touch. A high return gives the '+G.name(false)+' time to set.',
   pts,b,id,'Emergency return','Last touch  /  Clear the net',
   'Chance to keep it live','Avoid a fourth contact or a ball out. A difficult return gives them less time to organize.',
   i=>({p:scrambleRates[i],detail:pct(1-scrambleRates[i])+(i===1?' long':' fourth touch')}),
   choices.map((name,i)=>[name,['Clear the net and regroup.','Drive deep to rush their pass.','Drop it behind the blockers.'][i],[[b,target(i)]],()=>act(i)]))
 }
 function trouble(beats,pts,ours,id,kind){
  const off=ours?0:6,side=ours?1:-1,third=off+(id===off+2?0:2)
  if(kind==='overpass'){
   const at=[412,298],stage=beats.length
   const end=returnBall(beats,pts,ours,id,false)
   tagBeat(beats,kind,ours,'OVERPASS',at,stage)
   return (p,v)=>{
    end(p,v)
    const text=team(ours)+' send the first pass over the net. '+team(!ours)+' can attack.'
    G.report(text);G.note({headline:'OVERPASS!',tag:team(ours)+' / FIRST TOUCH',detail:text,tone:ours?'bad':'good'})
   }
  }
  const badSet=kind==='bad-set'
  const at=badSet?[412-side*205,439]:[412-side*268,169]
  const helper=off+(id===off+3?4:3)
  const assist=place(pts,{[helper]:near(at,-side*16,17)})
  const point3=badSet?at:[412-side*136,418]
  const moved=place(badSet?pts:assist,{[third]:near(point3,-side*18,17)})
  if(badSet){
   beats.push([1.1,moved,at,53,'Set drifts behind the hitter',third])
  }else{
   beats.push([.85,assist,at,38,'First touch drifts away',helper],[.94,moved,point3,48,'A teammate chases it down',third])
  }
  const headline=badSet?'BAD SET':'POOR PASS',msg=team(ours)+(badSet?' miss the hitter.':' scramble to save the pass.')
  tagBeat(beats,kind,ours,headline,at,beats.length-(badSet?1:2))
  return (end,v)=>{
   const note=msg+' Only one touch left.'
   G.report(note)
   G.result({headline,detail:note,tag:team(ours)+'  /  Third touch next',tone:ours?'bad':'good',duration:1.19,top:true},c=>{
    court(c);drawTeam(c,end,roster(),third);volley(c,v,3,0)
   },()=>rescue(ours,end,v,third,msg))
  }
 }
 function twice(beats,pts,at,ours,id){
  credit(id,{ballHandlingErrors:1})
  const x=ours?1:-1,ball2=near(at,31*x,-20),recover=place(pts,{[id]:near(ball2,-x*12,19)})
  beats.push([.47,recover,ball2,29,'The setter pops it up',id],[.65,recover,near(ball2,45*x,33),21,'Same player touches it again',id])
  tagBeat(beats,'double-touch',ours,'DOUBLE CONTACT',ball2)
  return point(!ours,team(ours)+' #'+roster()[id]+' takes two straight touches.','DOUBLE CONTACT','FAULT')
 }
 function attackFault(beats,pts,ours,lane,a,kind){
  const side=ours?1:-1,attacker=hitter(ours,a),blocker=(ours?6:0)+a,y=Y[a],pos=[412+side*12,y]
  const extended=place(pts,{[blocker]:[412+side*(kind==='net-touch'?5:21),y]})
  if(kind==='attack-error'){
   const net=lane===2,at=net?[412-side*6,y]:[412+side*379,lane?428:208]
   credit(attacker,{attackErrors:1})
   beats.push([net?.53:1.03,pts,at,net?25:28,net?'The tip clips the tape':'Too much power',attacker])
   if(net)beats.push([.36,pts,[412-side*55,y+36],9,'Back off the net',attacker])
   tagBeat(beats,net?'attack-net':'attack-long',ours,net?'NET':'LONG',at,net?beats.length-2:beats.length-1)
   return point(!ours,team(ours)+(net?' tip into the net.':' hit beyond the end line.'),net?'INTO THE NET':'HIT OUT',net?'NET':'OUT')
  }
  beats.push([.38,extended,pos,11,'Hands above the net',blocker])
  if(kind==='net-touch'){
   credit(blocker,{netViolations:1})
   beats.push([.64,extended,near(pos,side*128,43),26,'Blocker touches the net',blocker])
   tagBeat(beats,kind,!ours,'NET CONTACT',[412,y])
   return point(ours,team(!ours)+' #'+roster()[blocker]+' touches the net.','NET VIOLATION','FAULT')
  }
  kill(ours,a)
  const out=[412+side*206,y<320?110:529]
  beats.push([.82,extended,out,27,'Ball glances off the block and out',blocker])
  tagBeat(beats,kind,!ours,'LAST TOUCH',pos)
  return point(ours,'The ball went out off the '+team(!ours)+' block.','TOUCH OUT!','OUT')
 }
 function serve(previous){
  if(!ourServe)return receive(previous);
  const weak=pick([0,1]),pts=place(all,{5:[36,440],6:weak?[498,208]:[530,190],9:weak?[643,238]:[702,229],11:weak?[600,399]:[691,417]});
  const b=[53,416],targets=[[551,267],[725,463],[651,318]];
  const serveRates=i=>({fault:serveErrors(i,5)+serveExtras(i)[0]+serveExtras(i)[1],
   miss:aceChance(i===2?.032:i===weak?[.106,.145][i]:.072,5,[9,11,10][i])});
  ask('Serving','Our serve  /  #'+home[5],'Place the serve',
   (weak?'Their bottom receiver is playing up. There’s room behind #'+away[5]+'.':'Their top receiver is deep. Look for open floor in front of #'+away[3]+'.'),
   pts,b,5,G.name(true)+' serve','Pick a target for #'+home[5]+' to serve.',
   'Chance of an ace','Here an ace lands untouched and wins the point. A missed serve gives the '+G.name(false)+' a point.',
   i=>{
    const {fault,miss}=serveRates(i),p=(1-fault)*miss;
    return {p,detail:pct(fault)+' error · '+pct(1-p-fault)+' returned'}
   },
   ['Short float','Deep corner','Safe middle'].map((name,i)=>[name,[
    'Drop it short. A low serve can hit the net.',
    'Drive it past the defense. It could sail long.',
    'Keep it in, but give them time to set up.'
   ][i],[[b,targets[i]]],()=>{
    startRally(5)
    const rates=serveRates(i),q=rand(),[rotation,foot]=serveExtras(i)
    if(q<rotation+foot)return serviceFault(name,pts,b,true,5,i,q<rotation?'rotation':'foot-fault')
    if(q<rates.fault)return serveMistake(name,pts,b,true,5,i)
    const miss=rand()<rates.miss;
    const rec=[9,11,10][i],target=targets[i],rpos=near(target,21,i===0?-9:15);
    reception(rec,miss)
    const moved=place(all,{5:[115,427],[rec]:miss?lerp(pts[rec],rpos,.34):rpos,7:[475,341]});
    const beats=[[.22,pts,[54,389],12,'Ball up',5],[i===1?1.08:1.3,moved,target,i===0?28:39,'Serve across the net',rec]]
    beats.eventKind=miss?'ace':'serve';beats.eventSide=true
    const done=miss?point(true,i===1?'The serve lands inside the back line.':'The serve hits the floor untouched.','ACE!'):theirPass(beats,moved,i===weak?.052:i===2?-.025:0,rec)
    const start=()=>fly(name,'Serve in flight','Watch the first touch and where the '+G.name(false)+' set the ball.',pts,b,beats,done)
    start()
   }]),previous
  )
 }
 function receive(previous){
  const pts=place(all,{9:[790,205],3:[172,200],4:[178,316],5:[167,432]});
  const b=[770,183],lean=pick([0,1]),loc=[[269,250],[93,438],[161,316]];
  const fronts=[[3,[248,241]],[5,[103,444]],[4,[155,322]]];
  const serveCue=.5,failRate=(i,lane)=>aceChance(i===lane?.048:i===2?.087:.137,9,[3,5,4][lane]);
  ask('Receiving',G.name(false)+' serve  /  #'+away[3],'Read the server',
   lean?'The server is winding up for power. Watch for a deep serve.':'A short approach hints at a soft serve just over the net.',
   pts,b,9,G.name(false)+' serve','Position your receivers before the serve.',
   'Chance of a usable pass','A serve that misses costs them a point. A poor pass can still be saved, but it takes you out of the normal set. The server follows the cue '+pct(serveCue)+' of the time.',
   i=>{
    let usable=0,ace=0,err=0
    for(const j of depth){
     const match=j===lean?serveCue:(1-serveCue)/2,correct=i===j
     const [rot,foot]=serveExtras(j),risk=rot+foot+serveErrors(j,9),miss=failRate(i,j)
     err+=match*risk;ace+=match*(1-risk)*miss
     usable+=match*(1-risk)*(1-miss)*(1-passLoss(correct?.046:i===2?0:-.058))
    }
    return {p:usable,detail:pct(err)+' '+G.name(false)+' error · '+pct(ace)+' ace · '+pct(1-err-ace-usable)+' scramble or overpass'}
   },
   ['Step forward','Drop back','Hold the middle'].map((name,i)=>[name,[
    'Cover a soft serve. Leave the back line open.',
    'Cover the deep corners. Short balls are harder.',
    'Stay balanced. Harder to reach either edge.'
   ][i],[[pts[fronts[i][0]],fronts[i][1]]],()=>{
    startRally(9)
    const lane=rand()<serveCue?lean:pick([1-lean,2]),id=[3,5,4][lane],target=loc[lane],correct=lane===i;
    const q=rand(),[rot,foot]=serveExtras(lane)
    if(q<rot+foot)return serviceFault(name,pts,b,false,9,lane,q<rot?'rotation':'foot-fault')
    if(q<rot+foot+serveErrors(lane,9))return serveMistake(name,pts,b,false,9,lane)
    const miss=rand()<failRate(i,lane),served=place(pts,{[fronts[i][0]]:fronts[i][1],9:[770,211]});
    reception(id,miss)
    const contact=place(all,{9:[702,216],[id]:miss?lerp(served[id],target,.45):near(target,-17,16)});
    const beats=[[.42,served,[763,197],17,'Receivers shift',fronts[i][0]],[1.15,contact,target,39,['Short serve','Deep serve','Serve down the middle'][lane],id]];
    beats.eventKind=miss?'ace':'serve';beats.eventSide=false
    const done=miss?point(false,'The serve finds a gap in the back row.',G.name(false).toUpperCase()+' ACE'):ourPass(beats,contact,id,correct?.046:i===2?0:-.058,true);
    fly(name,'Here comes the serve','The first pass shapes your next attack.',pts,b,beats,done)
   }]),previous
  )
 }
 function theirPass(beats,pts,bonus,receiver,clean=false){
  if(!clean&&rand()<passLoss(-bonus))return trouble(beats,pts,false,receiver,rand()<.34?'overpass':'poor-pass')
  const setID=setPlayer(false,receiver);
  setBy[1]=setID
  const a=pick([0,1,2]),y=Y[a],ballAt=toss(a,false),target=hitter(false,a),number=roster()[target];
  const first=place(pts,{9:[630,200],6:[514,183],7:[518,326],8:[529,441],10:[673,293],11:[676,416],[setID]:[534,250]});
  const second=place(all,{6:[515,184],7:[533,341],8:[521,430],[setID]:[534,250],[target]:attacker(a,false),[a]:[351,y]});
  beats.push([.84,first,vs,39,'First pass to the setter',setID]);
  if(!clean){
   const f=rand()
   if(f<secondTouch)return twice(beats,first,vs,false,setID)
   if(f<secondTouch+miscSet(a,-bonus,setID))return trouble(beats,first,false,setID,'bad-set')
  }
  beats.push([.92,second,ballAt,57,'Set to #'+number,target]);
  return ()=>{
   G.report?.('The '+G.name(false)+' keep it up and set to #'+number+'.');
   G.note({headline:exchanges?G.name(false).toUpperCase()+' DIG':'SERVE RETURNED',tag:G.name(false).toUpperCase()+'   /   RALLY '+tally(),tone:'neutral',
    detail:'They keep the ball up. Defend against #'+number+'.'});
   defend(second,ballAt,a,bonus)
  }
 }
 function ourPass(beats,pts,receiver,bonus,fromServe=false,clean=false){
  if(!clean&&rand()<passLoss(bonus))return trouble(beats,pts,true,receiver,rand()<.34?'overpass':'poor-pass')
  const set=place(all,{0:[318,201],1:[337,299],2:[334,451],5:setter,3:[140,237],4:[121,359]});
  const ch=pick([0,1,2]);
  for(let i=0;i<3;i++)set[6+i]=[i===ch?540:483,Y[i]];
  set[5]=[150,420];
  const setterID=setPlayer(true,receiver);
  setBy[0]=setterID
  set[setterID]=setter;
  beats.push([.87,set,setBall,48,'Pass to #'+home[setterID],setterID]);
  return ()=>{
   G.report?.('#'+home[receiver]+' keeps the ball up. #'+home[setterID]+' can set.');
   G.note({headline:fromServe?'SERVE RECEIVED':'DIG!',tag:G.name(true).toUpperCase()+'   /   RALLY '+tally(),tone:'good',
    detail:'#'+home[receiver]+' keeps it off the floor. #'+home[setterID]+' can set.'});
   chooseSet(set,setBall,ch,setterID,bonus)
  };
 }
 function defend(pts,b,a,bonus){
  const read=pick(depth);
  const attackCue=.466;
  const striker=hitter(false,a)
  const help=a===1?2:1,sign=a===2?-1:1;
  const routes=depth.map(i=>attackRoute(a,i,false));
  const digger=(i,lane)=>lane===2&&i===2?help:routes[lane][1]<255?3:routes[lane][1]>385?5:4
  const defenseRates=(i,direction)=>{
   const right=i===direction;
   return {
    stop:direction===2?0:blockOdds(Math.max(.025,(right?.237:.135)+bonus*.45),a),
    miss:killOdds((right?.387:i===2||direction===2?.50:.451)-bonus+exchanges*.068,striker,digger(i,direction))
   }
  };
  const cover=i=>{
   const y=Y[a],q=routes[i],f=place(pts,{[a]:[380,y+(i===0?0:sign*23)],[help]:[375,y+sign*(i===0?47:69)]});
   if(i===2){f[help]=[276,q[1]+sign*20];f[a]=[376,y]}
   else if(i===1)f[3+a]=[147,y];
   return f
  };
  const options=['Block straight','Block the angle','Cover a soft tip'];
  ask('Defending',G.name(false)+' attack  /  #'+roster()[striker],'Protect your side',
   ['Their hitter is square to the net. A straight hit looks likely.','Their hitter turns across the court. Watch for a diagonal hit.','Their hitter slows down. Look for a soft touch over the block.'][read],
   pts,b,striker,G.name(false)+' attack','Block at the net or move back for a soft shot.',
   'Chance to stop the attack','Includes their hitting errors, your blocks and digs. A net violation or a ball deflected out gives them the point. The hitter follows the cue '+pct(attackCue)+' of the time.',
   i=>{
    // Condition only on the hitter's visible cue, never on the hidden lane.
    let block=0,dig=0,err=0,tool=0,net=0;
    for(const direction of depth){
     const weight=direction===read?attackCue:(1-attackCue)/2;
     const {stop,miss}=defenseRates(i,direction);
     const r=contactRisk(direction,i!==2,striker)
     block+=weight*r.play*stop;dig+=weight*r.play*(1-stop)*(1-miss)
     err+=weight*r.err;tool+=weight*r.tool;net+=weight*r.touch
    }
    return {p:block+dig+err,detail:pct(block)+' block · '+pct(dig)+' dig · '+pct(err)+' their error · '+pct(tool+net)+' touch out or net fault'}
   },
   options.map((name,i)=>{
    const move=cover(i);
    return [name,['Meet the direct hit. Leave the diagonal open.','Move inside. The straight shot is exposed.','Move one blocker back to save a short ball.'][i],[[pts[a],move[a]],[pts[help],move[help]]],()=>{
     const lane=rand()<attackCue?read:pick(depth.filter(i=>i!==read));
     const rates=defenseRates(i,lane),right=i===lane,stop=lane!==2&&rand()<rates.stop;
     const miss=!stop&&rand()<rates.miss;
     const target=routes[lane],digId=digger(i,lane);
     const dig=place(move,{[digId]:miss?lerp(move[digId],target,.43):near(target,-17,17)});
     const beats=[[.38,move,b,5,'The block moves',a]];
     let finish;
     const v=rand(),chance=contactRisk(lane,i!==2,striker)
     credit(striker,{attacks:1})
     if(v>=chance.play)finish=attackFault(beats,move,false,lane,a,v<chance.play+chance.err?'attack-error':v<1-chance.touch?'touch-out':'net-touch')
     else if(stop){
      beats.eventKind='block';beats.eventSide=true
      credit(striker,{attackErrors:1});credit(a,{blocks:1})
      beats.push([.25,move,[396,move[a][1]],8,'Stopped at the net',a],[.59,move,[485,Y[a]+48*sign],29,'Back over the block',a]);
      finish=point(true,'Your block drops back on the '+G.name(false)+'’ side.','BLOCK!');
     }else{
      beats.push([lane===2?.92:.82,dig,target,lane===2?49:20,['Straight down','Across the court','Soft tip over the block'][lane],digId]);
      beats.eventKind=miss?'kill':'dig';beats.eventSide=!miss
      if(miss)kill(false,a);else credit(digId,{digs:1})
      exchanges++
      finish=miss?point(false,['The straight hit beats your defense.','The diagonal hit finds the floor.','The tip lands behind your blockers.'][lane],lane===2?'TIP SCORES':G.name(false).toUpperCase()+' KILL'):ourPass(beats,dig,digId,right?.065:0)
     }
     fly(name,'At the net','The '+G.name(false)+' swing. Watch your coverage behind the block.',pts,b,beats,finish);
    },i===2?help:a]
   })
  )
 }
 // Coverage influences both how many blockers close and whether the
 // hitter gets a clean swing. A bad set cannot win on the first attack.
 const single=(a,ch,d)=>(a===d?.075:.795)+(a===ch?.12:0)
 const quality=(a,ch,solo,bonus)=>(solo?.025:-.025)+(a===ch?.008:0)+bonus-(a===1?.042:a===2?.02:0)
 const finishLane=read=>read===0?1:0
 function swingRates(a,read,solo,bonus,i){
  const target=attackRoute(a,i,true),striker=hitter(true,a)
  const digger=target[1]<260?9:target[1]>382?11:10
  const ideal=read===2?2:1-read
  return {...contactRisk(i,!solo,striker),
   block:i===2?0:blockOdds((i===read?.232:i===ideal?.155:.187)-(solo?.032:0)-bonus*.33,6+a),
   score:killOdds((i===ideal?.48:i===read?.418:.449)+bonus+exchanges*.068-(i===2?.103:0),striker,digger)}
 }
 const pressure=(a,d)=>(a===d?-.093:.104)+(a===1?.05:0)
 function chooseSet(pts,b,ch,id,bonus){
  const names=['High outside','Quick middle','Back set'];
  const tactics=G.tactics&&athlete(id).position==='S'&&bonus>=-.045?[[0],[1]]:null
  const soloRate=a=>{
   if(!tactics||a===2)return a===ch?.664:a===1?.49:.321
   const p=G.tactics.rate()
   return p*single(a,ch,0)+(1-p)*single(a,ch,1)
  }
  ask('Setting','Your second touch  /  #'+home[id],'Pick a hitter',
   'Pass up! Their '+dirs[ch]+' blocker is off the net. Set the ball for one of your three hitters.',
   pts,b,id,G.name(true)+' pass','A set lifts the ball for your hitter.',
   'Chance to face one blocker','A late defender can leave your hitter facing just one blocker, with more room to aim.',
   a=>{
    const err=secondTouch+miscSet(a,bonus,id)
    return {p:(1-err)*soloRate(a),detail:pct((1-err)*(1-soloRate(a)))+' two blockers · '+pct(err-secondTouch)+' bad set · '+pct(secondTouch)+' double contact'}
   },
   names.map((name,a)=>{
    const target=toss(a,true),striker=hitter(true,a);
    return [name+'  #'+home[striker],striker>=3?'Back row. Attack from behind the line.':['Lift it to the top. Defenders have time to move.','A low, fast pass. Timing has to be exact.','Set behind you to the bottom. Harder to control.'][a],
    [[b,target]],()=>{
     const q=rand(),tracked=tactics&&a<2
     if(q<secondTouch+miscSet(a,bonus,id)){
      if(tracked)G.tactics.record(a,0)
      const beats=[],double=q<secondTouch
      const finish=double?twice(beats,pts,b,true,id):trouble(beats,pts,true,id,'bad-set')
      return fly(name,'Off balance','Watch the setter and the nearest hitter.',pts,b,beats,finish)
     }
     const solo=rand()<(tracked?single(a,ch,G.tactics.response):soloRate(a)),helper=a===1?pick([0,2]):1;
     const lineRead=pick([0,1,2]),sign=a===2?-1:1;
     const blockY=Y[a]+sign*(lineRead===0?0:lineRead===1?33:12);
     const end=place(pts,{[striker]:attacker(a,true),[6+a]:[447,blockY],[6+helper]:solo?[507,Y[helper]]:[449,blockY+sign*(lineRead===1?-49:48)],
      9:[lineRead===2?708:652,213],10:[lineRead===2?685:574,320],11:[lineRead===2?695:645,423]});
     const setQuality=quality(a,ch,solo,bonus)+(tracked?pressure(a,G.tactics.response):0);
     const quick=a===1;
     const beats=[[quick?.77:1.19,end,target,quick?21:56,solo?'One blocker closes in':'Two blockers close in',striker]];
     fly(name,'The set is up','Watch where the '+G.name(false)+' move their blockers.',pts,b,beats,()=>{
      G.report?.('#'+home[striker]+' faces '+(solo?'one blocker.':'two blockers.'));
      G.note({headline:'SET TO #'+home[striker],tag:G.name(true).toUpperCase()+'   /   RALLY '+tally(),tone:solo?'good':'neutral',
       detail:'Your hitter faces '+(solo?'one blocker.':'two blockers.')});
      swing(end,target,a,lineRead,solo,setQuality,tracked)
     })
    }]
   }),null,tactics
  )
 }
 function swing(pts,b,a,read,solo,bonus,tracked){
  const targets=depth.map(j=>attackRoute(a,j,true)),hint=['The straight shot is covered.','The block shifts toward the middle.','Their back row is deep.'];
  const striker=hitter(true,a),digger=i=>targets[i][1]<260?9:targets[i][1]>382?11:10
  const hitRates=i=>swingRates(a,read,solo,bonus,i);
  ask('Attacking','Your third touch  /  #'+home[striker],'Find the gap',
   (solo?'One blocker jumps. ':'Two blockers jump. ')+hint[read]+' Make this hit count.',
   pts,b,striker,G.name(true)+' attack','A hit must cross the net on your third touch.',
   'Chance to score on this hit','Score on a clean winner, a touch out or a net violation by the '+G.name(false)+'. An error or a clean block costs you the point.',
   i=>{
    const {err,tool,touch,play,block,score}=hitRates(i),through=play*(1-block)
    return {p:tool+touch+through*score,detail:pct(err)+' hit error · '+pct(play*block)+' blocked · '+pct(tool+touch)+' touch out or net fault · '+pct(through*(1-score))+' returned'}
   },
   ['Drive straight','Hit diagonally','Tip it short'].map((name,i)=>[name,
    ['Take the shortest path. The block is close.','Hit across the court. More time to defend.','Drop it behind the block. Easy if they read it.'][i],[[b,targets[i]]],()=>{
     let target=targets[i];
     const {err,play,touch,block,score}=hitRates(i),q=rand()
     const out=q>=play;
     const blocked=!out&&i!==2&&rand()<block;
     const winner=!out&&!blocked&&rand()<score;
     if(tracked)G.tactics.record(a,+(winner||(out&&q>=play+err)));
     const rec=digger(i)
     credit(striker,{attacks:1})
     const end=place(pts,{[rec]:winner||out?lerp(pts[rec],target,.34):near(target,14,19)});
     const beats=[[.22,pts,b,9,'#'+home[striker]+' attacks',striker]];
     let done;
     if(out){
      done=attackFault(beats,pts,true,i,a,q<play+err?'attack-error':q<1-touch?'touch-out':'net-touch')
     }else if(blocked){
      beats.eventKind='block';beats.eventSide=false
      credit(striker,{attackErrors:1});credit(6+a,{blocks:1})
      beats.push([.25,pts,[430,pts[6+a][1]],12,'Blocked at the net',6+a],[.56,pts,[326,Y[a]+(a===2?-43:43)],24,'Back on your side',6+a]);
      done=point(false,'The block sends your hit back to the floor.','BLOCKED!');
     }else{
      beats.push([i===2?.87:i===1?.89:.76,end,target,i===2?57:23,['Straight through','Cross-court hit','Soft touch over the net'][i],rec]);
      beats.eventKind=winner?'kill':'dig';beats.eventSide=winner
      if(winner){
       kill(true,a)
       done=point(true,['The straight hit gets past the block.','The diagonal hit finds the corner.','The tip drops behind the block.'][i],i===2?'TIP SCORES':'KILL!')
      }else{credit(rec,{digs:1});exchanges++;done=theirPass(beats,end,0,rec)}
     }
     fly(name,'Over the net','Can the '+G.name(false)+' keep your attack off the floor?',pts,b,beats,done);
   }]),null,null,tracked?finishLane(read):null
  )
 }
 selectSix(true)
 if(G.tactics?.preview)return G.tactics.grid((a,d)=>{
  let chance=0
  for(let i=0;i<6;i++){
   const id=setBy[0]=setPlayer(true,-1)
   const usable=1-secondTouch-miscSet(a,0,id)
   // Average the first clean pass and clean passes following one or
   // two exchanges. The same rally-depth adjustment applies in play.
   for(exchanges=0;exchanges<3;exchanges++)
   for(const ch of depth)for(const read of depth)for(const solo of [false,true]){
    const weight=solo?single(a,ch,d):1-single(a,ch,d)
    const bonus=quality(a,ch,solo,0)+pressure(a,d)
    const r=swingRates(a,read,solo,bonus,finishLane(read))
    chance+=usable*weight*(r.touch+r.tool+r.play*(1-r.block)*r.score)
   }
   rotation=rotation.map((row,index)=>rotate(row,!index))
   selectSix(false)
  }
  return chance/(6*3*9)
 })
 serve()
});
})();
}
if(typeof module!=='undefined')module.exports=liveCourt;
if(typeof globalThis!=='undefined')globalThis.liveCourt=liveCourt;
