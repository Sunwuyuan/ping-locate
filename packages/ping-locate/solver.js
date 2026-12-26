import { mask, density } from "./grid.js";
import places from "./places.js";
const R = 6371,
  rad = Math.PI / 180,
  half = R * Math.PI;
const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
const wrap = (x) => ((((x + 180) % 360) + 360) % 360) - 180;
export const maxRange = (ms, slack = 0) => clamp(ms * 100 + slack, 0, half);
export function distance(a, b) {
  const h =
    Math.sin(((a.lat - b.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) *
      Math.cos(b.lat * rad) *
      Math.sin(((a.lon - b.lon) * rad) / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}
export function mergeSamples(...runs) {
  const best = new Map();
  for (const s of runs.flat()) {
    if (
      !s?.id ||
      ![s.lat, s.lon, s.ms].every(Number.isFinite) ||
      Math.abs(s.lat) > 90 ||
      Math.abs(s.lon) > 180 ||
      s.ms <= 0 ||
      !Number.isFinite(s.uncertaintyKm ?? 0) ||
      (s.uncertaintyKm ?? 0) < 0
    )
      continue;
    if (!best.has(s.id) || best.get(s.id).ms > s.ms)
      best.set(s.id, { ...s, rangeKm: maxRange(s.ms, s.uncertaintyKm) });
  }
  return [...best.values()].sort((a, b) => a.ms - b.ms);
}

const decode = (s) =>
  typeof atob === "function"
    ? atob(s)
    : globalThis.Buffer.from(s, "base64").toString("latin1");
const land = Uint8Array.from(decode(mask), (c) => c.charCodeAt(0)),
  population = new Uint8Array(720 * 360);
let offset = 0,
  skip = false;
for (const c of decode(density)) {
  const n = c.charCodeAt(0);
  if (skip) {
    offset += n;
    skip = false;
  } else if (n) population[offset++] = n;
  else skip = true;
}
function prior(lat, lon) {
  const x = (lon + 180) * 2,
    y = clamp((90 - lat) * 2 - 0.5, 0, 359);
  const cell =
    clamp(Math.floor((lat + 90) * 2), 0, 359) * 720 + (Math.floor(x) % 720);
  const left = Math.floor(x - 0.5),
    t = x - 0.5 - left,
    row = Math.floor(y);
  const mix = (j) =>
    (1 - t) * population[j * 720 + ((left + 720) % 720)] +
    t * population[j * 720 + ((left + 1) % 720)];
  const people =
    mix(row) * (1 - y + row) + mix(Math.min(359, row + 1)) * (y - row);
  return ((land[cell >> 3] >> (cell % 8)) & 1) + (1.5 * people) / 255;
}
const globe = [];
function coarseGrid() {
  if (!globe.length)
    for (let lat = -89; lat < 90; lat += 2)
      for (let lon = -179; lon < 180; lon += 2) {
        let bonus = 0;
        for (let i = -0.75; i < 1; i += 0.5)
          for (let j = -0.75; j < 1; j += 0.5)
            bonus = Math.max(bonus, prior(lat + i, lon + j));
        globe.push({ lat, lon, bonus });
      }
  return globe;
}
function grid(center, span, n, visit) {
  const step = span / n,
    stretch = 1 / Math.max(0.05, Math.cos(center.lat * rad));
  for (let i = -n; i <= n; i++) {
    const lat = center.lat + i * step;
    if (Math.abs(lat) > 90) continue;
    for (let j = -n; j <= n; j++)
      visit(
        { lat, lon: wrap(center.lon + j * step * stretch) },
        (step * rad * R) ** 2 * stretch * Math.cos(lat * rad),
      );
  }
}
const travel = (km) => (km + 0.2 * Math.min(km, 3000)) / 100;
// Weighted least squares for RTT = local overhead + route inflation * travel time.
function fit(rows, point, weights) {
  let W = 0,
    X = 0,
    Y = 0,
    XX = 0,
    XY = 0,
    YY = 0,
    limit = Infinity;
  for (let i = 0; i < rows.length; i++) {
    const s = rows[i],
      km = distance(point, s);
    if (km > s.rangeKm) return null;
    const x = travel(km),
      y = s.ms,
      w = weights[i];
    limit = Math.min(limit, y - Math.max(0, km - (s.uncertaintyKm ?? 0)) / 100);
    W += w;
    X += w * x;
    Y += w * y;
    XX += w * x * x;
    XY += w * x * y;
    YY += w * y * y;
  }
  const variance = XX - (X * X) / W;
  const inflation =
    variance > 1e-9 ? clamp((XY - (X * Y) / W) / variance, 1.2, 2.2) : 1.5;
  const delayMs = clamp((Y - inflation * X) / W, 0, Math.max(0, limit));
  const cost =
    YY +
    inflation * (inflation * XX - 2 * XY) +
    delayMs * (delayMs * W + 2 * inflation * X - 2 * Y);
  return {
    ...point,
    inflation,
    delayMs,
    cost:
      cost -
      2 *
        clamp((42 - rows[0].ms + delayMs) / 14, 0, 1) *
        (point.bonus ?? prior(point.lat, point.lon)),
  };
}
function calibrate(rows, feasible) {
  let best,
    weights = rows.map((s) => 1 / (2 + 0.2 * s.ms) ** 2);
  function consider(p) {
    const fitPoint = fit(rows, p, weights);
    if (fitPoint && (!best || best.cost > fitPoint.cost)) best = fitPoint;
  }
  feasible.forEach(consider);
  for (let pass = 0; pass < 3; pass++) {
    if (pass) {
      const { delayMs, inflation } = best;
      const bend = 0.005 * clamp((30 - rows[0].ms + delayMs) / 15, 0, 1);
      weights = rows.map((s) => {
        const ms = Math.max(0, s.ms - delayMs),
          late = Math.max(0, ms - inflation * travel(distance(s, best)));
        return 1 / ((2 + 0.2 * ms + bend * ms * ms) ** 2 + late * late);
      });
      const origin = best;
      best = null;
      grid(origin, 6, 6, consider);
    }
    grid(best, 2, 5, consider);
    grid(best, 0.4, 5, consider);
  }
  const { delayMs, inflation } = best;
  return {
    delayMs,
    inflation,
    model: rows.map((s, i) => {
      const km = (Math.max(0, s.ms - delayMs) * 100) / inflation;
      return {
        ...s,
        likelyKm: Math.min(s.rangeKm, km < 3600 ? km / 1.2 : km - 600),
        sigmaKm:
          100 / (inflation * Math.sqrt(weights[i]) * (km < 3600 ? 1.2 : 1)),
      };
    }),
  };
}
export function logLikelihood(model, p) {
  let sum = 0;
  for (const s of model) {
    const d = distance(s, p);
    if (d > s.rangeKm) return -Infinity;
    sum += ((d - s.likelyKm) / s.sigmaKm) ** 2;
  }
  return -0.5 * sum;
}
function peak(points, model, usePrior) {
  let best,
    score = -Infinity;
  function visit(p) {
    const value =
      logLikelihood(model, p) +
      (usePrior ? (p.bonus ?? prior(p.lat, p.lon)) : 0);
    if (value > score) {
      score = value;
      best = p;
    }
  }
  points.forEach(visit);
  for (let span = 2.4; span > 0.002; span /= 5) grid(best, span, 6, visit);
  return { lat: best.lat, lon: best.lon, score };
}
function halfPeakRadius(points, model, peak) {
  let area = 0,
    count = 0;
  function visit(p, km2) {
    if (logLikelihood(model, p) >= peak.score - Math.LN2) {
      count++;
      area += km2;
    }
  }
  for (const p of points)
    if (p.bonus != null) visit(p, (2 * rad * R) ** 2 * Math.cos(p.lat * rad));
  for (const span of [6, 1, 0.17, 0.03]) {
    if (count >= 30) break;
    area = count = 0;
    grid(peak, span, 20, visit);
  }
  return Math.sqrt(area / Math.PI);
}

export function estimate(samples, { cities = places, allowTrim = true } = {}) {
  const rows = mergeSamples(samples),
    first = rows[0];
  if (rows.length < 4 || first.rangeKm === half) return null;
  const feasible = coarseGrid().filter((p) =>
    rows.every((s) => distance(s, p) <= s.rangeKm),
  );
  if (!feasible.length) {
    // Sub-grid intersections can be smaller than a single 2° cell.
    let point = first,
      loss = Infinity;
    function minimize(p) {
      const excess = rows.reduce(
        (v, s) => v + Math.max(0, distance(s, p) - s.rangeKm),
        0,
      );
      if (excess < loss) {
        loss = excess;
        point = p;
      }
    }
    coarseGrid().forEach(minimize);
    minimize(first);
    for (let span = 2.4; span > 0.002; span /= 5)
      grid(point, span, 6, minimize);
    if (loss > 0) {
      if (!allowTrim) return null;
      let consensus = [];
      for (const p of [point, ...rows, ...coarseGrid()]) {
        const subset = rows.filter((s) => distance(s, p) <= s.rangeKm);
        if (subset.length > consensus.length) consensus = subset;
      }
      if (
        consensus.length < 5 ||
        rows.length - consensus.length >
          Math.max(1, Math.floor(rows.length * 0.15))
      )
        return null;
      const result = estimate(consensus, { cities, allowTrim: false });
      return (
        result && {
          ...result,
          excluded: rows.filter((s) => !consensus.includes(s)).map((s) => s.id),
        }
      );
    }
    feasible.push(point);
  }
  const fit = calibrate(rows, feasible),
    pin = peak(feasible, fit.model, true),
    raw = peak(feasible, fit.model, false);
  const radiusKm = halfPeakRadius(feasible, fit.model, raw);
  let city = null;
  for (const c of cities) {
    const km = distance(pin, c);
    if (km < (city?.km ?? Infinity)) city = { ...c, km };
  }
  return {
    ...fit,
    lat: pin.lat,
    lon: pin.lon,
    radiusKm,
    city,
    fastest: first,
    excluded: [],
    peak: raw.score,
  };
}
