'use strict';

// Reconstruct the compact legacy shape explicitly. Changing only the version
// of a newly created team would incorrectly retain its larger portrait map.
function createFixtureLeague(League, options, generatorVersion = 4) {
  if (generatorVersion === 4) return League.create(options);
  const sportKey = League.sportKeyFor(options.sport);
  const [roster, total] = {
    basketball: [9, 12], soccer: [18, 22], volleyball: [13, 16],
    football: [40, 45], baseball: [22, 26], softball: [16, 20]
  }[sportKey.replace(/^(mens|womens)-/, '')];
  const portraitAssignments = {};
  function populate(prefix, count) {
    for (let i = 1; i <= count; i++) portraitAssignments[prefix + i] = null;
  }
  populate('r-', roster);
  populate('c-', 15);
  for (let i = 1; i <= 4; i++) populate('o-' + i + '-', total);
  return League.validate({
    schemaVersion: 1, generatorVersion, seed: options.seed, leagueId: options.leagueId, sportKey,
    signedIds: [], shortlistIds: [], portraitAssignments, recruitingEvents: [], recruitingHistoryComplete: true
  }, options.organization);
}
module.exports = { createFixtureLeague };
