/* Week 13 participation is scoped to a single scheduled fixture. Keep
 * the pre-management lineup and the confirmed playing-time plan intact. */
var WorkloadCore = (function () {
  'use strict';
  function fail(message) {
    const e = new Error(message || 'Check the workload plan against the saved roster.');
    e.code = e.leagueCode = 'VALIDATION';
    throw e;
  }
  function check(roster, orders) {
    if (!Array.isArray(orders) || orders.length !== 3 ||
        new Set(orders.map(o => o?.id)).size !== 3 ||
        orders.some(o => !o || !roster.some(p => p.id === o.id) ||
          ![0,1,2,3].includes(o.level))) fail();
  }
  function replacements(roster, ids, orders, plan) {
    const usage = plan?.usageAdjustment || plan;
    check(roster,orders);
    // Keep ordinary starters in their slots. For each rest or reduced
    // stint reserve a distinct eligible teammate before allowing kickoff.
    const choices = orders.filter(o => o.level < 2)
      .sort((a,b) => Number(b.id === usage?.starterId) - Number(a.id === usage?.starterId));
    const reserves = roster.filter(p => !ids.includes(p.id));
    return choices.map(order => {
      const id = order.id;
      const pos = roster.find(p => p.id === id).position;
      const available = reserves.filter(p => p.position === pos);
      const sub = available.find(p => usage?.starterId === id && p.id === usage.reserveId) ||
        available.find(p => p.id !== usage?.reserveId) || available[0];
      if (!sub || !ids.includes(id)) fail('A same-position replacement is required for this workload.');
      reserves.splice(reserves.indexOf(sub),1);
      return {order,sub};
    });
  }
  function lineup(world, ids, orders, plan) {
    const next = ids.slice();
    for (const {order,sub} of replacements(world.roster,ids,orders,plan)) {
      if (order.level === 0) next[ids.indexOf(order.id)] = sub.id;
    }
    return next;
  }
  function apply(input,orders) {
    const players = input.players[0];
    check(players,orders);
    for (const {id,level} of orders) {
      if (input.starters[0].includes(id) !== (level > 0)) fail();
      // This is the effective instruction, including any availability
      // limit. It is sufficient for client-side calls and replay.
      players.find(p => p.id === id).workload = level;
    }
  }
  function form(input,values,orders,regulars) {
    // Adjust the existing per-skill fixture form exactly once, before
    // play. The resulting bounded values are frozen for the recording.
    check(input.players[0],orders);
    function shift(id,delta) {
      if (!Number.isFinite(delta)) fail();
      const i = input.players[0].findIndex(p => p.id === id);
      values[0][i] = values[0][i].map(v =>
        Math.round(1000 * Math.max(-1,Math.min(1,v + delta))) / 1000);
    }
    for (const {id,level,formDelta} of orders) if (level > 0) shift(id,formDelta);
    if (regulars) {
      for (const {order,sub} of replacements(input.players[0],regulars,orders,input.usageAdjustment)) {
        // The starter's usual reserve may already be playing substantial
        // minutes. Apply only that player's exposure to an expanded role.
        const id = order.level===0 ? input.starters[0][regulars.indexOf(order.id)] : sub.id;
        if (order.reserveForm?.[id] !== undefined) shift(id,order.reserveForm[id]);
      }
    }
    return values;
  }
  return {lineup,apply,form};
}());
if (typeof module !== 'undefined' && module.exports) module.exports = WorkloadCore;
