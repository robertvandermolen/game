// The view keeps only a working copy of this round's picks. Fields, played
// games, prediction versions and completion come from the saved projection.
import "./bracket.js?v=20261228-playoffs";
import { escapeText as esc } from "./athletic-type.js?v=20261221-week2";
import { renderLogo, renderSportIcon } from "./branding.js?v=20261221-week2";
import { sportLabel } from "./catalog.js?v=20261220-leagues";
import { helpTerm, statTerm } from "./stat-help.js?v=20261228-training";
import { simulationCard } from "./simulation.js?v=20261228-playoffs";
import { renderWeekStatus } from "./week-status.js?v=20261224-completion";
import { workingButton, workingNotice } from "./working.js?v=20261223-progress";

const regions = ["North", "East", "South", "West"];
const rounds = ["Opening round", "League finals", "National semifinals", "National championship"];
const editions = ["Original bracket", "After opening round", "After league finals", "Before championship"];
const offsets = globalThis.BracketCore.starts;
const slots = Array.from({length: 11}, (_, i) => i);
const title = i => i < 4 ? regions[i] + " · Opener" : i < 8 ? regions[i-4] + " · Final" :
  i < 10 ? "Semifinal " + (i-7) : "National final";
const known = id => typeof id === "string" && id.length > 0;
const pct = (n, size) => (100*n/size).toFixed(1) + "%";
const count = (n, noun) => n + " " + noun + (n === 1 ? "" : "s");
const button = (action, text, cls = "") =>
  `<button type="button" class="po-btn ${cls}" data-po="${action}">${text}</button>`;
const close = text => button("close", text || "Close ×", "po-quiet");
const track = (hits, size) => `<div class="po-track" aria-hidden="true"><i data-po-width="${100 * hits / size}"></i></div>`;
const label = text => `<span class="po-label">${text}</span>`;
const logo = id => `<span class="po-mark" data-po-mark="${esc(id)}" aria-hidden="true"></span>`;
// Draw the trophy at any scale, including when device emoji aren't available.
const cup = `<svg class="po-cup" viewBox="0 0 76 76" fill="none" aria-hidden="true">
  <path d="M19 15H5c0 14 5 23 22 23m30-23h14c0 14-5 23-22 23" stroke="#efac46" stroke-width="5"/>
  <path fill="#f2ac42" d="M34 42h8l2 12 10 6v6H22v-6l10-6z"/>
  <path fill="#ffd479" d="M16 8h44c0 22-7 38-22 38S16 30 16 8"/>
  <path fill="#f5b049" d="M38 46c15 0 22-16 22-38H47c0 18-1 29-9 38"/>
  <path d="M15 8h46M23 62h30" stroke="#fff1c5" stroke-width="5" stroke-linecap="round"/>
  <path fill="#fff6d9" d="m38 15 3.3 7 7.7 1-5.6 5.5 1.3 7.5-6.7-3.6-6.7 3.6 1.3-7.5L27 23l7.7-1z"/>
  <path fill="#a36b2b" d="M18 65h40v5H18z"/></svg>`;

