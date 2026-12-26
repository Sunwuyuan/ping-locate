import test from "node:test";
import assert from "node:assert/strict";
import locate, { measure, distance, nodes } from "ping-locate";

const origin = { lat: 30.6, lon: 114.3 };
const servers = nodes.filter((s) => distance(origin, s) < 1350).slice(0, 12);
const ping = (s) => 8 + 0.018 * distance(origin, s);
const stuck = () => new Promise(() => {});

test("simple call retries a failed warmup and returns a compact result", async () => {
  const seen = new Set();
  const point = await locate({
    servers,
    ping: (s) => {
      if (!seen.has(s.id)) {
        seen.add(s.id);
        throw Error("network changed");
      }
      return ping(s);
    },
  });
  assert.equal(point.replies, servers.length);
  assert.equal(typeof point.city, "string");
  assert.ok(distance(point, origin) < 120);
  assert.ok(point.radiusKm > 0);
  assert.ok(!("model" in point));
});
test(
  "a hanging adapter cannot block timeout or later nodes",
  { timeout: 2000 },
  async () => {
    const data = await measure({
      servers,
      concurrency: 1,
      timeout: 10,
      ping: (s) => (s === servers[0] ? stuck() : ping(s)),
    });
    assert.equal(data.replies, servers.length - 1);
    assert.equal(data.timedOut, false);
    assert.equal(data.reason, null);
  },
);
test(
  "deadline preserves partial replies and clears outstanding probes",
  { timeout: 2000 },
  async () => {
    let cancelled = 0;
    const data = await measure({
      servers,
      maxDuration: 100,
      concurrency: 1,
      ping: (s, signal) => {
        if (s !== servers[6]) return ping(s);
        signal.addEventListener("abort", () => cancelled++);
        return stuck();
      },
    });
    assert.equal(data.replies, 6);
    assert.equal(cancelled, 1);
    assert.ok(data.timedOut);
    assert.ok(data.position);
  },
);
test(
  "caller cancellation interrupts an adapter that never resolves",
  { timeout: 1000 },
  async () => {
    const c = new AbortController();
    const task = locate({ servers, signal: c.signal, ping: stuck });
    c.abort();
    await assert.rejects(task, { name: "AbortError" });
  },
);
test("invalid inputs fail before network use, stale history cannot replace current observations", async () => {
  await assert.rejects(
    measure({ servers: [servers[0], servers[0]], ping }),
    TypeError,
  );
  await assert.rejects(measure({ maxDuration: 0 }), RangeError);
  const previous = servers.map((s) => ({ ...s, ms: ping(s) }));
  const data = await measure({ servers: [], previous });
  assert.equal(data.reason, "insufficient");
  assert.equal(data.position, null);
  assert.equal(await locate({ servers: [] }), null);
});
