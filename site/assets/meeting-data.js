/* Version 2 report composition. The same reader runs in Apps Script and
 * the browser. A selection can reference only the frozen, ordered options. */
var MeetingData = (function () {
  'use strict';
  var keys = { 4: ['team', 'game', 'signing', 'lineup', 'usage', 'plan'],
    8: ['team', 'ranking', 'defend', 'reconsider', 'plan'],
    12: ['team', 'practice', 'tactics', 'attendance', 'finance', 'story', 'plan'],
    15: ['results', 'decisions', 'lessons', 'renewal'] };
  function sectionKeys(bank) {
    if (bank.week === 15) {
      if (bank.variant !== 'final-v1') fail();
      return keys[15];
    }
    if (bank.week === 12) {
      if (bank.variant !== 'third-v1') fail();
      return keys[12];
    }
    if (bank.variant === undefined) return keys[bank.week];
    if (bank.week !== 8 || bank.variant !== 'film-v1') fail();
    return ['team', 'ranking', 'film', 'tradeoff'];
  }
  function fail() {
    var e = new Error('Choose available evidence for this meeting and check your question and plan.');
    e.leagueCode = e.code = 'VALIDATION';
    throw e;
  }
  function object(x) { return !!x && typeof x === 'object' && !Array.isArray(x); }
  function choices(bank, group, ids) {
    var parent = bank.week === 4 ? 'usage' : 'reconsider';
    return group.options.filter(function (item) { return !item.dependsOn || item.dependsOn === ids[parent]; });
  }
  function additionalPlans(bank, ids) {
    if (bank.week !== 12 || !ids.plan) return [];
    var options = bank.groups.find(function (g) { return g.key === 'plan'; }).options;
    var first = options.find(function (o) { return o.id === ids.plan; });
    function area(o) { return o.angle === 'promotion' ? 'price' : o.angle; }
    return first ? options.filter(function (o) { return area(o) !== area(first); }) : [];
  }
  function resolve(bank, ids, complete) {
    if (!object(bank) || bank.version !== 2 || !keys[bank.week] || !object(ids) ||
        Object.keys(ids).some(function (key) { return key !== 'fan' && !(bank.week === 12 && key === 'secondPlan') &&
          sectionKeys(bank).indexOf(key) < 0; })) fail();
    var selected = {}, panels = [], fans = [], pending = [];
    bank.groups.forEach(function (group) {
      var key = group.key, id = ids[key];
      var item = choices(bank, group, ids).find(function (o) { return o.id === id; });
      if (!item && id !== undefined) fail();
      if (!item) pending.push(key);
      selected[key] = item;
      if (key === 'plan' || key === 'signing' || key === 'story') return;
      if (item && item.fan) fans.push({ id: key, text: item.fan, panel: panels.length });
      panels.push(item && item.panel || null);
    });
    var fan = fans.find(function (f) { return f.id === ids.fan; });
    if (!fan && ids.fan !== undefined) fail();
    if (!fan && bank.week !== 15) pending.push('fan');
    if (ids.secondPlan !== undefined) {
      selected.secondPlan = additionalPlans(bank, ids).find(function (o) { return o.id === ids.secondPlan; });
      if (!selected.secondPlan) fail();
    }
    if (complete && pending.length) fail();
    return { selected: selected, panels: panels, fans: fans, fan: fan, pending: pending };
  }
  // Expand the frozen series only in a report. Every category spans one
  // event, even when labels are sparse. Only one point gets a marker.
  function timeline(graph) {
    function line(name, values) {
      return {name:name,values:values.map(function (p) { return p*100; })};
    }
    var series = [line('Win',graph.win)];
    if (graph.draw) series.push(line('Draw',graph.draw));
    if (graph.marker !== null) series.push({name:'Clip ' + graph.number + ' · Play ' + graph.marker,
      values:series[0].values.map(function (v,i) { return i === graph.marker ? v : null; })});
    return { type:'line', timeline:true, marker:graph.marker, title:(graph.draw ? 'Win and draw' : 'Win') + ' probability · pregame to play ' + (graph.win.length-1),
      format:'percent1', categories:graph.win.map(function (_,i) { return String(i); }), series:series };
  }
  function compose(bank, ids, confirmed) {
    var result = resolve(bank, ids, confirmed), selected = result.selected;
    var panels = result.panels.map(function (panel, index) {
      var signing = index === 2 && selected.signing;
      if (!panel && !signing) return null;
      var p = Object.assign({}, panel || { title: 'Starting lineup', subtitle: 'Select the recorded starter comparison.', caption: '' });
      if (signing) p.intro = signing.intro;
      if (index === 2 && bank.variant === 'film-v1' && bank.timeline) p.chart = timeline(bank.timeline);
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
    var report = { version: 2, week: bank.week, sportKey: bank.sportKey, sportLabel: bank.sportLabel,
      team: bank.team, metrics: bank.metrics, panels: panels, confirmed: !!confirmed,
      variant: bank.variant, plan: bank.variant === 'film-v1' ? bank.practice : selected.plan ? selected.plan.text : '',
      fan: result.fan ? result.fan.text : '',
      fanPanel: result.fan ? result.fan.panel : null };
    if (bank.week === 12) {
      report.story = selected.story ? selected.story.text : '';
      if (selected.secondPlan) report.secondPlan = selected.secondPlan.text;
      ['sales','totals','opponents','rivals','tactics'].forEach(function (key) { report[key] = bank[key]; });
    }
    if (bank.week === 15) {
      report.moves = bank.moves;
      report.contracts = bank.contracts;
      report.totals = bank.totals;
    }
    return report;
  }
  function validTable(t) {
    return object(t) && Array.isArray(t.headers) && t.headers.length > 0 &&
      Array.isArray(t.rows) && t.rows.every(function (row) { return Array.isArray(row) && row.length === t.headers.length; });
  }
  function validate(bank, week, sport) {
    if (!object(bank) || bank.week !== week || bank.sportKey !== sport || bank.version !== 2 || !object(bank.team) ||
        !Array.isArray(bank.groups) || bank.groups.length !== sectionKeys(bank).length ||
        !Array.isArray(bank.metrics) || bank.metrics.length !== 4) fail();
    if (week === 12) {
      if (!validTable(bank.sales) || !validTable(bank.tactics) || !Array.isArray(bank.totals) ||
          ![bank.opponents,bank.rivals].every(function (teams) {
            return Array.isArray(teams) && teams.length === 2 && teams.every(object);
          })) fail();
    }
    if (week === 15) {
      if (!validTable(bank.contracts) || bank.contracts.rows.length !== 3 || !Array.isArray(bank.totals) ||
          bank.totals.length !== 4 || !Array.isArray(bank.measures) || !Array.isArray(bank.moves) ||
          bank.moves.length !== 3 || bank.moves.some(function (m) {
            return !m.position || !m.salary || !m.previousSalary || ![m.prior,m.next].every(function (p) {
              return object(p) && p.id && p.name && /^\d{1,2}$/.test(String(p.number));
            });
          })) fail();
    }
    if (bank.variant === 'film-v1') {
      var graph = bank.timeline;
      function validSeries(values) {
        return Array.isArray(values) && values.length > 1 && values.every(function (v) {
          return Number.isFinite(v) && v >= 0 && v <= 1;
        });
      }
      if (typeof bank.practice !== 'string' || !bank.practice || graph !== null &&
          (!object(graph) || !validSeries(graph.win) || !Number.isInteger(graph.number) || graph.number < 1 || graph.number > 3 ||
           graph.marker !== null && (!Number.isInteger(graph.marker) || graph.marker < 1 || graph.marker >= graph.win.length) ||
           (/soccer$/.test(sport) ? !validSeries(graph.draw) || graph.draw.length !== graph.win.length : graph.draw !== null))) fail();
    }
    var fan = false;
    bank.groups.forEach(function (g, index) {
      if (!g || g.key !== sectionKeys(bank)[index] || !Array.isArray(g.options) || !g.options.length || g.options.length > 128) fail();
      var seen = Object.create(null);
      g.options.forEach(function (item) {
        if (!item || typeof item.id !== 'string' || !item.id || item.id.length > 160 || seen[item.id] ||
            !item.label || !item.angle || !item.detail) fail();
        seen[item.id] = true;
        if (g.key === 'plan' || g.key === 'story') { if (!item.text) fail(); return; }
        var p = g.key === 'signing' ? item : item.panel;
        if (!p || !(p.title || item.intro) || !Array.isArray(p.prep) || !p.prep.length ||
            p.tables && !p.tables.every(validTable)) fail();
        if (item.fan) fan = true;
        p.prep.forEach(function (cue) {
          if (!cue.task || (week < 12 && !cue.question) || !cue.source || !cue.title ||
              (cue.tables || []).some(function (t) { return !validTable(typeof t === 'string' ? bank.sources[t] : t); })) fail();
        });
        var c = p.chart;
        if (week === 12 || week === 15) {
          if (!c || (week === 12 ? !item.fan : !!item.fan) || !c.title || ['column','line','bar'].indexOf(c.type) < 0 ||
              !Array.isArray(c.categories) || !Array.isArray(c.series)) fail();
          if (c.marker != null && (!Number.isInteger(c.marker) || c.marker < 0 || c.marker >= c.categories.length)) fail();
          var scale = c.scale;
          if (scale && (![scale.lo,scale.hi,scale.step].every(Number.isFinite) || scale.lo >= scale.hi ||
              scale.step <= 0 || (scale.hi - scale.lo)/scale.step > 20 ||
              (c.type !== 'line' && (scale.lo > 0 || scale.hi < 0)) ||
              c.series.some(function (s) {
                return s.values.some(function (v) { return v !== null && (v < scale.lo || v > scale.hi); });
              }))) fail();
        }
        if (c && (!c.categories.length || !c.series.length || c.series.some(function (s) {
          return s.values.length !== c.categories.length || s.values.some(function (v) { return v !== null && !Number.isFinite(v); });
        }))) fail();
      });
    });
    if (!fan && week !== 15) fail();
  }
  return { resolve: resolve, choices: choices, compose: compose, validate: validate, timeline:timeline, additionalPlans:additionalPlans };
}());
if (typeof globalThis !== 'undefined') globalThis.MeetingData = MeetingData;
if (typeof module !== 'undefined' && module.exports) module.exports = MeetingData;