function comparison(field, pair) {
  const {teams, metrics, sportKey} = field;
  const [a,b] = pair.map(id => teams[id]);
  const qualifiers = field.regions.flat().map(id => teams[id]);
  const head = team => `<div>${logo(team.id)}<h2>${esc(team.name)}</h2>
    <p>${helpTerm("#" + team.seed + " seed", {name:"Regional seed",description:"Final place in the league. First place earns a bye."})}
      · ${statTerm(team.rec,"record",sportKey)}</p></div>`;
  function row(m, j, deep) {
    const values = [a.stats[j], b.stats[j]];
    const both = values.every(Number.isFinite);
    const max = Math.max(...values.map(v => Number.isFinite(v) ? Math.abs(v) : 0));
    const parts = [m.help];
    if (!/(?:lower|higher) is better/i.test(m.help)) parts.push(m.dir < 0 ? "Lower is better." : "Higher is better.");
    for (const team of [a,b]) {
      if (team.samples?.[j]) parts.push(team.short + " · " + team.samples[j]);
    }
    const heading = helpTerm(m.label + (m.dir < 0 ? " ↓" : ""), {name:m.label,description:parts.join(" ")});
    function item(v, side) {
      if (!Number.isFinite(v)) return '<span class="po-na">Unavailable</span>';
      const shown = v.toFixed(m.decimals) + esc(m.suffix || "") + (m.id === "form" ? " / 5" : "");
      const better = both && (v - values[1-side]) * m.dir > 0;
      const rank = 1 + qualifiers.filter(t => Number.isFinite(t.stats[j]) && (t.stats[j]-v) * m.dir > 0).length;
      const bar = both && max && values.every(x => x >= 0) ?
        `<i data-po-width="${v/(m.id === "form" ? 5 : max)*100}"></i>` : "";
      return `<b class="${better ? "po-mint" : ""}">${shown}${deep ? label("#"+rank) : bar}</b>`;
    }
    return `<div class="po-stat">${item(values[0],0)}<span>${heading}</span>${item(values[1],1)}</div>`;
  }
  const recent = team => `<div class="po-form">${[...team.recent].map(c =>
    `<b class="po-${c === "W" ? "mint" : c === "L" ? "red" : "gold"}">${esc(c)}</b>`).join("")}</div>`;
  const meetings = a.meetings?.[b.id];
  const history = meetings ? `<p class="po-centered">${esc(a.short)} against ${esc(b.short)}<br>
      ${helpTerm(meetings, {name:"Head-to-head record",description:
        "Regular-season meetings, oldest first. The first team's score is listed first. W means win, L means loss" +
        (/soccer$/.test(sportKey) ? " and D means draw." : ".")})}</p>` : "";
  const inputs = `<details class="po-inputs"><summary>Inputs and sample sizes</summary>
    ${metrics.map((m,j) => `<div><b>${helpTerm(m.label,{name:m.label,description:m.help})}</b>${[a,b].map(team =>
      `<p>${esc(team.short)} · ${esc(team.samples?.[j] || "Unavailable")}</p>`).join("")}</div>`).join("")}</details>`;
  return `<div class="po-versus po-names">${head(a)}${head(b)}</div>
    ${metrics.slice(0,6).map((m,j) => row(m,j,false)).join("")}
    <p class="po-small po-centered">Green marks the stronger number. ↓ Lower is better.</p>
    <details class="po-deep"><summary>Deeper comparison</summary>
      <div class="po-versus">${[a,b].map(t => `<strong>${esc(t.short)}</strong>`).join("")}</div>
      <div class="po-stat">${recent(a)}<span>${statTerm("Last five","recentForm",sportKey)}<br>Oldest first</span>${recent(b)}</div>
      ${history}
      <p class="po-small po-centered">Regular season · ${helpTerm("Ranks among 12 qualifiers", {name:"Tournament rank",
        description:"One plus the number of qualifying teams with a stronger recorded value. Tied values share a rank. Missing values are excluded."})}
        · #1 is best</p>
      ${metrics.map((m,j) => row(m,j,true)).join("")}${inputs}
    </details>`;
}

function standingRows(field) {
  return `<div class="po-standings">${field.standings.map((id,j) => {
    const t = field.teams[id];
    return `<div class="po-standing${id === "student" ? " po-you" : ""}">
      <span>${j+1}</span>${logo(id)}<b>${esc(t.name)}</b><strong>${statTerm(t.rec, "record", field.sportKey)}</strong>
    </div>`;
  }).join("")}</div>`;
}

