# Ping Locate integration guide for coding agents

Package `ping-locate` 0.2.x estimates an approximate network location from round-trip latency. It has no runtime dependencies and includes TypeScript types.

- Website: https://where.wuyuan.dev/
- Human API reference: https://where.wuyuan.dev/docs
- Source and tests: https://github.com/Sunwuyuan/ping-locate
- Package: https://www.npmjs.com/package/ping-locate

## Integration

Install `ping-locate` using the project's package manager, e.g. `npm install ping-locate`. Run in the visitor's browser after a user action. A server, CI job or remote agent measures its own network location. Never present that as the visitor's location. Do not run a live probe just to read these docs.

Explain that public probe endpoints see the network exit IP. The library sends credential-free HEAD requests and uses no GPS or IP lookup. Keep results local unless the user explicitly requests otherwise. VPNs, proxies, request blocking and indirect routes can distort estimates. Never use the result as proof of jurisdiction or an exact address.

## Minimal call

```js
import { locate } from 'ping-locate'

// Invoke from the UI action handler.
const point = await locate()
if (point) console.log(point.city, point.lat, point.lon, point.radiusKm, point.replies)
```

`locate()` resolves to null if the measurement is inconclusive. `city` is a nullable string. Coordinates are decimal degrees, north and east positive. `radiusKm` is the equivalent radius of the half-peak likelihood area, not a confidence bound. CommonJS uses `const { locate } = require('ping-locate')`. For a classic script load https://cdn.jsdelivr.net/npm/ping-locate@0.2.0/dist/ping-locate.min.js and call `PingLocate.locate()`.

## Progress, cancellation and failure

```js
import { measure } from 'ping-locate'

export function startMeasurement(onProgress) {
  const controller = new AbortController()
  const result = measure({signal: controller.signal, onProgress, maxDuration: 30000})
  return { result, cancel: () => controller.abort() }
}
```

Await `result` in a try/catch/finally block. Call `cancel()` when the user cancels or the component unmounts. Ignore AbortError for normal cancellation, handle other errors, and release the loading state. Prevent overlapping runs or discard stale callbacks.

- `onProgress({stage, done, total, samples, position})` receives tentative estimates. Stages are `scouts`, `nearby`, `refine`. Refinement repeats probes without increasing `done`. Wait for resolution to mark completion.
- `measure()` resolves to `{position, samples, replies, timedOut, durationMs, reason}`. Read `position.city?.name`, `position.lat`, `position.lon`, `position.radiusKm`. A timeout may still yield a usable position.
- If position is null, distinguish `timeout`, `insufficient` and `inconsistent`. Show retry and never invent coordinates. At least four valid distinct nodes are necessary.
- Both online calls take optional `signal`, `onProgress`, `timeout` (6000 ms per probe), `maxDuration` (30000 ms for the network run), `concurrency` (6), `servers`, `ping`, `cities`, `previous`. Reuse previous samples only on the same network. Fetch and AbortController are required for built-in probes.

## Offline verification

Use injected probes for tests. The following case runs without external requests.

```js
import { measure, nodes, distance } from 'ping-locate'

const origin = {lat: 30.6, lon: 114.3}
const servers = nodes.filter(s => distance(origin, s) < 1350).slice(0, 12)
const ok = await measure({servers, ping: s => 8 + 0.018 * distance(origin, s)})
if (!ok.position) throw Error('Missing estimate')
const empty = await measure({servers: []})
if (empty.reason !== 'insufficient') throw Error('Missing failure reason')
```

Also test a pre-aborted signal, a hanging adapter with a short deadline, rapid retries, and unmount cleanup. `estimate(samples)` solves offline using `{id, lat, lon, ms}` records. `distance(a,b)` returns kilometers. Report the files changed and checks performed.
