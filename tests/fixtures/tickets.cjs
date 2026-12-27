'use strict';
// Nonplayable fictional checkpoint. All previous assignments and both
// tactical breaks use their normal rules before this fixture is returned.
const {prepared,Fixtures,sports,kickoff,resume,delegate,finish} = require('./game-plan.cjs');
function ready(sport, options = {}, rules = Fixtures) {
  const f = prepared(sport,options,rules);
  const current = () => rules.project10(f.world,f.state).next;
  for (let i=0; i<2; i++) {
    rules.apply(f.world,f.state,kickoff(current(),'simulate',65),10);
    rules.apply(f.world,f.state,resume(current(),35),10);
  }
  rules.validate(f.world,f.state);
  return f;
}
module.exports = {ready,Fixtures,sports,kickoff,resume,delegate,finish};
