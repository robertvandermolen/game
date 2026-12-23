/* Nonplayable fictional fixtures: all facts and projections stay in memory. */
const test=require('node:test'),assert=require('node:assert/strict');
const League=require('../backend/apps_script/League.gs'),Week2=require('../backend/apps_script/Week2.gs'),Season=require('../backend/apps_script/Season.gs'),News=require('../backend/apps_script/News.gs');
const SPORTS=['mens-basketball','womens-basketball','mens-soccer','womens-soccer','mens-volleyball','womens-volleyball','football','baseball','softball'];
function fixture(sport,seed='media-fictional-a'){
 const org={sport,homeCity:'Fictional Bay',nickname:'Foxes',logoId:'foxes',primaryColor:'#183D82',secondaryColor:'#78C5FC'};
 let state=League.create({sport,organization:org,seed,leagueId:'fictional-media-league'}),league=League.project(state,org);
 while(!league.complete){const p=league.candidates.filter(p=>p.recruitable).sort((a,b)=>a.salary-b.salary)[0];assert.ok(p);state=League.apply(state,org,{type:'sign',playerId:p.id,recordedAt:'2026-12-23T18:00:00Z'});league=League.project(state,org);}
 const choices=[],used=new Set();for(const slot of Week2.lineupConfig(sport).slots){const group=league.roster.filter(p=>slot.positions.includes(p.position)),a=group.find(p=>!used.has(p.id)),b=group.find(p=>p.id!==a?.id),rate=Week2.catalog(sport).find(r=>a&&b&&r.positions.includes(a.position)&&Week2.calculate(a,r).value!==null&&Week2.calculate(b,r).value!==null);if(rate){choices.push({slotId:slot.id,starterId:a.id,alternativeId:b.id,rateId:rate.id});used.add(a.id);}if(choices.length===3)break;}
 state=League.apply(state,org,{type:'lineup',decisions:choices,confirm:true,recordedAt:'2026-12-23T18:00:00Z'});league=League.project(state,org);return{state,league,saved:Season.start(league,seed+'|season')};
}
function record(view,id,round){return view.games.filter(g=>g.round<=round&&[g.homeId,g.awayId].includes(id)).reduce((r,g)=>{const a=g.homeId===id?g.homeScore:g.awayScore,b=g.homeId===id?g.awayScore:g.homeScore;r[a===b?'draws':a>b?'wins':'losses']++;return r;},{teamId:id,wins:0,losses:0,draws:0});}
for(const sport of SPORTS)test(sport+': deterministic edition uses actual recorded facts and preserves saved results/news',()=>{
 const f=fixture(sport),before=JSON.stringify(f),view=Season.project(f.saved,f.league),media=view.media;
 assert.equal(JSON.stringify(f),before);assert.deepEqual(media,News.edition(view));assert.deepEqual(Season.project(f.saved,f.league),view);assert.equal(media.version,1);assert.equal(media.editionLabel,'Season Day '+view.throughRound*7);assert.ok(media.stories.length>=10&&media.stories.length<=40);assert.ok(media.featuredIds.length>=4&&media.featuredIds.length<=6);assert.equal(new Set(media.stories.map(s=>s.id)).size,media.stories.length);
 assert.ok(media.stories.every((s,i,a)=>!i||s.round<=a[i-1].round));assert.ok(media.stories.filter(s=>s.involvesStudent).length>=5);assert.ok(new Set(media.stories.map(s=>s.author.id)).size>=3);assert.ok(media.stories.filter(s=>s.category==='reserve').length<=2);
 const events=new Map(News.mediaEvents(view).map(e=>[e.eventId,e]));
 for(const story of media.stories){const e=events.get(story.eventId);assert.ok(e);assert.ok(story.headline&&story.summary&&story.post&&story.author.handle);assert.equal(story.date,'Season Day '+story.round*7);assert.ok(story.round<=view.throughRound);assert.ok(story.teamIds.every(id=>view.teams.some(t=>t.id===id)));assert.equal(story.involvesStudent,story.teamIds.includes('student'));
  assert.doesNotMatch(story.post,/\blive\b|injur|said|told reporters|controvers|guaranteed|recommended|tip-off/i);
  if(story.gameId){const g=view.games.find(g=>g.id===story.gameId);assert.ok(g);assert.equal(g.round,story.round);if(['close','dominant','defense','recap','rematch','upset'].includes(story.category))assert.ok(story.post.includes(String(g.homeScore))&&story.post.includes(String(g.awayScore)));}
  for(const r of story.graphic.records)assert.deepEqual(r,record(view,r.teamId,story.round));
  if(story.playerId){const g=view.games.find(g=>g.id===story.gameId);if(g){const p=g.boxScores.flatMap(b=>b.players).find(p=>p.playerId===story.playerId);assert.ok(p?.participated);assert.equal(Number(story.graphic.value),p.stats[e.metricKey]);}}
  if(story.category==='upcoming'){assert.equal(story.gameId,null);const scheduled=view.schedule.find(g=>g.id===e.nextGameId);assert.equal(scheduled.status,'scheduled');assert.ok(story.post.includes(scheduled.date));}
  if(story.category==='unbeaten'){const r=record(view,story.teamId,story.round);assert.equal(r.losses,0);assert.equal(Number(story.graphic.value),r.wins+r.draws);}
 }
 const featured=media.featuredIds.map(id=>media.stories.find(s=>s.id===id));assert.ok(featured.every(Boolean));assert.equal(new Set(featured.map(s=>s.eventId)).size,featured.length);assert.ok(featured.filter(s=>s.involvesStudent).length>=2);assert.ok(featured.some(s=>!s.involvesStudent));assert.ok(featured.some(s=>s.category==='upcoming'));assert.equal(media.stories.filter(s=>s.category==='upcoming').length,2);
 for(const item of media.ticker){assert.ok(item.label);assert.ok(item.teamIds.every(id=>view.teams.some(t=>t.id===id)));if(item.type==='final'){assert.ok(item.label.includes('Final'));assert.ok(view.games.some(g=>g.id===item.gameId));}if(item.type==='upcoming'){assert.equal(item.gameId,null);assert.ok(item.label.includes('Scheduled'));}if(item.storyId)assert.ok(media.stories.some(s=>s.id===item.storyId));}
 const old=JSON.parse(JSON.stringify(f.saved));old.news=News.unpack(old.newsPacked);delete old.newsPacked;assert.deepEqual(Season.project(old,f.league).media,media);assert.deepEqual(Season.project(old,f.league).news,view.news);assert.ok(!Object.hasOwn(Season.project(f.saved,f.league,true),'media'));
 assert.doesNotMatch(JSON.stringify(media),/private|seed|hiddenAttributes|profiles/);
});

