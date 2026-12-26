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

const now = () => globalThis.performance?.now?.() ?? Date.now();
function checkAbort(signal) {
  if (signal?.aborted)
    throw (
      signal.reason ??
      Object.assign(new Error("Measurement cancelled"), { name: "AbortError" })
    );
}

// A custom adapter can ignore its signal. Bound how long the caller has to wait anyway.
async function request(ping, server, parent, timeout) {
  checkAbort(parent);
  const child = new AbortController();
  const cancel = () => child.abort();
  parent.addEventListener("abort", cancel, { once: true });
  const timer = setTimeout(cancel, timeout);
  try {
    const stopped = new Promise((_, reject) =>
      child.signal.addEventListener(
        "abort",
        () => reject(new Error("Probe stopped")),
        { once: true },
      ),
    );
    const ms = await Promise.race([stopped, ping(server, child.signal)]);
    checkAbort(parent);
    return Number.isFinite(ms) && ms > 0 ? ms : Infinity;
  } finally {
    clearTimeout(timer);
    parent.removeEventListener("abort", cancel);
  }
}

export async function probe(node, signal) {
  const url = new URL(node.url);
  url.searchParams.set("r", Math.random().toString(36).slice(2));
  const start = now();
  await fetch(url, {
    method: "HEAD",
    mode: "no-cors",
    credentials: "omit",
    cache: "no-store",
    referrerPolicy: "no-referrer",
    signal,
  });
  const elapsed = now() - start;
  const entries = globalThis.performance?.getEntriesByName?.(url.href);
  const timing = entries?.[entries.length - 1];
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
      gaps[i] = Math.min(gaps[i], distance(selected[selected.length - 1], s));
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
  maxDuration = 30000,
  concurrency = 6,
  ping = probe,
  previous = [],
  cities,
  onProgress = () => {},
} = {}) {
  checkAbort(signal);
  if (
    ![timeout, concurrency, maxDuration].every(
      (n) => Number.isSafeInteger(n) && n > 0 && n <= 2147483647,
    )
  )
    throw new RangeError(
      "timeout, maxDuration and concurrency must be positive 32-bit integers",
    );
  if (
    typeof AbortController === "undefined" ||
    (ping === probe && typeof fetch !== "function")
  )
    throw new Error(
      "ping-locate requires AbortController and fetch or a custom ping function",
    );
  if (
    typeof ping !== "function" ||
    typeof onProgress !== "function" ||
    !Array.isArray(previous) ||
    !Array.isArray(servers) ||
    (cities !== undefined && !Array.isArray(cities))
  )
    throw new TypeError("Invalid measurement options");
  const ids = new Set();
  for (const s of servers) {
    if (
      !s?.id ||
      ids.has(s.id) ||
      !Number.isFinite(s.lat) ||
      !Number.isFinite(s.lon) ||
      Math.abs(s.lat) > 90 ||
      Math.abs(s.lon) > 180 ||
      !Number.isFinite(s.uncertaintyKm ?? 0) ||
      (s.uncertaintyKm ?? 0) < 0
    )
      throw new TypeError(
        "Each server needs a unique id and valid coordinates",
      );
    if (
      ping === probe &&
      !["https:", "http:"].includes(new URL(s.url).protocol)
    )
      throw new TypeError("Expected an HTTP(S) URL");
    ids.add(s.id);
  }
  const run = new AbortController(),
    stop = () => run.abort();
  const started = now();
  let timedOut = false;
  const deadline = setTimeout(() => {
    timedOut = true;
    stop();
  }, maxDuration);
  signal?.addEventListener("abort", stop, { once: true });
  try {
    let samples = [],
      position = null,
      done = 0,
      last = 0;
    const used = [],
      total = Math.min(servers.length, 56);
    const update = () => {
      position =
        samples.length < 4
          ? null
          : estimate(mergeSamples(previous, samples), { cities });
      last = now();
    };
    async function batch(queue, stage) {
      const refining = stage === "refine";
      if (!refining) used.push(...queue);
      let cursor = 0;
      async function worker() {
        while (!run.signal.aborted && cursor < queue.length) {
          const s = queue[cursor++];
          const read = () => request(ping, s, run.signal, timeout);
          let ms = Infinity;
          try {
            if (!refining) {
              try {
                await read();
              } catch {
                checkAbort(run.signal);
                await read();
              }
            }
            for (let i = 0; i < (refining ? 8 : 4); i++) {
              ms = Math.min(ms, await read());
              if (!refining && i === 1 && ms > 180) break;
            }
            if (!refining && ms < 80)
              for (let i = 0; i < 6; i++) ms = Math.min(ms, await read());
          } catch {
            checkAbort(signal);
          }
          if (Number.isFinite(ms))
            samples = mergeSamples(samples, [{ ...s, ms }]);
          if (run.signal.aborted) return;
          if (!refining) done++;
          if (samples.length >= 4 && now() - last >= 150) update();
          onProgress({ stage, done, total, samples, position });
        }
      }
      await Promise.all(
        Array.from(
          {
            length: Math.min(
              queue.length,
              concurrency,
              refining ? 2 : Infinity,
            ),
          },
          worker,
        ),
      );
      checkAbort(signal);
      update();
    }
    await batch(scouts(servers), "scouts");
    for (const count of [24, 14]) {
      if (run.signal.aborted || used.length >= total) break;
      const center = position ?? samples[0];
      const more = center
        ? nearby(servers, used, center, count)
        : servers.filter((s) => !used.includes(s)).slice(0, count);
      await batch(more, "nearby");
    }
    const nearest = position
      ? [...samples].sort(
          (a, b) => distance(a, position) - distance(b, position),
        )
      : samples;
    if (!run.signal.aborted)
      await batch(
        [...new Set([...samples.slice(0, 4), ...nearest])].slice(0, 8),
        "refine",
      );
    checkAbort(signal);
    return {
      samples: mergeSamples(previous, samples),
      replies: samples.length,
      position,
      timedOut,
      durationMs: Math.round(now() - started),
      reason: position
        ? null
        : timedOut
          ? "timeout"
          : samples.length < 4
            ? "insufficient"
            : "inconsistent",
    };
  } finally {
    clearTimeout(deadline);
    signal?.removeEventListener("abort", stop);
    stop();
  }
}

export async function locate(options) {
  const { position: p, replies } = await measure(options);
  return p
    ? {
        city: p.city?.name ?? null,
        lat: p.lat,
        lon: p.lon,
        radiusKm: p.radiusKm,
        replies,
      }
    : null;
}
export default locate;
