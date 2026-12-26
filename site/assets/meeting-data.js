/* Version 2 report composition. The same reader runs in Apps Script and
 * the browser. A selection can reference only the frozen, ordered options. */
var MeetingData = (function () {
  'use strict';
  var keys = { 4: ['team', 'game', 'signing', 'lineup', 'usage', 'plan'],
    8: ['team', 'ranking', 'defend', 'reconsider', 'plan'] };
  function fail() {
    var e = new Error('Choose available evidence for this meeting and check the fan question and plan.');
    e.leagueCode = e.code = 'VALIDATION';
    throw e;
  }
  function object(x) { return !!x && typeof x === 'object' && !Array.isArray(x); }
  function choices(bank, group, ids) {
    var parent = bank.week === 4 ? 'usage' : 'reconsider';
    return group.options.filter(function (item) { return !item.dependsOn || item.dependsOn === ids[parent]; });
  }
  function resolve(bank, ids, complete) {
    if (!object(bank) || bank.version !== 2 || !keys[bank.week] || !object(ids) ||
        Object.keys(ids).some(function (key) { return key !== 'fan' && keys[bank.week].indexOf(key) < 0; })) fail();
    var selected = {}, panels = [], fans = [], pending = [];
    bank.groups.forEach(function (group) {
      var key = group.key, id = ids[key];
      var item = choices(bank, group, ids).find(function (o) { return o.id === id; });
      if (!item && id !== undefined) fail();
      if (!item) pending.push(key);
      selected[key] = item;
      if (key === 'plan' || key === 'signing') return;
      if (item && item.fan) fans.push({ id: key, text: item.fan, panel: panels.length });
      panels.push(item && item.panel || null);
    });
    var fan = fans.find(function (f) { return f.id === ids.fan; });
    if (!fan && ids.fan !== undefined) fail();
    if (!fan) pending.push('fan');
    if (complete && pending.length) fail();
    return { selected: selected, panels: panels, fans: fans, fan: fan, pending: pending };
  }
  function compose(bank, ids, confirmed) {
    var result = resolve(bank, ids, confirmed), selected = result.selected;
    var panels = result.panels.map(function (panel, index) {
      var signing = index === 2 && selected.signing;
      if (!panel && !signing) return null;
      var p = Object.assign({}, panel || { title: 'Starting lineup', subtitle: 'Select the recorded starter comparison.', caption: '' });
      if (signing) p.intro = signing.intro;
      p.prep = (signing ? signing.prep : []).concat(p.prep || []).map(function (cue) {
        return Object.assign({}, cue, { tables: (cue.tables || []).map(function (t) {
          var table = typeof t === 'string' ? bank.sources[t] : t;
          // Old report banks freeze the original poll evidence. Format only
          // its record/calculation boundary in rehearsal and presenter notes.
          if (bank.week !== 8 || !/^Coaches Poll /.test(table.title)) return table;
          return Object.assign({}, table, {
            title: table.title.replace(/(\d+–\d+(?:–\d+)?) · (?=[(\d].* ÷ )/, '$1: ')
          });
        }) });
      });
      return p;
    });
    return { version: 2, week: bank.week, sportKey: bank.sportKey, sportLabel: bank.sportLabel,
      team: bank.team, metrics: bank.metrics, panels: panels, confirmed: !!confirmed,
      plan: selected.plan ? selected.plan.text : '', fan: result.fan ? result.fan.text : '',
      fanPanel: result.fan ? result.fan.panel : null };
  }
  function validTable(t) {
    return object(t) && Array.isArray(t.headers) && t.headers.length > 0 &&
      Array.isArray(t.rows) && t.rows.every(function (row) { return Array.isArray(row) && row.length === t.headers.length; });
  }
  function validate(bank, week, sport) {
    if (!object(bank) || bank.week !== week || bank.sportKey !== sport || bank.version !== 2 || !object(bank.team) ||
        !Array.isArray(bank.groups) || bank.groups.length !== keys[week].length ||
        !Array.isArray(bank.metrics) || bank.metrics.length !== 4) fail();
    var fan = false;
    bank.groups.forEach(function (g, index) {
      if (!g || g.key !== keys[week][index] || !Array.isArray(g.options) || !g.options.length || g.options.length > 128) fail();
      var seen = Object.create(null);
      g.options.forEach(function (item) {
        if (!item || typeof item.id !== 'string' || !item.id || item.id.length > 160 || seen[item.id] ||
            !item.label || !item.angle || !item.detail) fail();
        seen[item.id] = true;
        if (g.key === 'plan') { if (!item.text) fail(); return; }
        var p = g.key === 'signing' ? item : item.panel;
        if (!p || !(p.title || item.intro) || !Array.isArray(p.prep) || !p.prep.length ||
            p.tables && !p.tables.every(validTable)) fail();
        if (item.fan) fan = true;
        p.prep.forEach(function (cue) {
          if (!cue.task || !cue.question || !cue.source || !cue.title ||
              (cue.tables || []).some(function (t) { return !validTable(typeof t === 'string' ? bank.sources[t] : t); })) fail();
        });
        var c = p.chart;
        if (c && (!c.categories.length || !c.series.length || c.series.some(function (s) {
          return s.values.length !== c.categories.length || s.values.some(function (v) { return v !== null && !Number.isFinite(v); });
        }))) fail();
      });
    });
    if (!fan) fail();
  }
  return { resolve: resolve, choices: choices, compose: compose, validate: validate };
}());
if (typeof globalThis !== 'undefined') globalThis.MeetingData = MeetingData;
if (typeof module !== 'undefined' && module.exports) module.exports = MeetingData;
