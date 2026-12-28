/* One mounted Week 7 broadcast. Playback and server save progress are
 * independent. Only a confirmed write gets an "All plays saved" label. */
import './live-film.js?v=20261228-training';
import './tactics.js?v=20261227-poison';
import './live-diamond.js?v=20261228-training';
import './live-field.js?v=20261228-training';
import './live-court.js?v=20261228-training';
import './live-decisions.js?v=20261227-poison';
import {liveArt} from './live-art.js';
import {liveLayout} from './live-layout.js?v=20261226-sync1';
import {renderLogo} from './branding.js?v=20261221-week2';
import {sportLabel} from './catalog.js?v=20261221-week2';
import {workingButton,workingNotice} from './working.js?v=20261223-progress';
import {bindStatHelp,statTerm} from './stat-help.js?v=20261228-training';

const canvas=(w,h)=>{const el=document.createElement('canvas');el.width=w;el.height=h;return el;};

function bindPlaySync(root,channel,update) {
 const areas=[...root.querySelectorAll('.playSync')];
 let busy=false,disposed=false;
 function paint({state,count,message,canRetry}) {
   if(disposed)return;
   const plays=count+' play'+(count===1?'':'s');
   const saving=state==='pending'||state==='finishing';
   const stopped=state==='conflict'||state==='error';
   const warning=stopped||state==='offline'||state==='storage';
   const waiting=count?' · '+plays+' pending':'';
   const delayed=state==='offline'&&message?.includes(plays+' pending');
   const label={
     saved:'All plays saved',
     pending:'Saving '+plays+'…',
     finishing:count?'Saving '+plays+' before posting…':'Posting final…',
     offline:delayed?message:'Connection interrupted'+waiting,
     conflict:'Play paused'+waiting,
     error:'Save interrupted'+waiting,
     storage:'Storage unavailable'+waiting
   }[state];
   for(const area of areas) {
     area.hidden=false;
     area.dataset.state=state;
     area.classList.toggle('expanded',warning||canRetry);
     area.querySelector('.work-spinner').hidden=!saving;
     area.querySelector('.syncLabel').textContent=label;
     const detail=area.querySelector('.syncDetail');
     const text=delayed?'Keep this tab open. Saving will resume automatically.':message;
     detail.hidden=!warning||!text||text===label;
     detail.textContent=detail.hidden?'':text;
     area.querySelector('.syncRetry').hidden=!canRetry;
     area.querySelector('.syncReload').hidden=!stopped;
   }
   update(stopped,state,count);
 }
 async function recover(button,reload) {
   if(busy||disposed||button.hidden)return;
   busy=true;
   const done=workingButton(button,reload?'Reloading…':'Retrying…');
   try { await (reload?channel.reload():channel.retry()); }
   finally { busy=false;done(); }
 }
 for(const area of areas){
   for(const button of area.querySelectorAll('button')) {
     button.onclick=()=>recover(button,button.classList.contains('syncReload'));
   }
 }
 const unsubscribe=channel.subscribe(paint);
 return ()=>{disposed=true;unsubscribe()};
}

