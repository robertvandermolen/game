/* The Ticket Office slider and official sale use the same whole-ticket
 * arithmetic. Amounts are whole dollars. A discount is part of cost, so
 * neither the ticket count nor the net receipts deduct it a second time. */
var TicketMath = (function () {
  'use strict';
  function valid(context, price, promotion) {
    return Number.isSafeInteger(price) && price >= context.min && price <= context.max &&
      ['none', 'giveaway', 'family'].includes(promotion);
  }
  function demand(context, price, promotion) {
    if (!valid(context, price, promotion)) throw new Error('Check the ticket price and promotion.');
    const [intercept, slope] = context.curves[promotion];
    return intercept - slope * price;
  }
  function totals(context, price, promotion, attendance) {
    const gross = attendance * price;
    const groups = promotion === 'family' ? Math.floor(attendance * context.familyPercent / 400) : 0;
    const cost = promotion === 'giveaway' ? context.giveawayCost : groups * price;
    return {attendance, gross, cost, net:gross - cost, groups};
  }
  function project(context, price, promotion) {
    const quantity = Math.max(0, Math.min(context.capacity, Math.round(demand(context, price, promotion))));
    return totals(context, price, promotion, quantity);
  }
  return {valid, demand, totals, project};
}());
if (typeof globalThis !== 'undefined') globalThis.TicketMath = TicketMath;
if (typeof module !== 'undefined' && module.exports) module.exports = TicketMath;
