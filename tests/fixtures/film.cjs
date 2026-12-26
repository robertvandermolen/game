'use strict';
// Pure fictional Week 7 games. No clients, accounts or service calls.
const { coachFixture, sports } = require('./coach.cjs');
const League = require('../../backend/apps_script/League.gs');
const Coach = require('../../backend/apps_script/Coach.gs');

function posted(sport, options = {}) {
  const f = coachFixture(sport, { generatorVersion: 4, ...options });
  const apply = change => Coach.apply(f.world, f.state, change);
  apply({ stage:'pregame', step:'start', starterIds:f.state.gameDay.starterIds });
  for (let i = 0; i < 8; i++) {
    const g = f.state.coach.game;
    apply({ stage:'call', step:'choose', index:i, eventIndex:g.tape.length,
      optionId:g.pending.options[i % g.pending.options.length].id });
  }
  const g = f.state.coach.game;
  apply({ stage:'call', step:'delegate', scope:'game', plan:0, frequency:0, returnClose:false,
    index:8, eventIndex:g.tape.length, watch:false });
  f.state = League.apply(f.state, f.org, {type:'coach', change:{stage:'finish', step:'finish'}});
  return f;
}

function practice(film, clip = film.clips[0], index = 0) {
  return { stage:'review', step:'review', version:film.version, gameId:film.gameId,
    recording:film.recording, clipId:clip.id, emphasisId:clip.emphases[index].id };
}
function schedule(f, clip, index) {
  f.state = League.apply(f.state, f.org, {type:'coach', change:practice(f.state.coach.film, clip, index)});
  return f;
}

module.exports = { sports, posted, practice, schedule };
