/* Centered ordinary least squares, with an intercept. No rounding or
 * imputation here. A zero is an observation, an empty box is not. */
var TrainingMath = (function () {
  'use strict';
  function fit(points) {
    const sample = points.filter(p => p && Number.isFinite(p.x) && Number.isFinite(p.y));
    const n = sample.length;
    const xs = sample.map(p => p.x), ys = sample.map(p => p.y);
    const result = {n, r:null, r2:null, slope:null, intercept:null,
      minX:n ? Math.min(...xs) : null, maxX:n ? Math.max(...xs) : null};
    if (n < 3 || result.minX === result.maxX) return result;
    const mean = values => values.reduce((s,x) => s+x,0)/n;
    const xBar = mean(xs), yBar = mean(ys);
    if (ys.every(y => y === ys[0])) return {...result,slope:0,intercept:ys[0]};
    let xx = 0, yy = 0, xy = 0;
    for (const {x,y} of sample) {
      xx += (x-xBar)*(x-xBar);
      yy += (y-yBar)*(y-yBar);
      xy += (x-xBar)*(y-yBar);
    }
    const r = Math.min(1,Math.max(-1,xy/Math.sqrt(xx*yy)));
    const slope = xy/xx;
    return {...result, r, r2:r*r, slope, intercept:yBar-slope*xBar};
  }
  function predict(fit,x,metric) {
    if (!fit || !Number.isFinite(fit.slope) || !Number.isFinite(fit.intercept) || !Number.isFinite(x)) return null;
    const value = fit.slope*x+fit.intercept;
    return metric && (value < metric.min || value > metric.max) ? null : value;
  }
  return {fit,predict};
}());
if (typeof globalThis !== 'undefined') globalThis.TrainingMath = TrainingMath;
if (typeof module !== 'undefined' && module.exports) module.exports = TrainingMath;
