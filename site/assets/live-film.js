/* Week 7 film protocol v1. A segment ends at the next unresolved choice.
 * Presentation follows the same callbacks as scoring. Playback can consume
 * only the recorded observations for that segment. No seed in this module. */
var LiveFilm = (function () {
  'use strict';
  const variants = {'mens-basketball':'mbb','womens-basketball':'wbb','mens-soccer':'msoc',
    'womens-soccer':'wsoc','mens-volleyball':'mvb','womens-volleyball':'wvb'};
  function club(input, index) {
    const name=input.teams[index].nickname;
    return String(input.teams[1-index].nickname).toLowerCase()===String(name).toLowerCase() ?
      (input.home===index?'Home ':'Away ')+name : name;
  }
  function colors(teams) {
    const rgb = hex => [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
    const light = hex => rgb(hex).reduce((s,v,j)=>s+[.2126,.7152,.0722][j]*(v/255)**2.2,0);
    const contrast = (a,b) => (Math.max(light(a),light(b))+.05)/(Math.min(light(a),light(b))+.05);
    const a = teams[0].primaryColor, b = teams[1].primaryColor;
    return [a, [b,teams[1].secondaryColor,'#FFFFFF','#071124'].find(col=>col && contrast(col,a)>3) || '#FFFFFF'];
  }
  function open(input, art) {
    const games={}, family=input.sportKey.replace(/^(mens|womens)-/,'').replace('softball','baseball');
    const variant=variants[input.sportKey] || input.sportKey;
    const factory=family==='baseball' ? (typeof liveDiamond==='function'?liveDiamond:require('./live-diamond.js')) :
      family==='basketball'||family==='volleyball' ? (typeof liveCourt==='function'?liveCourt:require('./live-court.js')) :
      (typeof liveField==='function'?liveField:require('./live-field.js'));
    factory((key,run)=>{games[key]=run},art && art.createCanvas);
    const sides=new Map(), kit=colors(input.teams);
    const starters=input.players.map((row,i)=>{
      row.forEach(p=>sides.set(p,i));
      return input.starters[i].map(id=>row.find(p=>p.id===id));
    });
    // Rested players remain in the official roster with no appearance.
    // They cannot enter as a reserve, relief pitcher, DH or foul substitute.
    const bench=input.players.map((row,i)=>row.filter(p=>p.workload!==0&&!starters[i].includes(p)));
    const rotation=[];
    const plan=input.usageAdjustment;
    // A scheduled reserve can still have a different teammate in that
    // position. Allocate eligible substitutes once so no player fills
    // two slots in the same formation.
    if(starters[0].some(p=>p.workload===1||p.workload===3)){
      const available=bench[0].slice();
      starters[0].forEach((p,index)=>{
        if(p.workload!==1)return;
        const group=available.filter(r=>r.position===p.position);
        const sub=group.find(r=>plan?.starterId===p.id&&plan.reserveId===r.id)||
          group.find(r=>plan?.reserveId!==r.id)||group[0];
        if(!sub)throw Error('Missing rotation reserve');
        available.splice(available.indexOf(sub),1);
        rotation.push({index,p,sub});
      });
    }
    const s={mode:'opening',scene:null,board:[],details:{},changes:new Map(),text:'',cue:null,shots:[]};
    let source;
    const rand=()=>source();
    function animate(o) {
      s.mode='move'; s.scene=o;
      if(o.eventKind)s.shots.push([o.eventKind,o.eventSide==null?null:+!o.eventSide]);
    }
    function turn(o) { s.scene=o; s.mode='turn'; }
    const clamp=p=>Math.max(0,Math.min(1,p)), mix=(a,b,p)=>a+(b-a)*p;
    const G=Object.assign({clamp,mix,lerp:(a,b,p)=>a.map((v,i)=>mix(v,b[i],p)),ease:p=>clamp(p)**2*(3-2*clamp(p)),blue:kit[0],sky:'#78D2FF',gold:'#FFCA58',mint:'#5CF2C0'},art,{
      tactics:input.strategy ? (typeof Tactics!=='undefined'?Tactics:require('./tactics.js')).open(input) : null,
      home:input.home===0,plan:input.usageAdjustment || null,freeCoaching:input.minimumCalls===0,
      name:ours=>club(input,+!ours),color:ours=>kit[+!ours],
      lineup:ours=>starters[+!ours],bench:ours=>bench[+!ours],rotation,
      stat(player,counts) {
        if(!sides.has(player))throw Error('Missing participant');
        if(!s.changes.has(player))s.changes.set(player,{});
        const t=s.changes.get(player);
        Object.keys(counts).forEach(k=>{ t[k]=(t[k]||0)+counts[k]; });
      },
      rate(player,key,den,prior,weight) {
        const a=player?.stats||{};
        return a[den]>0 && Number.isFinite(a[key]) ? (a[key]+prior*weight)/(a[den]+weight) : prior;
      },
      details:s.details,rand,pick:a=>a[Math.floor(rand()*a.length)],
      score(...args){s.board=args;},
      report(text,beat){s.text=text;if(beat)s.beat=beat;},
      note(cue){s.cue=cue;},flash(){},
      turn(o) {
        if(o.change && art?.transition)animate(art.transition(o.change,s.board,()=>turn(o)));
        else turn(o);
      },
      animate,
      result(cue,draw,done) {
        if(!cue.ceremony)s.cue=cue;
        animate({breakCard:true,ruling:cue,kicker:cue.tag,title:cue.headline,body:cue.detail,
          duration:cue.duration||1.55,draw(c,t){c.save();draw(c,t);c.restore();art.banner(c,cue,t)},done});
      },
      end(o){s.mode='end';s.scene=o;}
    });
    function stop(){while(s.mode==='move')s.scene.done();}
    function start(read){source=read; games[family](G,variant);}
    function aim(position) {
      if(position!=null) {
        if(!s.scene.aim||!s.scene.restore||!Array.isArray(position)||position.length!==2||
           ![377,441,505].includes(position[0])||![313,393,473].includes(position[1]))throw Error('Invalid target');
        s.scene.restore(position.slice());
      }
    }
    function run(index,read) {
      source=read;
      if(s.mode!=='turn'||!s.scene.choices[index])throw Error('Missing recorded play');
      s.text='';s.beat=null;s.cue=null;s.shots=[];
      if(G.tactics)G.tactics.begin(s.scene.tactics,rand);
      s.scene.choices[index].run();
    }
    function replay(values,action) {
      let i=0;
      action(()=>{
        if(i>=values.length)throw Error('Incomplete recorded play');
        return values[i++]/4294967296;
      });
      return ()=>{ if(i!==values.length)throw Error('Incompatible recorded play'); };
    }
    function deltas() {
      const changes=Array.from(s.changes,([p,t])=>[sides.get(p),p.id,t]);
      s.changes.clear();return changes;
    }
    return {s,G,start,run,aim,stop,replay,deltas,active:()=>starters.map((a,i)=>a.filter((_,j)=>!s.scene?.grid?.off?.[i]?.includes(j)).map(p=>p.id))};
  }
  return {open,colors,club,variants};
}());
if(typeof globalThis!=='undefined')globalThis.LiveFilm=LiveFilm;
if(typeof module!=='undefined')module.exports=LiveFilm;
