import endpoints from "./endpoints.js";
import { estimate, distance, mergeSamples } from "./solver.js";
export * from "./solver.js";
export const nodes = endpoints.map(
  ([id, provider, name, lat, lon, url, uncertaintyKm]) => ({
    id,
    provider,
    name,
    lat,
    lon,
    url,
    uncertaintyKm,
  }),
);

export async function probe(node, signal) {
  const url = new URL(node.url);
  url.searchParams.set("r", Math.random().toString(36).slice(2));
  const start = performance.now();
  await fetch(url, {
    method: "HEAD",
    mode: "no-cors",
    credentials: "omit",
    cache: "no-store",
    referrerPolicy: "no-referrer",
    signal,
  });
  const elapsed = performance.now() - start;
  const timing = performance.getEntriesByName(url.href).at(-1);
  return timing?.requestStart > 0 && timing.responseStart > timing.requestStart
    ? timing.responseStart - timing.requestStart
    : elapsed;
}

function scouts(pool) {
  const major = pool.filter(
    (s) =>
      !["mirror", "nzix", "alibaba", "huawei", "tencent", "yandex"].includes(
        s.provider,
      ),
  );
  const available = major.length >= 18 ? major : pool;
  if (available.length <= 18) return [...available];
  const selected = [available[Math.floor(Math.random() * available.length)]];
  const gaps = available.map((s) => (selected.includes(s) ? -1 : Infinity));
  while (selected.length < 18) {
    available.forEach((s, i) => {
      gaps[i] = Math.min(gaps[i], distance(selected.at(-1), s));
    });
    const index = gaps.indexOf(Math.max(...gaps));
    selected.push(available[index]);
    gaps[index] = -1;
  }
  return selected;
}
function nearby(pool, used, point, count) {
  const candidates = pool
    .filter((s) => !used.includes(s))
    .map((s) => ({
      s,
      rank:
        Math.round(distance(point, s) / 60) +
        (s.uncertaintyKm >= 120 ? 0.5 : 0) +
        Math.random() * 0.45,
    }));
  const batch = [];
  for (const { s } of candidates.sort((a, b) => a.rank - b.rank)) {
    if ([...used, ...batch].filter((p) => distance(p, s) < 60).length < 2)
      batch.push(s);
    if (batch.length === count) break;
  }
  return batch;
}
export async function measure({
  servers = nodes,
  signal,
  timeout = 6000,
  concurrency = 6,
  ping = probe,
  previous = [],
  cities,
  onProgress = () => {},
} = {}) {
  if (![timeout, concurrency].every((n) => Number.isSafeInteger(n) && n > 0))
    throw new RangeError("Expected positive integers");
  signal?.throwIfAborted();
  let samples = [],
    position = null,
    done = 0,
    last = 0;
  const used = [],
    total = Math.min(servers.length, 56);
  const update = () => {
    position = estimate(mergeSamples(previous, samples), { cities });
    last = performance.now();
  };
  async function batch(queue, stage) {
    const refining = stage === "refine";
    if (!refining) used.push(...queue);
    let cursor = 0;
    async function worker() {
      while (cursor < queue.length) {
        const s = queue[cursor++];
        async function request() {
          signal?.throwIfAborted();
          const timer = AbortSignal.timeout(timeout);
          const ms = await ping(
            s,
            signal ? AbortSignal.any([signal, timer]) : timer,
          );
          timer.throwIfAborted();
          signal?.throwIfAborted();
          return Number.isFinite(ms) && ms > 0 ? ms : Infinity;
        }
        let ms = Infinity;
        try {
          if (!refining) await request();
          for (let i = 0; i < (refining ? 8 : 4); i++) {
            ms = Math.min(ms, await request());
            if (!refining && i === 1 && ms > 180) break;
          }
          if (!refining && ms < 80)
            for (let i = 0; i < 6; i++) ms = Math.min(ms, await request());
        } catch {
          signal?.throwIfAborted();
        }
        if (Number.isFinite(ms))
          samples = mergeSamples(samples, [{ ...s, ms }]);
        if (!refining) done++;
        if (samples.length >= 4 && performance.now() - last >= 120) update();
        onProgress({ stage, done, total, samples, position });
      }
    }
    await Promise.all(
      Array.from(
        { length: Math.min(queue.length, refining ? 2 : concurrency) },
        worker,
      ),
    );
    signal?.throwIfAborted();
    update();
  }
  await batch(scouts(servers), "scouts");
  for (const count of [24, 14]) {
    if (used.length >= total) break;
    const center = position ?? samples[0];
    const more = center
      ? nearby(servers, used, center, count)
      : servers.filter((s) => !used.includes(s)).slice(0, count);
    await batch(more, "nearby");
  }
  const nearest = position
    ? [...samples].sort((a, b) => distance(a, position) - distance(b, position))
    : samples;
  await batch(
    [...new Set([...samples.slice(0, 4), ...nearest])].slice(0, 8),
    "refine",
  );
  return {
    samples: mergeSamples(previous, samples),
    replies: samples.length,
    position: samples.length >= 4 ? position : null,
  };
}