// Build a read-only representation from a projected record. Keeping the
// template pure lets the dashboard and student view use the same evidence.
export function playoffView(record, {readOnly = false, review, blocked = false} = {}) {
  const state = record.league.playoffs;
  const {stage, picks, versions, results, recap} = state;
  const field = stage < 0 ? state.preview : state.field;
  const {teams, sportKey} = field;
  const name = id => esc(teams[id].short || teams[id].nickname);
  const position = field.standings.indexOf("student") + 1;
  const identity = `<div class="po-label po-row po-identity"><span class="po-mark" data-po-sport aria-hidden="true"></span>
    Week 14 &nbsp;/&nbsp; ${esc(sportLabel(sportKey))} &nbsp;/&nbsp; Bracket challenge</div>`;
  const complete = stage === 4;
  const status = renderWeekStatus(14, {completedWeeks:record.progression?.completedWeeks,confirmed:complete,
    detail:"The tournament and all predictions are final. You can review the bracket and every saved version."});
  const locked = readOnly || blocked;
  if (stage < 0) {
    const preview = {...field, teams:Object.values(teams)};
    const setup = simulationCard("postseason", {
      preview, roster:record.league.roster, review, blocked, readOnly, title:"Finish the regular season",
      kicker:"North · " + count(field.remaining,"game") + " left for your team",
      action:button("finish", "Finish Regular Season →","po-primary")
    });
    return {main:() => `${status}<div class="po-intro"><div>${identity}
      <h1>Can we make the playoffs?</h1>
      <p>First place earns a bye. Second plays third. You’ll pick all 11 winners even if your team misses the cut.</p>
      </div></div><div class="po-run-in">
        <section><h2>North standings</h2>${standingRows(field)}<p class="po-small">The top three qualify.</p></section>
        ${setup}</div>`};
  }

  const pair = i => globalThis.BracketCore.pair(field, picks, i);
  const frozen = i => globalThis.BracketCore.frozen(state,i);
  const revised = i => stage > 0 && !results[i] && known(picks[i]) && !frozen(i);
  const missing = slots.filter(i => !known(picks[i]));
  const ready = missing.find(i => pair(i).every(known));
  const changed = slots.filter(revised).length;
  const left = 11 - results.length;
  const previous = versions[stage - 1];
  const champion = picks[10];
  const recordText = statTerm(teams.student.rec,"record",sportKey);
  const standing = position > 3 ? "Eliminated" : position === 1 ? "First-round bye" : "Qualified";
  const loss = results.findIndex((r,i) => r.winner !== "student" && pair(i).includes("student"));
  const outcome = loss >= 0 ? "Lost in " + (loss < 4 ? "opener" : loss < 8 ? "league final" :
    loss < 10 ? "semifinal" : "national final") : complete && champion === "student" ? "National champions" : standing;
  const teamLine = `North #${position} · ${outcome}`;
  const accuracy = results.filter(r => r.pick === r.winner).length;
  const last = stage ? results.slice(offsets[stage - 1]) : [];
  const perfect = stage > 0 && last.every(r => r.pick === r.winner);
  const nextLabel = stage ? "Replace Pick →" : missing.length === 11 ? "Start picking →" : "Next matchup →";
  const simulate = () => simulationCard("tournament", {
    readOnly:locked, action:button("simulate", stage ? "Simulate Next Round →" : "Simulate Round →",
      "po-primary" + (perfect ? " po-go-win" : ""))
  });

  function standings() {
    const games = field.fixtures.filter(g => [g.homeId,g.awayId].includes("student"));
    const title = position === 1 ? "You earned a first-round bye!" : position <= 3 ?
      "You made the playoffs!" : "Your season ends here";
    return `<div class="po-stack">
      <div class="po-verdict ${position <= 3 ? "po-perfect" : ""}">${logo("student")}${label("North · Final standings")}
        <h2>${title}</h2><p>${name("student")} · ${recordText} · #${position}</p></div>
      ${standingRows(field)}
      <p>${position > 3 ? "You’re out of the tournament, but you still pick all 11 winners." :
        position === 1 ? "Your team goes straight to the North final." : "Your team plays in the North opener."}
        ${esc(field.tiebreak)}</p>
      ${games.length ? `<details><summary>Your last ${count(games.length,"game")}</summary>
        ${games.map(g => `<div class="po-row po-history"><span>${name(g.awayId)} at ${name(g.homeId)}</span>
          <b>${g.awayScore}–${g.homeScore}</b></div>`).join("")}</details>` : ""}
      ${button("close", "View bracket →", "po-primary")}
    </div>`;
  }

  function tally() {
    if (!stage) return "";
    return `<div class="po-tally"><strong class="po-mint">✓ ${accuracy} correct</strong>
      <strong class="po-red">✕ ${results.length-accuracy} missed</strong><span>${left} left</span>
      <div class="po-ticks" aria-hidden="true">${slots.map(i => {
        const r = results[i], hit = r && r.pick === r.winner;
        return `<i class="${!r ? "" : hit ? "po-hit" : "po-miss"}" title="${title(i)}">${!r ? "·" : hit ? "✓" : "✕"}</i>`;
      }).join("")}</div></div>`;
  }
  function slot(id,i,j) {
    if (!known(id)) {
      const from = i < 8 ? "Opener" : i < 10 ? regions[(i-8)*2+j] : "Semi " + (j+1);
      return `<span class="po-slot po-hint">${from} winner</span>`;
    }
    const winner = picks[i], r = results[i];
    const style = winner === id ? "po-win" : known(winner) ? "po-lost" : id === "student" ? "po-mine" : "";
    return `<span class="po-slot ${style}"><em>${teams[id].seed}</em>${logo(id)}<span>${name(id)}</span>
      <b>${r ? r.scores[j] : winner === id ? "✓" : ""}</b></span>`;
  }
  function match(i,flash) {
    const ids = pair(i), active = ids.every(known), r = results[i], hit = r && r.pick === r.winner;
    const kind = r ? hit ? "hit" : "miss" : frozen(i) ? "frozen" : revised(i) ? "revised" :
      !active ? "pending" : stage ? "fix" : known(picks[i]) ? "chosen" : "active";
    const note = r ? (hit ? "✓ Correct" : "✕ Missed") + " · " + name(r.pick) :
      kind === "frozen" ? "🔒 Locked · " + name(picks[i]) :
      kind === "revised" ? (readOnly ? "✎ Changed this round" : "✎ EDIT PICK") :
      !active ? (stage ? "Waiting for winner" : "Waiting for picks") :
      stage ? (readOnly ? "Replacement needed" : "! REPLACE PICK") :
      readOnly ? known(picks[i]) ? "Selected" : "Awaiting pick" : known(picks[i]) ? "Change pick" : "Compare &amp; pick";
    const win = r ? `<span class="po-winner">${name(r.winner)} win${/penalties/.test(r.extra) ? " on penalties" : ""}</span>` : "";
    const description = ids.map((id,j) => known(id) ? esc(teams[id].name) + (r ? " " + r.scores[j] : "") : "undecided").join(" versus ");
    return `<div class="po-match po-${kind} po-m${i}${flash === i ? " po-arrival" : ""}">
      ${label(title(i))}
      <button type="button" data-po="match/${i}" aria-label="${title(i)} · ${description}${r ? " · Winner " + name(r.winner) : ""} · ${note}">
        ${ids.map((id,j) => slot(id,i,j)).join("")}${win}</button>
      <span class="po-caption">${note}</span></div>`;
  }
  function main(flash) {
    const n = missing.length;
    const headline = complete ? name(champion)+" win the title!" : stage ? rounds[stage] : "Build your bracket";
    const help = complete ? `Original bracket · ${statTerm(pct(recap.original,11),"accuracy",sportKey)}
      &nbsp; With updates · ${statTerm(pct(recap.updated,11),"accuracy",sportKey)}` :
      readOnly ? "Read-only bracket. Open a matchup to compare teams and review predictions." :
      !stage ? "Open a matchup, compare the teams and pick all 11 winners. After the first round, only eliminated picks can change." :
      n ? "Replace eliminated picks in gold. Purple picks stay editable until you simulate." :
      changed ? "Review the purple picks. They lock when you simulate the next round." :
      "Every remaining pick is locked. Simulate the next round when you’re ready.";
    const counter = complete ? '<b class="po-mint">All 11 games final</b>' :
      `<b>${left-n} / ${left} ${stage ? "remaining " : ""}picks</b>${track(left-n,left)}
       <span class="po-hint">${stage ? "Version " + (stage+1) : rounds[0]} · ${count(offsets[stage+1]-offsets[stage],"game")}</span>`;
    const action = complete ? button("recap", "Bracket recap", "po-primary") : locked ? "" :
      n ? button("match/" + ready, nextLabel, stage ? "po-replace" : "po-primary") : simulate();
    const alerts = `${stage && n ? `<div class="po-note"><strong>${count(n,"replacement")} left</strong>
        <span>Next up · ${title(ready)} · ${name(previous[ready])} eliminated</span></div>` : ""}
      ${changed ? `<div class="po-note po-editor"><strong>✎ Changed this round · ${changed}</strong>
        <span>${readOnly ? "Purple picks can still change." : "Open a purple matchup to edit your pick."}</span></div>` : ""}`;
    return `${status}<div class="po-intro"><div>${identity}<h1>${headline}</h1><p>${help}</p></div>
      <div class="po-row po-badge">${logo("student")}<div><b>${name("student")} · ${recordText}</b><p>${teamLine}</p></div></div></div>
      <div class="po-row po-status"><div class="po-row" role="status">${counter}</div>
        <div class="po-row">${button("rules","Rules","po-quiet")}${action}</div></div>
      ${alerts}${tally()}
      <div class="po-board">
        ${slots.slice(0,10).map(i => match(i,flash)).join("")}
        <div class="po-national">
          <div class="po-crown${flash === "champion" ? " po-arrival" : ""}">${known(champion) ? logo(champion) : cup}
            ${label(complete ? "Champion" : "Your champion")}${known(champion) ? `<h2>${name(champion)}</h2>` : ""}</div>
          ${match(10,flash)}
        </div>
      </div>
      <div class="po-row po-foot"><span>${stage ? "✓ Correct pick &nbsp; ✕ Missed pick &nbsp; · &nbsp; Open a result to review." :
        "The #1 seed in each region gets a bye. Winners advance toward the center."}</span>
      <div class="po-row">${stage ? button("results","Last round","po-quiet") : ""}
        ${stage && !complete ? button("versions","Saved picks","po-quiet") : ""}
        ${button("standings","North standings","po-quiet")}</div></div>`;
  }

  function inspect(i) {
    const ids = pair(i), r = results[i];
    const header = `<div class="po-row">${label(title(i)+" · Team comparison")}${close()}</div>`;
    if (!ids.every(known)) {
      const source = i < 8 ? i-4 : (i < 10 ? 4+2*(i-8) : 8) + (known(ids[0]) ? 1 : 0);
      const message = frozen(i) ? `🔒 ${name(picks[i])} are still in. This pick is locked. ` : "";
      return `<div class="po-stack">${header}<p>${message}Waiting for a pick in ${title(source)}.</p>
        ${button("match/"+source,"Go to matchup →","po-primary")}</div>`;
    }
    const note = !stage || r || frozen(i) ? "" : revised(i) ?
      `<div class="po-note po-editor"><b>Changed this round</b><span>${name(previous[i])} → ${name(picks[i])}. Editable until simulation.</span></div>` :
      `<div class="po-note"><b>Replacement required</b><span>${name(previous[i])} were eliminated.</span></div>`;
    let controls;
    if (r) {
      const winner = ids.indexOf(r.winner);
      const hit = r.pick === r.winner;
      controls = `<div class="po-call ${hit ? "po-hit" : "po-miss"}">${hit ? "✓ Correct" : "✕ Missed"} · Your pick · ${name(r.pick)}</div>
        <p class="po-centered">${name(r.winner)} beat ${name(ids[1-winner])} ${r.scores[winner]}–${r.scores[1-winner]}${esc(r.extra)}.</p>`;
    } else if (frozen(i) || locked) {
      controls = `<div class="po-call">${frozen(i) ? "🔒 Locked" : "Pick"} · ${known(picks[i]) ? name(picks[i]) : "Pending"}</div>`;
    } else {
      controls = `<h3 class="po-centered">Who advances?</h3><div class="po-versus po-choices">${ids.map((id,j) =>
        button("pick/"+i+"/"+j, "Pick "+name(id)+(id === picks[i] ? " ✓" : ""), id === picks[i] ? "po-primary" : "")
      ).join("")}</div>`;
    }
    return `${header}${note}${comparison(field,ids)}${controls}`;
  }

  function resultCard(r, i) {
    const [a,b] = pair(i);
    const hit = r.winner === r.pick;
    return `<div class="po-result ${hit ? "po-hit" : "po-miss"}">
      <div class="po-row po-result-head">${label(title(i))}<b>${name(r.winner)} win${esc(r.extra)}</b></div>
      <div class="po-score">
        <span class="${a === r.winner ? "po-victor" : ""}">${logo(a)}${name(a)}</span>
        <strong>${r.scores[0]}–${r.scores[1]}</strong>
        <span class="${b === r.winner ? "po-victor" : ""}">${name(b)}${logo(b)}</span>
      </div>
      <div class="po-row po-verdict-line"><b><i>${hit ? "✓" : "✕"}</i>${hit ? "Correct" : "Missed"}</b>
        <span>Your pick · <b>${name(r.pick)}</b></span></div>
    </div>`;
  }
  function resultsPanel() {
    const hits = last.filter(r => r.winner === r.pick).length;
    const headline = complete ? perfect ? "You called it!" : "Title pick missed" :
      perfect ? "Perfect round!" : hits ? hits+" of "+last.length+" correct" : "Round missed";
    const summary = complete ? name(champion)+" win the championship!" : perfect ?
      hits+" for "+hits+" · Every pick correct" : hits ? (last.length-hits)+" missed · "+count(left,"game")+" left" :
      "0 of "+last.length+" correct. The bracket is still open.";
    const burst = perfect ? `<div class="po-burst" aria-hidden="true">${"<i></i>".repeat(54)}</div>` : "";
    const action = complete ? button("recap", "See bracket recap →", "po-primary" + (perfect ? " po-go-win" : "")) :
      locked ? "" : missing.length ? `<div class="po-note"><b>${count(missing.length,"replacement")} required</b>
        <span>${title(ready)} · ${name(previous[ready])} eliminated</span></div>
        ${button("match/"+ready, "Replace Pick →","po-replace")}` :
      (perfect ? "" : `<p class="po-small po-centered">${changed ? "You can still edit your purple picks." :
        "No replacements needed. Your remaining picks are still in."}</p>`) + simulate();
    return `<div class="po-results">
      <div class="po-verdict ${perfect ? "po-perfect" : !hits ? "po-zero" : ""}">${burst}
        ${complete ? logo(champion) : ""}${label(rounds[stage-1] + " · Final")}<h2>${headline}</h2><p>${summary}</p></div>
      ${last.map((r,j) => resultCard(r, offsets[stage-1]+j)).join("")}
      ${tally()}${action}${close("View bracket")}
    </div>`;
  }
  function versionRows() {
    return versions.map((v,j) => {
      const start = offsets[j], subset = v.slice(start), report = recap?.versions[j];
      const score = report ? report.correct+"/"+report.total+" · "+pct(report.correct,report.total) :
        count(subset.length, "pick");
      const text = !j ? "All 11 original predictions" : report ?
        report.changed+" changed · The previous version got "+report.previous+" of these "+report.total+" right." :
        "Replacements marked in purple";
      return `<details class="po-version">
        <summary>${editions[j]} <b>${score}</b></summary>
        ${report ? track(report.correct,report.total) : ""}
        <p class="po-small">${text}</p>
        <div class="po-version-row">${label("Matchup")}${label("Pick")}${label("Winner")}</div>
        ${subset.map((id,k) => {
          const i = k+start, winner = results[i]?.winner;
          const edited = j && id !== versions[j-1][i];
          return `<div class="po-version-row"><span>${title(i)}</span>
            <span class="${edited ? "po-purple" : ""}">${edited ? "✎ " : ""}${name(id)}</span>
            <b class="${winner ? winner === id ? "po-mint" : "po-red" : "po-hint"}">
              ${winner ? (winner === id ? "✓ " : "✕ ") + name(winner) : "Pending"}</b></div>`;
        }).join("")}
      </details>`;
    }).join("");
  }
  function summary() {
    const {original,updated,delta} = recap;
    const change = delta === 0 ? "Same total after revisions" :
      Math.abs(delta)+" "+(delta > 0 ? "more" : "fewer")+" correct pick"+(Math.abs(delta) === 1 ? "" : "s")+" after revisions";
    return `<div class="po-stack po-recap"><div class="po-row">${label("Tournament recap")}${close()}</div>
      <div class="po-row po-champion">${logo(champion)}<div><h2>${esc(teams[champion].name)} win the title</h2>
        <p>Original pick · ${name(versions[0][10])}<br>Final pick · ${name(results[10].pick)}</p></div></div>
      ${tally()}<h2>${change}</h2>
      <div class="po-versus">${[original,updated].map((num,j) => `<div class="po-box">
        ${label(j ? "With updates" : "Original bracket")}
        <strong class="${j ? "po-mint" : ""}">${statTerm(pct(num,11),"accuracy",sportKey)}</strong>${num} of 11</div>`).join("")}</div>
      <p class="po-small">Both totals cover all 11 games. Updates use the last pick saved before each game.</p>
      <h3>How each version finished</h3>
      <p class="po-small">Only games still ahead count here. Expand a version to see the picks, replacements and winners.</p>
      ${versionRows()}${button("close","See completed bracket","po-primary")}</div>`;
  }
  function panel(kind, i) {
    switch (kind) {
      case "match": return inspect(i);
      case "standings": return standings();
      case "results": return resultsPanel();
      case "recap": return summary();
      case "versions": return `<div class="po-stack"><div class="po-row"><h2>Saved picks</h2>${close()}</div>
        <p>Each version shows the picks submitted before that round.</p>${versionRows()}</div>`;
      case "rules": return `<div class="po-stack"><h2>Bracket challenge</h2>
        <p>In each league, #2 plays #3. The winner faces #1. Four league champions compete for the national title.</p>
        <p>Open a matchup to compare teams. Pick all 11 winners before you simulate. Each simulation saves your picks and resolves one entire round.</p>
        <p>After that, surviving picks lock, even when the opponent changes. Replace eliminated picks in gold. Purple picks stay editable until you simulate again.</p>
        <p>Each version counts only the games still ahead. You get credit for picking the winner of a game, even if the opponent changes.</p>
        ${button("close","Back to bracket","po-primary")}</div>`;
    }
  }
  return {main,panel};
}

