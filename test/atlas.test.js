import { test } from "node:test";
import assert from "node:assert/strict";
import {
  measure,
  nodes,
  distance,
  estimate,
  mergeSamples,
} from "latency-atlas";

// Outputs of the reference solver on noiseless synthetic regional probes.
for (const [lat, lon, y, x, radius] of [
  [30.6, 114.3, 30.504, 114.250061, 117.555],
  [48.8, 2.3, 48.7504, 2.24991, 42.646],
  [37.77, -122.4, 37.75008, -122.250186, 49.794],
  [-33.87, 151.2, -33.75072, 151.249536, 58.441],
])
  test(`reference fit near ${lat}, ${lon}`, () => {
    const origin = { lat, lon };
    const rows = nodes
      .filter((s) => distance(origin, s) < 1350)
      .map((s) => ({ ...s, ms: 8 + 0.018 * distance(origin, s) }));
    const result = estimate(rows);
    assert.ok(distance(result, { lat: y, lon: x }) < 0.01);
    assert.ok(Math.abs(result.radiusKm - radius) < 0.2);
    assert.ok(Math.abs(result.delayMs - 8) < 0.3);
  });
test("crossing the date line uses the shorter arc", () => {
  assert.ok(
    Math.abs(distance({ lat: 0, lon: -179 }, { lat: 0, lon: 179 }) - 222.39) <
      0.01,
  );
});
test("missing replies and contradictory limits do not produce a pin", async () => {
  const failed = await measure({
    servers: nodes.slice(0, 5),
    ping: async () => {
      throw Error("offline");
    },
  });
  assert.equal(failed.position, null);
  assert.equal(failed.replies, 0);
  assert.equal(estimate(nodes.slice(0, 4).map((s) => ({ ...s, ms: 2 }))), null);
});
test("warmup discarded, bounded concurrency, progress, best sample retained", async () => {
  const origin = { lat: 30.6, lon: 114.3 },
    seen = new Set(),
    progress = [];
  const servers = nodes.filter((s) => distance(origin, s) < 1350).slice(0, 16);
  let active = 0,
    peak = 0;
  const result = await measure({
    servers,
    concurrency: 2,
    ping: async (s) => {
      active++;
      peak = Math.max(peak, active);
      await Promise.resolve();
      active--;
      if (!seen.has(s.id)) {
        seen.add(s.id);
        return 1;
      }
      return 7 + 0.017 * distance(origin, s);
    },
    onProgress: (e) => progress.push(e.stage),
  });
  assert.equal(peak, 2);
  assert.equal(result.replies, servers.length);
  assert.ok(result.samples[0].ms > 7);
  assert.ok(distance(origin, result.position) < 100);
  assert.equal(progress.at(-1), "refine");
  assert.equal(
    mergeSamples(result.samples, [{ ...servers[0], ms: 4 }])[0].ms,
    4,
  );
});
test("abort stops the queue", async () => {
  const c = new AbortController();
  let count = 0;
  await assert.rejects(
    measure({
      signal: c.signal,
      ping: async () => {
        count++;
        c.abort();
        return 42;
      },
    }),
    { name: "AbortError" },
  );
  assert.equal(count, 1);
});