export function mountGame(host,coach,view,rerender,{save,blocked,readOnly,sync:channel}){
 const root=host.attachShadow({mode:'open'});
 const $=id=>root.getElementById(id);
 const input={...coach,usageAdjustment:coach.plan?.applies ? coach.plan : null};
 const game=coach.game,opening=view.opening,justSaved=view.justSaved;
 delete view.opening;delete view.justSaved;
 const sport=[LiveFilm.variants[coach.sportKey]||coach.sportKey,sportLabel(coach.sportKey),
   coach.sportKey.replace(/^(mens|womens)-/,'').replace('softball','baseball')];
 const [us,them]=coach.teams;
 const crests=[],reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 const art=liveArt(input,canvas,crests,reduced);
 const {mint,gold,sky,clamp}=art;
 const optional=coach.minimumCalls===0;
 root.innerHTML=optional?liveLayout.replace("Week 7</b>","Round "+coach.round+"</b>"):liveLayout;
 if(optional){
   $('minimum').title="You can hand off any play or the rest of the game.";
   $('minimumTrack').hidden=true;
 }
 for(const path of ['live-game.css?v=20261226-sync1','working.css?v=20261223-progress']){
   const link=document.createElement('link');
   link.rel='stylesheet';
   link.href=new URL(path, import.meta.url).href;
   if(path.startsWith('live-game'))link.onload=()=>{
     if(!disposed&&!blocked&&host.isConnected&&
        !host.closest('.management-shell')?.querySelector('.management-feedback.is-error'))host.scrollIntoView?.({block:'start',behavior:'instant'});
   };
   root.prepend(link);
 }
 let locked=blocked||!!readOnly,disposed=false,anim=0,film,finishSegment=null,waitNotice;
 let stopped=false,posting=false,restoreFinal,pendingCount=0,interrupted=false;
 const cannotPlay=()=>locked||stopped||posting||disposed;
 let mode,scene,scoreline,beginning,hist=[],runPlan=null,recap=null,picked=-1,silent=false,echo=false;
 let hover=-1,elapsed=0,last=0,now=0,painted=-1000,previousScene,previousHover;
 const ctx=$('stage').getContext('2d',{alpha:false});
 $('sport').textContent=sport[1];
 $('speed').value=String(view.speed||'1');
 $('speed').onchange=()=>{view.speed=$('speed').value};
 const clubs=root.querySelectorAll('.team');
 coach.teams.forEach((team,i)=>{
   const div=clubs[i],title=div.querySelector('strong');
   div.style.setProperty('--team',team.primaryColor);
   div.style.setProperty('--trim',team.secondaryColor||'#fff');
   div.title=team.name;title.textContent=LiveFilm.club(input,i);
   const venue=document.createElement('small');
   venue.textContent=(i?'':'You · ')+(coach.home===i?'Home':'Away');title.append(venue);
   renderLogo(team.logoId,team,{label:team.name}).then(svg=>{
     if(disposed)return;
     div.insertAdjacentHTML('afterbegin',svg);
     const url=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml'}));
     const img=new Image();
     img.onload=()=>{URL.revokeObjectURL(url);crests[i]=img;previousScene=null};
     img.onerror=()=>URL.revokeObjectURL(url);img.src=url;
   }).catch(()=>{});
   const stats=div.querySelectorAll('.lineScore i');
   for(const [j,k] of ['hits','errors'].entries())stats[j].innerHTML=statTerm(j?'E':'H',k,coach.sportKey,[],true);
 });
 const disposeHelp=bindStatHelp(root);
 const isModal=()=>!!root.querySelector('dialog[open]');
 const canDelegate=()=>!decisions().remaining||scene.coach?.remaining>decisions().remaining||
   (scene.coach?.remaining==null&&game.events.length<12);
 const setFeedback=text=>{$('saving').innerHTML=workingNotice(text)};
 function submit(action) {
   if(cannotPlay()||mode!=='turn'||view.replay!=null||coach.stage!=='call')return;
   locked=true;
   const change={stage:'call',index:game.calls.length,eventIndex:game.events.length,...action};
   // The next film mounts synchronously. Keep the double-submit guard on
   // this mount without blocking the next decision on a background write.
   if(channel)return save(change);
   $('rail').setAttribute('aria-busy','true');
   root.querySelector('.field').classList.add('pending');
   for(const b of root.querySelectorAll('button'))b.disabled=true;
   if(action.step==='choose'){
     // Keep the preview selected after the pointer leaves or focus moves.
     const card=$('calls').children[hover];
     const caption=card.querySelector('.desc');
     caption.innerHTML=workingNotice('Saving your call…');
   } else setFeedback('Playing the assistant’s calls…');
   waitNotice=setTimeout(()=>{
     if(!disposed)setFeedback('Still waiting for the server. Keep this game open.');
   },12000);
   save(change);
 }
 function call(i){
   if(mode!=='turn'||cannotPlay()||isModal()||!scene.choices[i])return;
   hover=i;
   $('calls').children[i].setAttribute('aria-pressed','true');
   submit({step:'choose',optionId:game.pending.options[i].id,aim:scene.snapshot?.()||null,manual:!!view.manual});
 }
 function delegate(watch){
   if(cannotPlay()||!scene.coach)return;
   const frequency=wholeGame?Number($('frequency').value):0;
   if(frequency!==100&&picked<0)return;
   $('coachDialog').close();
   if(frequency===100){takeControl();return}
   const scope=wholeGame?'game':$('throughHalf').checked?'period':'unit';
   const action={step:'delegate',scope,plan:picked,frequency,watch,returnClose:$('planPause').checked};
   delete view.manual;
   view.group={start:game.events.length,action,name:wholeGame||coach.strategy?instructions[sport[2]][picked][0]:scene.coach.plans[picked].name,unit:scene.coach.unit};
   submit(action)
 }
 function takeControl(){
   view.manual=true;
   $('takeControl').hidden=true;
   $('hint').hidden=false;$('hint').textContent='You will call every play from your next decision.';
 }
 function planButtons(){
   const manual=wholeGame&&$('frequency').value==='100';
   $('fastRun').disabled=cannotPlay()||picked<0;
   $('watchRun').disabled=cannotPlay()||(!manual&&picked<0);
 }
 function updateCommands(){
   if(!scene)return;
   if(!posting&&restoreFinal){restoreFinal();restoreFinal=null;}
   const disabled=cannotPlay();
   for(const b of $('calls').querySelectorAll('button'))b.disabled=disabled;
   $('coachButton').disabled=disabled||mode!=='turn'||!!runPlan||!!scene.ceremony||!scene.coach||!canDelegate();
   $('takeControl').hidden=disabled||view.manual||game.activePlan===null||mode!=='turn';
   $('anotherPlan').disabled=disabled;
   planButtons();
   const button=$('postFinal');
   if(button&&posting){
     const label=interrupted?'Waiting to post the final…':pendingCount?'Saving plays before posting…':'Posting the final…';
     if(!restoreFinal)restoreFinal=workingButton(button,label);
     else button.textContent=label;
   }
 }
 function saveStatus(block,state,count){
   stopped=block;
   pendingCount=count;
   interrupted=state==='offline';
   if(state==='finishing')posting=true;
   if(interrupted)posting=!!channel.closing;
   if(block||state==='storage')posting=false;
   updateCommands();
 }
function scoreText(a){
 if(sport[2]==='volleyball'&&a.length>6){
  const sets=a[5]+'–'+a[6]+' sets';
  return a[2]==='Final'?sets:sets+'  ·  '+a[0]+'–'+a[1]
 }
 return a[0]+'–'+a[1]
}
function position(a){return [a[2],a[3]].filter(Boolean).join('  ·  ')}
function roleText(a){
 const r=a[4];
 return ({'You pitch':'Pitching','You field':'Fielding','You run':'Baserunning','You bat':'Batting'})[r]||r
}
function historyRow(element,record,n,fromLog){
 const row=document.createElement('li'),f=record.forecast,opt=f.options[record.i];
 const flag=record.plan?'Assistant':'You';
 row.className=record.plan?'autoRow':'ownRow';
 row.innerHTML='<div class="rowOwner"></div><strong></strong><p></p><small></small>';
 row.querySelector('.rowOwner').textContent=n+'  /  '+flag+(record.plan?'  ·  '+record.plan:'')+'  /  '+record.before[2];
 row.querySelector('strong').textContent=opt.name;
 row.querySelector('p').textContent=record.result||'Play complete.';
 if(record.beat){
  const b=record.beat;
  const note=document.createElement('div');
  note.className='outNote '+b.tone;note.textContent=b.title+'  /  '+b.count.toUpperCase()+'   ·   '+b.line;
  row.append(note)
 }
 const changed=scoreText(record.before)!==scoreText(record.after);
 row.querySelector('small').textContent=f.metric+'  '+optionText(opt)+(changed?'    •    Score '+scoreText(record.before)+' → '+scoreText(record.after):'');
 if(record.event&&!record.beat){
  const a=record.event,tag=document.createElement('div');
  tag.className='cueNote '+a.tone;
  tag.textContent=a.headline+(a.badge!==undefined?'   '+a.badge+' '+(a.unit||'yd'):'')+(a.next?'   /   '+a.next:'');
  row.append(tag)
 }
 if(record.shift){
  const note=document.createElement('div');note.className='shiftNote';
  note.textContent=record.shift.persistent;row.append(note)
 }
 if(fromLog){
  const watch=document.createElement('button');
  watch.className='seePlay';watch.textContent='▶  Watch';
  watch.setAttribute('aria-label','Watch call '+n+'. '+opt.name);
  watch.onclick=()=>revisit(n-1);row.prepend(watch)
 }
 element.append(row)
}
function unitText(unit){
 return ({'at-bat':'this at-bat',possession:'this possession',series:'up to two snaps',attack:'this attack',rally:'this rally'})[unit]
}
function updateResultStrip(){
 const rec=hist.at(-1),f=rec?.forecast,live=mode==='move'&&!rec?.event;
 const cue=scene.openingResult||scene.ruling||rec?.event;
 const intro=!rec&&mode==='turn';
 const text=cue?.headline||(mode==='end'?'Final':!rec?'Game day':live?(rec.plan?'Simulation':'In play'):'Last play');
 const badge=cue?.badge!==undefined&&!text.startsWith('RUN FOR ')?'  ·  '+cue.badge+' '+(cue.unit||'yd'):'';
 const body=cue?.summary||cue?.detail||(live?f?.options[rec.i]?.name:intro?scene.title:rec?.result||scene.title);
 const next=cue?.next||'';
 const strip=$('ruling');
 strip.dataset.tone=cue?.tone||'neutral';
 const lines=[['rulingName',text+badge],['rulingText',body],['rulingNext',next]];
 for(const [id,value] of lines)if($(id).textContent!==value)$(id).textContent=value;
 $('rulingNext').hidden=!next;
 const guideName=sport[2]==='football'?'Football':sport[2]==='soccer'?'Soccer':sport[2]==='volleyball'?'Volleyball':sport[2]==='basketball'?'Basketball':sport[1];
 $('guideButton').hidden=!guideName;
 $('guideButton').textContent='Guide';
 $('guideButton').setAttribute('aria-label',guideName+' guide');
 $('guideButton').disabled=!!runPlan||mode==='move'
}

$('guideButton').onclick=()=>{
 if(mode==='move'||isModal()||runPlan)return;
 const k=sport[2];
 const link={baseball:'Read the diamond',football:'Read the field',basketball:'Read the court',soccer:'Read the match',volleyball:'Follow the sets'};
 if(!link[k])return;
 $('guideName').textContent=sport[1]+'  /  Quick guide';
 $('guideTitle').textContent=link[k];
 for(const name in link)$('help-'+name).hidden=name!==k;
 if(k==='basketball')$('bbBonus').textContent=sport[0]==='wbb'?'The fifth team foul in a quarter puts the opponent in the bonus for two free throws.':'On team fouls seven through nine in a half, make the first to earn a second. From ten on, the bonus is two shots.';
 if(k!=='football'){
  $('guideSituation').textContent=scene.body;
  $('guide').showModal();$('guide').scrollTop=0;return
 }
 const g=scene.grid;
 const snap=g?.kind==='snap'||g?.kind==='read';
 const who=g?.us?'You have the ball.':'You’re defending.';
 const target=g?.y-g?.to;
 const distance=target+' yard'+(target===1?'':'s');
 $('guideSituation').textContent=snap?who+' Down '+g.n+' of 4. '+(g.us?'You need ':'The '+LiveFilm.club(input,1)+' need ')+distance+(g.to?' for a first down.':' for a touchdown.'):scene.body;
 $('guide').showModal();$('guide').scrollTop=0
};
$('guideClose').onclick=()=>$('guide').close();
$('guide').onclick=e=>{if(e.target===$('guide')){const b=e.target.getBoundingClientRect();if(e.clientX<b.left||e.clientY<b.top||e.clientX>b.right||e.clientY>b.bottom)$('guide').close()}};
function updatePlanControls(){
 const moving=mode==='move',sim=!!runPlan,watching=sim&&moving;
 const fromSim=!!hist.at(-1)?.plan;
 paintMinimum();
 $('gameLog').disabled=moving;
 $('gameLog').textContent=hist.length?'Play log · '+hist.length:'Starting situation';

 $('watchTools').hidden=!watching;
 $('simTag').hidden=!watching;
 $('motionLabel').textContent=fromSim?'Assistant’s call':'Your call';
 $('lastOwner').textContent=fromSim?'Last sim':'Last call';
 if(fromSim&&!moving)$('lastCall').setAttribute('aria-label','Review the assistant’s last call. '+$('lastName').textContent+' '+$('lastValue').textContent);
 $('replay').disabled=moving||!hist.length||sim;
 if(watching){
  const n=hist.length-runPlan.start;
  $('simTag').textContent=runPlan.past?'Replay':(runPlan.replaying?'Replay':'Sim')+'  /  Call '+n;
  $('kicker').textContent=(runPlan.replaying?'Replay':'Simulating')+'  /  '+runPlan.name;
  $('kicker').style.color=gold;
  $('hint').hidden=true;
  $('stopWatch').hidden=!!runPlan.replaying;
  $('stopWatch').disabled=!!runPlan.stop;
  $('stopWatch').textContent=runPlan.stop?'Finishing this sequence':'Take over after this sequence';
  $('skipWatch').textContent=runPlan.past?'Back to log':runPlan.replaying?'Back to recap':'Skip to recap';
  $('paceNote').textContent=runPlan.stop?'Plays already made will stand.':runPlan.replaying?'Replaying the same calls and outcomes.':scene.ruling?.next||scene.ruling?.tag||scene.shift?.persistent||runPlan.current||runPlan.description||'Playing this sequence.';
 }
 if(!moving){
  let mark=hist.at(-1);
  if(!mark&&mode==='turn'&&!scene.ceremony&&sport[2]!=='football')$('kicker').textContent='Start  /  '+scene.kicker;
  if(mark?.boundary&&mode==='turn'&&(sport[2]!=='football'||mark.shift)){
   const text=mark.shift?.persistent||transition(mark.before,scoreline);
   if(text)$('kicker').textContent=text;
  }
 }
}
function transition(before,after){
 if(!before||!after)return '';
 switch(sport[2]){
 case 'baseball':return before[2]!==after[2]&&after[2]!=='Final'?'Three outs  /  '+(after[4]==='You bat'?'You’re batting':'You’re pitching'):'';
 case 'football':return before[4]!==after[4]?after[2]+'  /  '+after[4]:'';
 case 'basketball':return after[4]==='Defense'?LiveFilm.club(input,1)+' ball  /  You defend':LiveFilm.club(input,0)+' ball  /  You attack';
 case 'soccer':return after[2]+'  /  '+after[4];
 case 'volleyball':return before[2]!==after[2]?after[2]+'  /  '+after[4]:(after[0]>before[0]?LiveFilm.club(input,0):LiveFilm.club(input,1))+' point  /  '+after[4]
 }
 return ''
}
const minimum=optional?0:8,steps=Array.from({length:minimum},()=>{
 const tick=document.createElement('i');$('minimumTrack').append(tick);return tick
});
let brought=0,wholeGame=false;

function decisions(){
 const total=game.calls.length, remaining=Math.max(0,minimum-total);
 return {personal:total,total,automatic:game.automaticCount,remaining,status:optional?'Your calls':remaining?remaining+(remaining===1?' decision left':' decisions left'):'Decision minimum met'}
}
function progressNote(id,message,ready){
 $(id).textContent=message;$(id).dataset.met=ready?'yes':'no'
}
function paintMinimum(){
 const {remaining,total,status,personal,automatic}=decisions(),ready=!remaining;
 const now=Math.min(total,minimum),label=optional?String(total):now+' / '+minimum;
 if($('minimumValue').textContent!==label){
  $('minimumValue').textContent=label;
  $('minimumStatus').textContent=status;
  steps.forEach((part,index)=>part.classList.toggle('filledStep',index<now));
  $('paceBar').dataset.met=ready?'yes':'no';
 }
 $('coachButton').title=ready?'Fast-forward a few plays or the rest of the game.':'Fast-forward a few plays. Make '+remaining+' more decision'+(remaining===1?'':'s')+' yourself to unlock the rest of the game.';
 $('count').textContent=personal||automatic?((brought?'This round · ':'')+personal+' yours  /  '+automatic+' simulated'):(brought?brought+' decisions carried over':optional?'Coach or fast-forward anytime.':'Only your own decisions count.');

 $('roundNote').hidden=true
}
const gamePlans={
 baseball:[['Work the count','Pitch to stop runs. Take the first pitch, then aim for contact and hold runners.'],['Push for runs','Pitch for outs. Swing for power and send runners for an extra base.']],
 football:[['Play for position','Take short gains, kick deep, and favor punts or field goals on fourth down.'],['Push downfield','Throw deep, attack short fourth downs, and try for bigger returns.']],
 basketball:[['Play inside','Attack the basket and protect the paint on defense.'],['Play the perimeter','Look for threes and cover their outside shooters.']],
 soccer:[['Play wide','Use the wings and cover open runners on defense.'],['Go direct','Attack through the middle and defend the center.']],
 volleyball:[['Keep it in play','Serve and receive down the middle. Cover tips, set high outside and favor soft shots.'],['Apply pressure','Vary serve depth, read the server, block at the net and mix straight and diagonal hits.']]
};
// Keep the established secondary instructions for defense, reads and
// baserunning. Never promise a particular play on a mixed tactical call.
const supportingPlans={
 baseball:[['Work the count','Take the first pitch and hold runners.'],['Push for runs','Swing for power and take chances on the bases.']],
 football:[['Play for position','Favor short gains and kicks on fourth down.'],['Push downfield','Take chances on fourth down and returns.']],
 basketball:[['Defend inside','Protect the paint on defense.'],['Defend outside','Cover their outside shooters.']],
 soccer:[['Cover runners','Track runs on the wings.'],['Cover the middle','Defend the center.']],
 volleyball:[['Keep it in play','Serve down the middle and cover tips.'],['Apply pressure','Vary serve depth and block at the net.']]
};
const instructions = coach.strategy ? supportingPlans : gamePlans;
function planPreview(){
 if(cannotPlay()||mode!=='turn'||runPlan||recap||scene.ceremony||!scene.coach)return;
 const {remaining}=decisions();
 // Keep the button disabled. Its wrapper receives hover and keyboard focus.
 const target=$('gameScopeTarget'),hint=$('gameScopeHint');
 $('gameScope').disabled=remaining>0;
 if(remaining){
  hint.textContent='This assignment requires you to make '+remaining+' more decision'+(remaining===1?'':'s')+' yourself.';
  target.setAttribute('tabindex','0');
  target.setAttribute('role','group');
  target.setAttribute('aria-label','Rest of game, locked');
  target.setAttribute('aria-describedby','gameScopeHint')
 }else{
  hint.textContent='';
  for(const key of ['tabindex','role','aria-label','aria-describedby'])target.removeAttribute(key)
 }
 $('shortScope').textContent=scene.coach.urgent?'This call':({'at-bat':'This at-bat',series:'Up to two snaps',possession:'This possession',attack:'This attack',rally:'This rally'})[scene.coach.unit];
 progressNote('planMinimum',optional?'You can hand off now or keep coaching.':remaining?remaining+' more personal decision'+(remaining===1?'':'s')+' to unlock the rest of the game. Simulated plays don’t count.':'✓ Decision minimum met. Keep playing or let the assistant finish.',!remaining);
 configurePlan(!remaining);
 $('coachDialog').showModal()
}
function configurePlan(whole){
 if(mode!=='turn'||runPlan||recap||scene.ceremony||!scene.coach||whole&&decisions().remaining)return;
 wholeGame=whole;picked=-1;
 const meta=scene.coach;
 $('shortScope').setAttribute('aria-pressed',String(!whole));
 $('gameScope').setAttribute('aria-pressed',String(whole));
 $('planScope').textContent=whole?'Rest of game':meta.urgent?'One decision':unitText(meta.unit);
 $('planTitle').textContent='Fast-forward game';
 const limits={'at-bat':'the next batter or a change of sides',series:'the end of this two-snap series or a change of possession',attack:'the end of this attack',rally:'the end of this rally',possession:'the next possession'};
 const brief='Pick a plan. Your assistant makes the calls until '+limits[meta.unit]+'.';
 const planNote = coach.strategy ? 'Your assistant follows the '+coach.strategy.current+'% / '+(100-coach.strategy.current)+'% mix when both tactics are available. Choose an instruction for other calls.'+(coach.strategy.breakIndex==null?' We’ll still stop for the coaching break.':'') : '';
 $('planBlurb').textContent=planNote||(whole?'Choose how your team will play. Watch or jump to the recap. Turn off pauses to finish without interruptions.':meta.urgent?meta.urgent+' Your assistant will handle this call only.':brief);
 const segment={football:'this drive',soccer:'this half',volleyball:'this set',basketball:meta.half?.startsWith('OT')?'overtime':sport[0]==='wbb'?'this quarter':'this half'};
 $('extendedLabel').textContent=segment[sport[2]]?'Continue through '+segment[sport[2]]:'Continue until three outs this half-inning';
 $('halfScope').hidden=whole||!meta.half||!!meta.urgent;
 $('throughHalf').checked=false;
 $('throughHalf').onchange=()=>{
  const extended=$('throughHalf').checked;
  $('planScope').textContent=extended?meta.half:unitText(meta.unit);
  if(planNote)return;
  $('planBlurb').textContent=extended&&['basketball','soccer','volleyball'].includes(sport[2])?'The assistant plays to the end of '+segment[sport[2]]+'. You can take over after this sequence.':extended?(sport[2]==='football'?'Stop at a score, a change of possession or halftime. You can take over after this sequence.':'Your assistant follows this plan until the teams switch sides or the game ends. You can take over after this sequence.'):brief;
 };
 $('planPauseRow').hidden=!whole&&!!meta.urgent;
 $('planPause').checked=game.returnClose;
 $('halfScope').hidden ||= decisions().remaining>0;
 $('frequencyRow').hidden=!whole;
 $('frequency').value=String(game.frequency);
 $('frequency').onchange=()=>{
   if(!whole)return;
   const all=$('frequency').value==='100';
   $('planChoices').hidden=all;$('fastRun').hidden=all;
   $('watchRun').textContent=all?'Coach every play':'Watch plays';
   planButtons()
 };
 $('planChoices').hidden=$('fastRun').hidden=false;$('watchRun').textContent='Watch plays';
 $('howTo').textContent=whole&&meta.unit==='at-bat'?'Pause for key plays late in a close game':({'at-bat':'Pause for a play at home or two outs with two strikes',series:whole?'Pause for fourth downs and key calls late in a close game':'Pause before fourth down',possession:'Pause for late decisions in a close game',attack:'Pause for key shots and saves',rally:'Pause for set or match point'})[meta.unit];
 $('planChoices').replaceChildren();
 const buttons=[];
 meta.plans.forEach((p,j)=>{
  if(!whole&&p.oneCall)p=p.oneCall;
  const call=scene.choices[p.index];
  const [name,desc]=whole||coach.strategy?instructions[sport[2]][j]:[p.name,p.desc];
  const b=document.createElement('button');buttons.push(b);b.className='planOption';b.setAttribute('aria-pressed','false');
  b.innerHTML='<strong></strong><span></span><small></small>';
  b.querySelector('strong').textContent=name;
  b.querySelector('span').textContent=desc;
  if(!coach.strategy)b.querySelector('small').textContent='First call  ·  '+call.name+'  /  '+scene.metric+' '+optionText(call);
  b.onclick=()=>{picked=j;buttons.forEach((el,i)=>el.setAttribute('aria-pressed',i===j?'true':'false'));planButtons()};
  $('planChoices').append(b)
 });
 $('watchRun').disabled=$('fastRun').disabled=true;$('frequency').onchange()
}
$('gameScope').onclick=()=>configurePlan(true);
$('shortScope').onclick=()=>configurePlan(false);
function describeState(a){
 if(sport[2]==='baseball'&&a[5])return position(a)+' · Hits '+a[5].hits.join('–')+' · Errors '+a[5].errors.join('–');
 if(sport[2]==='volleyball'&&a[2]==='Final'&&a[7]?.length)return a[7].map(pair=>pair.join('–')).join('  /  ');
 return position(a)+'  ·  '+roleText(a)
}
function showHistory(group=null){
 if(mode==='move'||runPlan)return;
 const start=group?group.start:0,before=hist[start]?.before||beginning.score,end=mode==='end';
 const entries=hist.slice(start);
 const shift=!end&&hist.at(-1)?.boundary?(sport[2]==='football'?'Next  /  '+scene.title:transition(before,scoreline)):'';
 $('summaryTag').textContent=group?'Simulated  /  '+group.name+'  /  '+entries.length+' call'+(entries.length===1?'':'s'):'Game Day  /  '+sport[1];
 $('summaryTitle').textContent=group?(end?scene.title:shift?shift.split('  /  ').slice(1).join(' · '):'Your call'):(entries.length?'Play log':'Starting situation');
 $('summaryWhy').textContent=group?(group.reason===entries.at(-1)?.result&&entries.length<=2?({'at-bat':'The at-bat ended.',possession:'The possession ended.',attack:'The attack ended.',rally:'The rally ended.'})[group.unit]||group.reason:group.reason):('Start  /  '+beginning.intro+(entries.length?'':''));
 $('scores').hidden=!entries.length;
 $('thenScore').textContent=scoreText(before);$('nowScore').textContent=scoreText(scoreline);
 $('thenState').textContent=describeState(before);$('nowState').textContent=describeState(scoreline);
 $('nextAction').textContent=end?'Final  /  '+scene.title:'Next  /  '+scene.title;
 $('nextContext').textContent=end?scene.body:scene.kicker+'  ·  '+roleText(scoreline);
 $('events').replaceChildren();
 entries.forEach((r,i)=>historyRow($('events'),r,start+i+1,!group));
 $('events').hidden=!entries.length;
 $('reviewSim').hidden=!group;
 $('reviewSim').onclick=()=>revisit(start,game.events.length);
 const button=({'You bat':'Step up to bat','You pitch':'Call the pitch','You field':'Choose the throw','You run':'Decide on the runner',Offense:'Call the offense',Defense:'Set the defense',Kicking:'Choose the kick',Returning:'Set the return',Attack:'Build the attack',Defending:'Set the defense',Setting:'Choose a hitter',Serving:'Choose the serve',Receiving:'Receive the serve',Attacking:'Choose the hit',Shooting:'Pick the shot',Goalkeeper:'Control the keeper',Recovery:'Recover the ball'})[scoreline[4]];
 $('resumeGame').textContent=group?(end?'See final score':button||'Take over'):'Back to game';
 $('anotherPlan').hidden=!group||end;
 const d=decisions();
 progressNote('summaryMinimum',d.status+'  ·  '+d.personal+' yours and '+d.automatic+' simulated this round'+(brought?'  ·  '+brought+' carried over':''),!d.remaining);
 $('summary').showModal();$('events').scrollTop=group?0:$('events').scrollHeight
}
function score(...a){
 scoreline=a;if(silent||runPlan&&!runPlan.watch)return
 const isDiamond=sport[2]==='baseball'&&!!a[5]?.hits
 $('scoreboard').classList.toggle('diamond',isDiamond)
 ;['ours','theirs','phase','detail','role'].forEach((v,i)=>$(v).textContent=a[i]??'')
 if(isDiamond)for(const [i,club] of ['ours','theirs'].entries()){
  $(club+'H').textContent=a[5].hits[i]
  $(club+'E').textContent=a[5].errors[i]
 }
}
function optionText(opt){return opt.display||formatChance(opt.p)}
function formatChance(n){
 if(!Number.isFinite(n)||n<0||n>1)throw new Error('Invalid chance '+n);
 return (100*n).toFixed(1).replace(/\.0$/,'')+'%'
}
function forecast(o,i){
 return {metric:o.metric,note:o.note,selected:i,options:o.choices.map(({name,p,detail,display})=>({name,p,detail,display}))}
}
function compareForecast(f){
 if(!f)return;
 $('whichPlay').textContent=f.selected==null?'Before the play':'Previous call';
 $('eventName').textContent=f.metric;$('why').textContent=f.note;
 $('compareRows').replaceChildren();
 f.options.forEach((opt,i)=>{
  const {name,p,detail,display}=opt;
  let item=document.createElement('section');
  item.innerHTML='<header><span></span><b></b></header><div class="track" aria-hidden="true"><i></i></div><small></small>';
  item.querySelector('span').textContent=name;
  if(i===f.selected){let tag=document.createElement('em');tag.textContent=f.byCoach?'Assistant':'Your call';item.querySelector('span').append(tag)}
  item.querySelector('b').textContent=optionText(opt);
  item.querySelector('.track').hidden=!!display;
  if(!display)item.querySelector('i').style.width=(100*p)+'%';
  item.querySelector('small').textContent=detail||'';
  $('compareRows').append(item)
 });
 $('forecastDialog').showModal()
}
$('closeOdds').onclick=()=>$('forecastDialog').close();
$('forecastDialog').onclick=e=>{
 if(e.target!==$('forecastDialog'))return;
 const b=e.target.getBoundingClientRect();
 if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)e.target.close()
};
$('compare').onclick=()=>{if(mode==='turn')compareForecast(forecast(scene))};
$('lastCall').onclick=()=>compareForecast(hist.at(-1)?.forecast);
function showEstimate(o,m){
 const prior=hist.at(-1)?.forecast,chosen=prior?.options[prior.selected];
 $('estimate').hidden=m!=='turn'||!!o.ceremony;
 $('inMotion').hidden=m!=='move'||!chosen;
 $('lastCall').hidden=m==='move'||!chosen;
 $('hint').hidden=m!=='move'&&!!chosen;
 if(m==='turn'){
  $('metric').textContent=o.metric;
  $('compare').setAttribute('aria-label','Compare choices. '+o.metric);
  $('calls').setAttribute('role','group');$('calls').setAttribute('aria-label',o.metric)
 }else{
  $('calls').removeAttribute('role');$('calls').removeAttribute('aria-label')
 }
 if(chosen){
  const value=optionText(chosen);
  $('selectedName').textContent=chosen.name;
  $('selectedOdds').textContent=value;
  $('selectedMetric').textContent=prior.metric;
  $('lastName').textContent=chosen.name;$('lastValue').textContent=value;
  $('lastCall').setAttribute('aria-label','Review last call. '+chosen.name+'. '+prior.metric+' '+value);
  $('lastCall').title=prior.metric+' · '+value+'  /  Compare the previous choices'
 }
}

