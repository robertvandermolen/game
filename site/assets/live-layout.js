/* Week 7 game controls. Render inside the management screen only. */
// Native dialogs make the rest of the page inert. Show recovery actions on
// the same surface as the active controls, even while reviewing a long log.
const playSync = `<div class="playSync" hidden>
 <div class="syncText" role="status" aria-atomic="true">
  <span class="work-spinner" aria-hidden="true" hidden></span><span class="syncLabel"></span>
  <span class="syncDetail" hidden></span>
 </div>
 <button type="button" class="syncRetry" hidden>Retry save</button>
 <button type="button" class="syncReload" hidden>Reload saved game</button>
</div>`;
export const liveLayout = `<main>
<nav><div class="brand"><span class="aspn">ASPN</span><b>Game Day &nbsp; / &nbsp; Week 7</b></div>
<div id="paceBar">
 <div id="minimum" title="Week 7 requires eight decisions you make yourself. Simulated calls and replays do not count.">
  <div id="minimumText" role="status" aria-live="polite" aria-atomic="true"><span id="minimumStatus"></span><span id="minimumValue"></span></div>
  <div id="minimumTrack" aria-hidden="true"></div>
 </div>
 <button id="coachButton" class="outline" aria-haspopup="dialog" aria-describedby="minimumText"><svg viewBox="0 0 20 16" width="17" height="16" aria-hidden="true" fill="currentColor"><path d="M1 1L10 8 1 15ZM10 1L19 8 10 15Z"/></svg>Fast-forward game</button>
</div>
<div id="tools">
<div id="sportGroup"><span id="sport"></span>${playSync}</div><button class="outline" id="takeControl" hidden>Coach every play</button></div></nav>
<section class="board" id="scoreboard" aria-label="Scoreboard">
<div class="team"><strong></strong><div class="lineScore" aria-label="Hits and errors"><span title="Hits"><i>H</i> <span id="oursH">0</span></span><span title="Errors"><i>E</i> <span id="oursE">0</span></span></div><b id="ours"></b></div>
<div class="team visitor"><strong></strong><div class="lineScore" aria-label="Hits and errors"><span title="Hits"><i>H</i> <span id="theirsH">0</span></span><span title="Errors"><i>E</i> <span id="theirsE">0</span></span></div><b id="theirs"></b></div>
<div class="info"><div id="phase"></div><div id="detail"></div></div><div id="liveRole"><div id="role"></div><span id="simTag" hidden></span></div>
</section>
<aside id="ruling" aria-label="Play result">
 <strong id="rulingName"></strong><span id="rulingText" role="status" aria-live="polite"></span><span id="rulingNext"></span>
 <div id="seeTools"><button type="button" id="guideButton" aria-haspopup="dialog">Guide</button></div>
</aside>
<section id="arena">
<div class="field"><canvas id="stage" width="1648" height="1280" aria-label="Play in progress"></canvas><div id="flash" hidden><strong></strong><span></span></div></div>
<section id="rail">
<div aria-live="polite" aria-atomic="true"><div id="kicker"></div><h1 id="heading"></h1><p id="copy"></p></div>
<div id="estimate" hidden><button type="button" id="metric" aria-haspopup="dialog"></button><button id="compare" aria-haspopup="dialog"><svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M3 13V8M8 13V3M13 13V6"/></svg>Compare</button></div>
<div id="roundNote" hidden></div><div id="calls"></div>
<div id="inMotion" hidden><div id="motionLabel">Your call</div><b id="selectedName"></b><strong id="selectedOdds"></strong><span id="selectedMetric"></span></div>
<button id="lastCall" hidden aria-haspopup="dialog"><span id="lastOwner">Last call</span><span id="lastName"></span><b id="lastValue"></b><svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path d="M5 3l5 5-5 5" stroke="currentColor" stroke-width="2" fill="none"/></svg></button>
<section id="watchTools" hidden><p id="paceNote"></p><div class="pair"><button class="outline" id="stopWatch">Take over after this sequence</button><button class="outline" id="skipWatch">Skip to recap</button></div></section>
<div id="saving"></div><div id="progress" hidden><i></i></div>
<div class="prompt" id="hint">Hover to preview. Click or press 1, 2 or 3 to play.</div>
</section></section>
<footer><div id="transport">

<button id="gameLog" class="outline" aria-haspopup="dialog">Play log</button>
<button id="replay" class="outline" title="Watch the last call again"><svg width="16" height="16" viewBox="0 0 18 18"><path fill="currentColor" d="M4 2L16 9 4 16Z"/></svg>Replay</button>
<span id="count"></span></div>
<div class="controls"><label for="speed" class="small">Play speed</label><select id="speed" aria-label="Play speed"><option value=".5">0.5×</option><option value=".75">0.75×</option><option value="1" selected>1×</option><option value="1.5">1.5×</option><option value="2">2×</option><option value="3">3×</option><option value="4">4×</option></select></div></footer>
</main>
<dialog id="coachDialog" class="panelDialog" aria-labelledby="planTitle" aria-describedby="planBlurb planMinimum">
 ${playSync}
 <div class="eyebrow">Assistant coach &nbsp; / &nbsp; <span id="planScope"></span></div>
 <h2 id="planTitle">Fast-forward game</h2>
 <div id="scopeOptions" role="group" aria-label="How much should the assistant handle?">
  <button id="shortScope" aria-pressed="true">This play</button>
  <div id="gameScopeTarget">
   <button id="gameScope" aria-pressed="false" aria-describedby="planMinimum"><svg viewBox="0 0 16 18" width="13" height="15" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="2" y="8" width="12" height="9" rx="2"/><path d="M4 8V5a4 4 0 0 1 8 0v3"/></svg>Rest of game</button>
   <span id="gameScopeHint" role="tooltip"></span>
  </div>
 </div>
 <p id="planMinimum"></p>
 <p id="planBlurb"></p>
 <div id="planChoices" role="group" aria-label="Choose an instruction"></div>
 <label id="halfScope" hidden><input type="checkbox" id="throughHalf"><span id="extendedLabel">Continue until three outs this half-inning</span></label>
 <label id="frequencyRow">Your share of calls<select id="frequency"><option value="0">0% · Hand off all</option><option value="25">25%</option><option value="50" selected>50%</option><option value="75">75%</option><option value="100">100% · Call every play</option></select></label>
 <label id="planPauseRow"><input type="checkbox" checked id="planPause"> <span id="howTo"></span></label>
 <div class="pair"><button class="outline" id="watchRun" disabled>Watch plays</button><button class="filled" id="fastRun" disabled>Skip to recap</button></div>
 <button id="coachCancel">Keep calling plays myself</button>
</dialog>
<dialog id="guide" class="panelDialog" aria-labelledby="guideTitle">
 ${playSync}
 <span id="guideName" class="eyebrow">Football  /  Quick guide</span>
 <h2 id="guideTitle">Read the field</h2>
 <p id="guideSituation"></p>
 <section id="help-baseball" hidden>
  <div class="guideLines">
   <p><strong>R, H and E</strong> show runs, hits and errors. The score counts runs. A hit belongs to the batting team. An error goes to the fielding team.</p>
   <p><strong>Read the diamond.</strong> Gold bases have runners. Three outs switch the teams. With two strikes, a regular foul ball keeps the batter alive.</p>
  </div>
  <p><strong>Reached on an error.</strong> A fielder bobbles a routine grounder, drops a fly or throws it away. An out was available. The runner is safe and the defense gets an error. E6 means the shortstop made the error.</p>
  <p><strong>Throwing risk.</strong> A long direct throw can get the runner but is harder to control. A cutoff uses a relay. A runner beating a good throw is safe without an error. A bad throw after a hit can give up another base. The original hit still counts.</p>
  <p><strong>Wild pitch or passed ball?</strong> A pitch too far out of reach gets charged to the pitcher. A playable pitch that gets away goes to the catcher. Watch the runners move up. Neither adds an error to the scoreboard.</p>
 </section>
 <section id="help-football">
 <div class="guideLines">
  <p><strong>Blue is where the play starts.</strong> During a regular play the offense moves up the field.</p>
  <p><strong>Yellow is the target.</strong> Reach it in four tries to earn a first down and four fresh tries. Near the end zone, the target is the goal line.</p>
 </div>
 <p><strong>3rd &amp; 6</strong> means the offense is on its third try and needs six more yards. If it falls short on fourth down, the other team gets the ball.</p>
 <p><strong>A sack</strong> is a tackle of the quarterback behind the blue line before a pass. The offense loses yards and uses a down.</p>
 <p><strong>Touchback</strong> means no return from the end zone. In this game, the next drive starts at the receiving team’s 25 after a kickoff or its 20 after a punt or an end zone interception.</p>
 <p><strong>Fair catch</strong> means the receiver signals before catching the punt. Play stops at the catch. On a return, the yards shown are measured from the catch to the end of the run.</p>
  <p><strong>Turnovers.</strong> A defender can intercept a pass or recover a fumble and run the other way. A pick-six is a touchdown on an interception. Watch for the new starting spot or a score.</p>
  <p><strong>Blocked kicks.</strong> The defense can block a punt, field goal or extra point. Follow the loose ball and the return. A return all the way on an extra point is worth two.</p>
  <p><strong>Flag.</strong> False starts and offside can stop a snap. A hold or pass interference can change the result. Compare lists flag risk separately from normal snap odds. When you have a choice, accept to enforce the penalty or decline to keep the play.</p>
  <p><strong>Fourth down</strong> brings a choice. Try to reach the line, punt to make the other team start farther back, or attempt a field goal for three points if you’re close enough.</p>
 <p><strong>Read the percentage label.</strong> Gaining four yards on a play can help even if it takes ten to earn a first down. Use Compare to see exactly what each percentage measures.</p>
 </section>
 <section id="help-basketball" hidden>
  <div class="guideLines">
   <p><strong>On offense</strong> call the play first. Watch the defenders move, then choose a shot or pass. Two points inside the arc, three from outside.</p>
   <p><strong>On defense</strong> choose where to put pressure. Then help cover a shooter. Pressure can force a steal, but reaching in risks a foul.</p>
  </div>
  <p><strong>Steal.</strong> A defender takes the ball before the shot. Watch the court swing toward the other basket.</p>
  <p><strong>Turnovers.</strong> Traveling, restarting a dribble after stopping, an out-of-bounds pass, charging into a defender or running out of shot time gives the other team possession. On a held ball, follow the alternating possession arrow.</p>
  <p><strong>Blocks and breaks.</strong> A blocked shot can stay loose. A steal can launch a fast break. Watch who comes up with the ball.</p>
  <p><strong>Foul trouble.</strong> Four personal fouls put a player one away from leaving. On five, a substitute comes in. Late in a close game you can foul to stop the clock, at the risk of free throws.</p>
  <p><strong>Rebound.</strong> A miss is still live. If the shooting team gets it back, they can take a quick shot or pass out for another look.</p>
  <p><strong>Shooting foul.</strong> A miss earns two or three free throws. If the basket counts, the shooter gets one extra shot. Each free throw is worth one point. The clock stops and the shooter takes them automatically.</p>
  <p><strong>Reach-in.</strong> The offense keeps the ball unless the foul earns free throws. <span id="bbBonus"></span> Overtime carries over the last period’s fouls.</p>
  <p><strong>Compare</strong> includes the risk of a steal and the chance to score at the line. A rebound leads to a new decision.</p>
 </section>
 <section id="help-volleyball" hidden>
  <div class="guideLines">
   <p><strong>Win three sets</strong> to win the match. Play to 25 in sets one through four and to 15 in the fifth. Always win by two.</p>
   <p><strong>Points and sets.</strong> The big numbers show points in this set. The smaller tally tracks sets won. At the end, the big numbers show the match result.</p>
  </div>
  <p><strong>Serve.</strong> Win the rally to score and serve next. When you win the serve back, your players rotate one position.</p>
  <p><strong>Dig, set, hit.</strong> A dig keeps their attack off the floor. The set puts the ball in reach of your hitter. A kill is a hit they can’t return.</p>
  <p><strong>Off target.</strong> An overpass goes across the net. A bad set or poor pass can leave one touch to send a free ball back. A high return gives the other team time to prepare.</p>
  <p><strong>Faults.</strong> A server on the line, a lineup out of position, touching the net during the play, hitting twice in succession or using a fourth touch can cost the rally. When a ball lands out after clipping the block, the attacking team gets the point.</p>
  <p><strong>Fast-forward</strong> lets you hand off the next rally or finish the set. Leave pauses on to coach the deciding points.</p>
 </section>
 <section id="help-soccer" hidden>
  <div class="guideLines">
   <p><strong>Two halves.</strong> Play starts at 0–0. The clock advances through midfield play and pauses for your decisions. The other team kicks off after halftime.</p>
   <p><strong>Who has the ball?</strong> Follow the ball and the numbered players. After a goal, the team that conceded restarts from midfield.</p>
  </div>
  <p><strong>Cross.</strong> Send the ball in from the wing for a teammate in front of goal. An interception gives possession to the other team.</p>
  <p><strong>Save.</strong> The keeper stops a shot on target. A shot wide or over the bar misses the goal.</p>
  <p><strong>Second chances.</strong> The post, bar, defense or a keeper’s spill can put the ball back in play. A deflection into your own net scores for the other team.</p>
  <p><strong>Restarts.</strong> After a defender sends the ball over their own end line, the attack gets a corner. A ball over the sideline gives the other team a throw-in. Offside gives the defense an indirect free kick.</p>
  <p><strong>Fouls and cards.</strong> A foul can lead to a free kick or a penalty in the box. A yellow card is a warning. A red card removes a player and leaves the team short.</p>
  <p><strong>Full time.</strong> A regular-season match can end in a draw. Use the play log to review how the goals happened.</p>
 </section>
 <button id="guideClose" class="filled">Back to the game</button>
</dialog>
<dialog id="summary" class="panelDialog" aria-labelledby="summaryTitle" aria-describedby="summaryWhy">
 ${playSync}
 <div class="eyebrow" id="summaryTag"></div>
 <h2 id="summaryTitle"></h2><p id="summaryWhy"></p><p id="summaryMinimum"></p>
 <section id="scores">
 <div><span>Before</span><strong id="thenScore"></strong><small id="thenState"></small></div>
 <svg width="24" height="22" viewBox="0 0 24 22" aria-hidden="true"><path d="M2 11h19m-7-7 7 7-7 7" stroke="currentColor" fill="none" stroke-width="2" stroke-linecap="round"/></svg>
 <div><span>Now</span><strong id="nowScore"></strong><small id="nowState"></small></div>
 <div class="scoreKey">Your team first &nbsp; · &nbsp; Opponent second</div></section>
 <ol id="events" aria-label="Calls in order" tabindex="0"></ol>
 <div id="handoff"><strong id="nextAction"></strong><span id="nextContext"></span></div>
 <div class="pair"><button id="reviewSim" class="outline">Watch sequence</button><button id="resumeGame" class="filled">Take over</button></div>
 <button id="anotherPlan" hidden>Fast-forward again</button>
</dialog>
<dialog id="forecastDialog" aria-labelledby="eventName" aria-describedby="why">
 ${playSync}
<button id="closeOdds" aria-label="Close comparison" autofocus><svg width="20" height="20" viewBox="0 0 20 20" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 4L16 16M16 4L4 16"/></svg></button>
<div class="eyebrow" id="whichPlay"></div><h2 id="eventName"></h2><p id="why"></p>
<div id="compareRows"></div></dialog>
<div id="stat-tooltip" role="tooltip" hidden></div>`;