test('independent fictional leagues produce meaningfully different editions without an external generator',()=>{
 const a=fixture('womens-volleyball','media-fictional-a'),b=fixture('womens-volleyball','media-fictional-b');assert.notDeepEqual(Season.project(a.saved,a.league).media,Season.project(b.saved,b.league).media);
});

test('routine reserve totals rank below meaningful results and repeated reserve templates are bounded',()=>{
 const f=fixture('womens-volleyball'),v=Season.project(f.saved,f.league),events=News.mediaEvents(v);
 assert.ok(events.filter(e=>e.type==='reserve').every(e=>e.metric!=='assists'||e.value>=35));assert.ok(events.filter(e=>e.type==='reserve').every(e=>e.priority<85));
 const fake=Array.from({length:9},(_,i)=>({type:'reserve',priority:60,round:i+1,eventId:'fake-'+i,teamId:'student',involvesStudent:true,playerId:'p-'+i}));assert.equal(News.mediaSelect(fake).length,2);
});

test('two perspectives share one event while keeping different conversational posts',()=>{
 const f=fixture('mens-basketball'),v=Season.project(f.saved,f.league),group={};for(const s of v.media.stories)(group[s.eventId]||=[]).push(s);const both=Object.values(group).filter(g=>g.length>1);assert.ok(both.length);for(const pair of both){assert.equal(pair.length,2);assert.notEqual(pair[0].post,pair[1].post);assert.equal(pair[0].gameId,pair[1].gameId);assert.ok(pair.some(s=>s.author.id==='booth'));}
});

test('confirmed coaching coverage makes no claim about unplayed consequences',()=>{
 const f=fixture('mens-basketball'),v=Season.project(f.saved,f.league),pair=v.pairs[0],next=Season.applyDecision(f.saved,f.league,{starterId:pair.starterId,reserveId:pair.reserveId,statisticId:pair.statisticIds[0],adjustment:'more',confirm:true,recordedAt:'2026-12-23T18:00:00Z'}),events=News.mediaEvents(Season.project(next,f.league));assert.ok(events.some(e=>e.type==='coaching'));assert.deepEqual(next.games,f.saved.games);assert.deepEqual(next.newsPacked,f.saved.newsPacked);
});


test('scheduled rematches survive crowded late rounds and major unbeaten opponents lead the upcoming coverage',()=>{
 const f=fixture('womens-volleyball'),v=Season.project(f.saved,f.league),events=News.mediaEvents(v),upcoming=events.filter(e=>e.type==='upcoming');assert.equal(upcoming.length,2);
 const crowded=Array.from({length:5},(_,i)=>({type:'winningStreak',priority:200-i,round:v.throughRound,eventId:'crowded-'+i,teamId:i?'opponent':'student',involvesStudent:!i}));const selected=News.mediaSelect(crowded.concat(upcoming));assert.ok(upcoming.every(e=>selected.includes(e)));
 const stories=v.media.stories.filter(s=>s.category==='upcoming');assert.equal(new Set(stories.map(s=>s.id)).size,2);for(const s of stories){const e=events.find(e=>e.eventId===s.eventId);if(e.priorGameId){const g=v.games.find(g=>g.id===e.priorGameId);assert.ok(s.post.includes('Last time:'));assert.ok(s.post.includes(String(g.homeScore))&&s.post.includes(String(g.awayScore)));}}
});