// The same markup and bindings serve instructor inspection without any write
// callbacks. The page controller owns the save queue, retries and navigation.
export function renderPlayoffs(container, record, options = {}) {
  const {readOnly, blocked, loadSvg} = options;
  const state = {...record.league.playoffs};
  const field = state.stage < 0 ? state.preview : state.field;
  const local = {...record, league:{...record.league, playoffs:state}};
  const images = new Map();
  let view, disposed = false, pending = false, failed = false, revision = 0, saving = false;
  container.innerHTML = `<section class="po" aria-label="Bracket challenge">
    <div class="po-inner"></div><div class="po-save"></div>
    <dialog class="po-dialog"><div class="po-panel" tabindex="-1" autofocus></div><div class="po-save"></div></dialog></section>`;
  const body = container.querySelector(".po-inner");
  const modal = container.querySelector(".po-dialog");
  const panel = modal.querySelector(".po-panel");
  const notice = () => {
    if (disposed) return;
    const message = failed ? '<p role="alert">Save unconfirmed. Use Retry to continue.</p>' : saving ? workingNotice("Saving picks…") : "";
    container.querySelectorAll(".po-save").forEach(n => {
      n.innerHTML = modal.contains(n) === modal.open ? message : "";
    });
  };
  function paint(root) {
    root.querySelectorAll("[data-po-mark],[data-po-sport]").forEach(node => {
      const id = node.dataset.poMark;
      const team = field.teams[id];
      if (!images.has(id)) {
        const art = {decorative:true,loadSvg};
        images.set(id, (team ? renderLogo(team.logoId,team,art) : renderSportIcon(field.sportKey,art))
          .catch(() => team ? esc(team.name.slice(0,1)) : ""));
      }
      images.get(id).then(svg => { if (!disposed && root.contains(node)) node.innerHTML = svg; });
    });
    root.querySelectorAll("[data-po-width]").forEach(node => { node.style.width = node.dataset.poWidth + "%"; });
    root.querySelectorAll(".po-burst i").forEach((node,n) => {
      node.style.left = (n*37 % 100) + "%";
      node.style.animationDelay = (n*17 % 70)/100 + "s";
    });
    root.querySelectorAll("[data-po]").forEach(node => node.addEventListener("click", () => handle(node)));
  }
  function draw(flash) {
    view = playoffView(local,options);
    body.innerHTML = view.main(flash);
    paint(body);
  }
  function show(kind,i) {
    panel.innerHTML = view.panel(kind,i);
    modal.setAttribute("aria-label", kind === "match" ? title(i) : ({
      results:"Round results",standings:"Final standings",rules:"Bracket rules",versions:"Saved picks",recap:"Tournament recap"
    })[kind]);
    paint(panel);
    if (!modal.open) modal.showModal();
    else panel.focus({preventScroll:true});
    modal.scrollTop = 0;
    notice();
  }
  function failure() {
    if (disposed) return;
    failed = true;
    if (modal.open) modal.close();
    notice();
  }
  async function trackSave(submit) {
    const request = ++revision;
    saving = true;
    notice();
    try { await submit(); }
    catch { if (request === revision) failure(); }
    finally { if (request === revision) { saving = false; notice(); } }
  }
  function choose(i,j) {
    const target = globalThis.BracketCore.pair(field,state.picks,i)[j];
    if (globalThis.BracketCore.frozen(state,i) || state.results[i]) return;
    modal.close();
    if (target === state.picks[i]) return;
    state.picks = globalThis.BracketCore.choose(state,i,target);
    draw(i < 4 ? i+4 : i < 8 ? 8+Math.floor((i-4)/2) : i < 10 ? 10 : "champion");
    body.querySelector('[data-po="match/'+i+'"]')?.focus({preventScroll:true});
    return trackSave(() => options.save(state.picks.slice()));
  }
  async function handle(control) {
    if (disposed || pending) return;
    const [kind,i,j] = control.dataset.po.split("/");
    if (kind === "close") { modal.close(); return; }
    if (!["pick","finish","simulate"].includes(kind)) { show(kind,Number(i)); return; }
    if (readOnly || blocked || failed) return;
    if (kind === "pick") return choose(+i,+j);
    pending = true;
    const restore = workingButton(control, kind === "finish" ? "Finishing season…" : "Simulating round…");
    try {
      if (kind === "finish") await options.finish(control);
      else await options.simulate(state.picks.slice(),control);
    } catch { failure(); }
    finally { pending = false; restore(); }
  }
  modal.addEventListener("cancel", event => { if (pending) event.preventDefault(); });
  modal.addEventListener("close", notice);
  draw();
  if (options.restoring && !readOnly) void trackSave(() => options.restoring);
  if (options.reveal && !readOnly && state.stage >= 0) {
    body.querySelector("[data-week-complete]")?.scrollIntoView?.({block:"start"});
    show(state.stage ? "results" : "standings");
  }
  return () => { disposed = true; if (modal.open) modal.close(); };
}
