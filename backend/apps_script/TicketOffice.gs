/* Week 11. The private source supplies one date's terms. Only begin
 * settles attendance, before the fixture starts. Reads of a committed
 * date and its later board evidence never draw a new crowd. */
var TicketOfficeCore = (function () {
  'use strict';
  const model = () => typeof TicketModel !== 'undefined' ? TicketModel : require('../../.local/deployment/TicketModel.gs');
  const math = () => typeof TicketMath !== 'undefined' ? TicketMath : require('../../site/assets/ticket-math.js');
  const fixtures = () => typeof FixtureCore !== 'undefined' ? FixtureCore : require('./Fixtures.gs');
  const season = () => typeof SeasonCore !== 'undefined' ? SeasonCore : require('./Season.gs');
  const copy = value => JSON.parse(JSON.stringify(value));
  const whole = n => Number.isSafeInteger(n) && n >= 0;
  const text = v => typeof v === 'string' && v.length > 0 && v.length <= 160;
  const keys = (o,list) => o && typeof o === 'object' && !Array.isArray(o) &&
    Object.keys(o).length === list.length && list.every(k=>Object.prototype.hasOwnProperty.call(o,k));
  const amounts = ['attendance','gross','cost','net','groups'];
  const options = ['none','giveaway','family'];
  function expect(ok,message) {
    if (ok) return;
    const error = new Error(message || 'The ticket record does not match this fixture. Reload your saved game.');
    error.code = error.leagueCode = 'VALIDATION';
    throw error;
  }
  function past(ticket) {
    const {context,price,promotion,actual} = ticket;
    const {gameId,round,opponentId,opponentName,capacity} = context;
    return {gameId,round,opponentId,opponentName,capacity,price,promotion,...actual};
  }
  function project(world,state,fixture,providedView) {
    const {finals,active} = state.fixtures;
    const posted = finals.filter(f=>f.ticket).map(f=>f.ticket);
    const first = posted[0] || active?.ticket;
    const view = !first || (fixture && !active) ?
      providedView || season().scoreHistory(world,fixtures().poll(state).segments) : null;
    // Freeze the pre-assignment ledger on the first commitment. Later
    // history adds only posted sales, without regenerating the original five.
    const prior = first ? first.history : model().history(state.seed,world.sportKey,view);
    const history = copy(prior.concat(posted.map(past)).slice(-5));
    if (!fixture) return {history,context:null};
    if (active?.ticket) {
      const {context,price,promotion,projected} = active.ticket;
      return {history,context:copy({...context,price,promotion,projected})};
    }
    const game = view.schedule.find(g=>g.id===fixture.id);
    expect(game && game.homeId==='student' && game.status==='scheduled' && game.round===fixture.round);
    const opponent = view.teams.find(t=>t.id===game.awayId);
    const number = posted.length + 1;
    expect(opponent && number <= 2);
    const terms = model().context(state.seed,world.sportKey,view,game,number,world.roster[0].team.homeCity);
    const context = {gameId:game.id,round:game.round,number,opponentId:opponent.id,opponentName:opponent.name,...terms};
    return {history,context};
  }
  function begin(world,state,fixture,price,promotion) {
    expect(!state.fixtures.active);
    const {history,context} = project(world,state,fixture);
    expect(context && math().valid(context,price,promotion),'Choose a whole-dollar price in range and a listed promotion.');
    const projected = math().project(context,price,promotion);
    // Apply bounded variation to demand before imposing capacity. A date
    // with a long waiting list can therefore stay full even on a quiet day.
    const quantity = Math.round(math().demand(context,price,promotion)*model().turnout(state.seed,context));
    const actual = math().totals(context,price,promotion,Math.max(0,Math.min(context.capacity,quantity)));
    const ticket = {version:1,context,price,promotion,projected,actual};
    if (context.number===1) ticket.history = history;
    return ticket;
  }
  function post(ticket,game) {
    const {homeScore,awayScore} = game;
    const final = {...ticket,result:{homeScore,awayScore}};
    check(final,game,ticket.context.number,game);
    return final;
  }
  function validSale(sale,capacity,price,promotion) {
    return whole(sale.attendance) && sale.attendance<=capacity &&
      whole(sale.groups) && sale.groups*4<=sale.attendance &&
      (promotion==='family' || sale.groups===0) && whole(sale.cost) &&
      (promotion==='giveaway' ? sale.cost>0 : sale.cost===sale.groups*price) &&
      sale.gross===sale.attendance*price && sale.net===sale.gross-sale.cost;
  }
  function check(ticket,fixture,number,game,view) {
    const fields = ['version','context','price','promotion','projected','actual'];
    if (number===1) fields.push('history');
    if (game) fields.push('result');
    expect(keys(ticket,fields) && ticket.version===1 && [1,2].includes(number));
    const {context:c,price,promotion,projected,actual,result} = ticket;
    expect(keys(c,['gameId','round','number','opponentId','opponentName','venue','day','headline',
      'capacity','min','max','initial','giveawayCost','familyPercent','curves']) &&
      fixture && fixture.homeId==='student' && fixture.id===c.gameId && fixture.round===c.round &&
      fixture.awayId===c.opponentId && c.number===number &&
      [c.opponentName,c.venue,c.day,c.headline].every(text) &&
      [c.min,c.max,c.initial,c.capacity,c.giveawayCost,c.familyPercent].every(whole) &&
      c.min>0 && c.max<=1000 && c.initial>=c.min && c.initial<=c.max && c.capacity>0 && c.capacity<=1000000 &&
      c.giveawayCost>0 && c.familyPercent>0 && c.familyPercent<=100 &&
      keys(c.curves,options) && options.every(k=>Array.isArray(c.curves[k]) && c.curves[k].length===2 &&
        c.curves[k].every(x=>Number.isFinite(x) && x>0)) && math().valid(c,price,promotion));
    // Check the saved quantities and accounting identities only. No fresh
    // terms, random draws, or results can replace archived observations.
    const demand = math().demand(c,price,promotion);
    const clipped = factor => Math.max(0,Math.min(c.capacity,Math.round(factor*demand)));
    expect([projected,actual].every(sale=>keys(sale,amounts) && validSale(sale,c.capacity,price,promotion) &&
      (promotion!=='giveaway' || sale.cost===c.giveawayCost) &&
      (promotion!=='family' || sale.groups===Math.floor(sale.attendance*c.familyPercent/400))) &&
      projected.attendance===clipped(1) && actual.attendance>=clipped(.96) && actual.attendance<=clipped(1.04));
    if (number===1) {
      const rowKeys = ['gameId','round','opponentId','opponentName','capacity','price','promotion'].concat(amounts);
      expect(Array.isArray(ticket.history) && ticket.history.length<=5 && ticket.history.every((row,i,rows)=>
        keys(row,rowKeys) && text(row.gameId) && text(row.opponentName) && text(row.opponentId) &&
        whole(row.round) && row.round<c.round && (!i || rows[i-1].round<row.round) &&
        row.capacity===c.capacity && math().valid(c,row.price,row.promotion) &&
        validSale(row,c.capacity,row.price,row.promotion)));
      if (view) {
        const prior = view.games.filter(g=>g.homeId==='student' && g.round<c.round).slice(-5);
        expect(prior.length===ticket.history.length && prior.every((g,i)=>{
          const row = ticket.history[i];
          return row.gameId===g.id && row.round===g.round && row.opponentId===g.awayId &&
            row.opponentName===view.teams.find(t=>t.id===g.awayId)?.name;
        }));
      }
    }
    if (game) expect(keys(result,['homeScore','awayScore']) && game.id===c.gameId &&
      whole(result.homeScore) && whole(result.awayScore) &&
      game.homeScore===result.homeScore && game.awayScore===result.awayScore);
  }
  return {project,begin,post,check};
}());
if (typeof module !== 'undefined' && module.exports) module.exports = TicketOfficeCore;