function show(){
 updateResultStrip();
 $('stage').style.cursor=scene.aim?'crosshair':(scene.beat||scene.shift||scene.breakCard)?'pointer':'default';
 $('rail').dataset.out=scene.beat?.tone||scene.ruling?.tone||'';
 const m=mode,o=scene,run=m==='move',end=m==='end';
 const calls=$('calls');calls.replaceChildren();showEstimate(o,m);
 score(...scoreline);
 $('kicker').textContent=(echo&&run?'Replay  /  ':'')+(o.kicker||(end?'Final whistle':'Your call'));
 $('kicker').style.color=end?mint:run?gold:sky;
 $('heading').textContent=o.title;$('copy').textContent=o.body||'';
 $('stage').setAttribute('aria-label',o.title+(/[.!?]$/.test(o.title)?' ':'. ')+(o.body||''));
 $('progress').hidden=!run;$('progress').firstElementChild.style.transform='scaleX(0)';
 $('hint').textContent=run?'Watch the play unfold.':end?'Review any recorded play in the log.':'Hover to preview. Click or use '+(o.choices.length===2?'1 or 2':o.choices.length===4?'1, 2, 3 or 4':'1, 2 or 3')+' to play.';
 if(o.beat||o.shift||o.breakCard)$('hint').textContent='Tap the field to skip this animation.';
 if(!run)echo=false;
 if(m==='turn')o.choices.forEach((opt,i)=>{
   const btn=document.createElement('button');btn.className='choice';
   btn.innerHTML='<canvas width="152" height="120"></canvas><span><span class="titleline"><strong></strong><b class="rate"></b></span><span class="desc"></span></span>';
   const ctx=btn.firstChild.getContext('2d');ctx.scale(2,2);ctx.lineCap=ctx.lineJoin='round';opt.icon(ctx);
   btn.querySelector('strong').textContent=opt.name;btn.querySelector('.desc').textContent=opt.desc;btn.querySelector('.rate').textContent=optionText(opt);
   btn.setAttribute('aria-keyshortcuts',String(i+1));
   btn.setAttribute('aria-label',opt.name+'. '+o.metric+' '+optionText(opt)+'. '+opt.desc);
   const enter=()=>{if(!locked&&scene===o)hover=i},leave=()=>{if(!locked&&hover===i)hover=-1};
   btn.onmouseenter=btn.onfocus=btn.onpointerdown=enter;btn.onmouseleave=btn.onblur=leave;
   btn.onclick=()=>{if(scene===o)call(i)};calls.append(btn)
 });

 if(end&&coach.stage==='finish'&&!readOnly) {
   const button=document.createElement('button');button.id='postFinal';button.textContent=optional?'Post final & view results':'Post final & open Film Room';
   restoreFinal=null;
   button.onclick=()=>{
     if(cannotPlay())return;
     if(channel){posting=true;updateCommands();}
     else {locked=true;button.disabled=true;setFeedback('Posting the final…');}
     save({stage:'finish',step:'finish'});
   };
   calls.append(button)
 }
 updatePlanControls();
 updateCommands();
 if(!run&&game.pending?.closeReturn&&mode==='turn'){
   $('roundNote').hidden=false;
   $('roundNote').textContent=game.reason||'Close game. The assistant has paused for your call.';
 }
 $('stage').tabIndex=scene.aim?0:-1;
 if(scene.aim)$('stage').setAttribute('aria-label',o.title+'. Use arrow keys to adjust pitch location. Escape clears it.');
}

 // Drain until the next frame or an unresolved decision. Rebuilds are silent.
 // Frames keep the engine suspended until their own completion callback.
 function sync(){
   const s=film.s;
   scene=s.scene;mode=s.mode;scoreline=s.board;
   elapsed=0;hover=-1;
   if(hist.length){
     const h=hist.at(-1);
     if(!h.after){
       if(s.cue)h.event=s.cue;
       if(s.beat)h.beat=s.beat;
       if(scene.shift)h.shift=scene.shift;
       if(mode!=='move'){
         h.after=scoreline.slice();h.result=game.events[hist.length-1].outcome;
         h.boundary=h.key!==scene.coach?.key;
       }
     }
   } else if(mode!=='move')beginning={intro:scene.intro||scene.coach?.intro||scene.body,score:scoreline.slice()};
 }
 function startEvent(){
   const row=game.events[hist.length];
   film.aim(row.aim);
   const o=film.s.scene,f=forecast(o,row.choice);
   f.byCoach=row.automatic;
   hist.push({i:row.choice,forecast:f,plan:row.plan,before:film.s.board.slice(),key:o.coach?.key});
   finishSegment=film.replay(row.film,read=>film.run(row.choice,read));
 }
 function drain(playFrom,stopAt){
   while(true){
     while(film.s.mode==='move'){
       sync();
       if(hist.length>playFrom){show();return}
       film.s.scene.done()
     }
     finishSegment?.();finishSegment=null;sync();film.deltas();
     if(hist.length>=stopAt)break;
     startEvent()
   }
   const prior=runPlan;runPlan=null;
   if(coach.stage==='break'&&game.atBreak&&!prior?.replaying){
     delete view.group;
     locked=true;
     queueMicrotask(()=>{if(!disposed)rerender()});
     return
   }
   if(prior?.replaying) {
     if(view.replay!=null){
       delete view.replay;delete view.replaySingle;return rerender()
     }
     if(stopAt!==game.events.length){rebuild(game.events.length);return}
   }
   show();
   if(prior?.group) {
     const group=prior.group;
     if(game.resume&&!prior.stop&&coach.stage==='call'&&!cannotPlay()){
       group.action.watch=prior.watch;
       view.group=group;submit({...group.action,watch:prior.watch});return
     }
     delete view.group;
     showHistory({...group,reason:game.reason||hist.at(-1)?.result||'The assistant has returned control.'});
   }
 }
 function rebuild(from,limit=game.events.length,plan=null){
   film=LiveFilm.open(input,art);hist=[];runPlan=plan;
   finishSegment=film.replay(game.opening,read=>{
     film.start(read);
     if(film.s.scene.ceremony)film.run(0,read);
   });
   drain(from,limit)
 }
 function finishMove(){
   if(mode!=='move'||disposed)return;
   scene.done();
   drain(runPlan?.watch===false?game.events.length:-1,runPlan?.limit??game.events.length)
 }
 function revisit(index,limit=index+1){
   if(locked&& !readOnly||mode==='move'||!game.events[index])return;
   $('summary').close();echo=true;
   rebuild(index,limit,{watch:true,replaying:true,start:index,limit,name:'Recorded play'})
 }
 $('metric').onclick=()=>$('compare').click();
 $('gameScopeTarget').onclick=()=>{if($('gameScope').disabled)$('gameScopeTarget').focus()};
 $('coachButton').onclick=planPreview;
 $('gameLog').onclick=()=>showHistory();
 $('coachCancel').onclick=()=>$('coachDialog').close();
 $('watchRun').onclick=()=>delegate(true);
 $('fastRun').onclick=()=>delegate(false);
 $('takeControl').onclick=takeControl;
 $('resumeGame').onclick=()=>$('summary').close();
 $('anotherPlan').onclick=()=>{$('summary').close();planPreview()};
 $('replay').onclick=()=>revisit(game.events.length-1);
 $('stopWatch').onclick=()=>{
   if(!runPlan)return;
   runPlan.stop=true;runPlan.watch=false;takeControl();finishMove()
 };
 $('skipWatch').onclick=()=>{if(runPlan){runPlan.watch=false;finishMove()}};
 function aim(x,y){
   if(cannotPlay()||!scene.aim)return;
   scene.aim(x,y);sync();show()
 }
 $('stage').onclick=e=>{
   if(mode==='move'&&(scene.beat||scene.shift||scene.breakCard)){finishMove();return}
   const b=$('stage').getBoundingClientRect();
   aim((e.clientX-b.left)*824/b.width,(e.clientY-b.top)*640/b.height)
 };
 function key(e){
   if(isModal()||e.repeat||e.altKey||e.ctrlKey||e.metaKey||cannotPlay()||mode!=='turn'||root.activeElement?.tagName==='SELECT')return;
   if(/^[1-4]$/.test(e.key)){e.preventDefault();call(Number(e.key)-1)}
   if(root.activeElement===$('stage')&&scene.aim){
     const [x,y]=scene.snapshot()||[441,393];
     if(e.key==='Escape'){if(scene.snapshot())aim(x,y);return}
     if(!e.key.startsWith('Arrow'))return;
     e.preventDefault();aim(x+(e.key==='ArrowRight'?64:e.key==='ArrowLeft'?-64:0),
       y+(e.key==='ArrowDown'?80:e.key==='ArrowUp'?-80:0))
   }
 }
 function frame(ms){
   if(disposed)return;
   anim=requestAnimationFrame(frame);
   const dt=last?Math.min(.1,(ms-last)*Number($('speed').value)/1000):0;
   last=ms;if(!reduced)now+=dt;
   if(mode!=='move'&&scene===previousScene&&hover===previousHover&&(reduced||mode==='end'||sport[2]==='baseball'||ms-painted<45))return;
   previousScene=scene;previousHover=hover;painted=ms;
   ctx.save();ctx.scale(2,2);ctx.lineCap=ctx.lineJoin='round';ctx.fillStyle='#0b1d31';ctx.fillRect(0,0,824,640);
   let ended=false;
   if(mode==='move'){
     elapsed+=dt;
     const p=clamp(elapsed/(reduced?Math.min(scene.duration,.55):scene.duration));
     scene.draw(ctx,reduced?1:p);$('progress').firstElementChild.style.transform='scaleX('+p+')';ended=p>=1
   } else scene.draw(ctx,hover,now);
   ctx.restore();if(ended)finishMove()
 }
 window.addEventListener('keydown',key);
 const replay=view.replay!=null;
 const limit=replay&&view.replaySingle?view.replay+1:game.events.length;
 const group=justSaved?view.group:null;
 const watch=group?group.action.watch:true;
 const from=replay?view.replay:opening?-1:justSaved&&watch?game.segmentStart:game.events.length;
 const plan=replay?{start:from,limit,watch:true,replaying:true,name:'Recorded game'}:
   group?{start:group.start,name:group.name,watch,group}:null;
 const unsubscribe=channel&&!readOnly?bindPlaySync(root,channel,saveStatus):null;
 rebuild(from,limit,plan);
 anim=requestAnimationFrame(frame);
 return ()=>{disposed=true;unsubscribe?.();clearTimeout(waitNotice);cancelAnimationFrame(anim);window.removeEventListener('keydown',key);disposeHelp?.()};
}
