import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import vm from "node:vm";
import * as esm from "ping-locate";

const cjs = createRequire(import.meta.url)("ping-locate");
const browser = { atob };
vm.runInNewContext(
  await readFile(
    new URL("../packages/ping-locate/dist/ping-locate.min.js", import.meta.url),
    "utf8",
  ),
  browser,
);
for (const api of [cjs, browser.PingLocate]) {
  assert.deepEqual(Object.keys(api).sort(), Object.keys(esm).sort());
  assert.equal(api.nodes.length, esm.nodes.length);
  assert.equal(
    api.distance(api.nodes[0], api.nodes[1]),
    esm.distance(esm.nodes[0], esm.nodes[1]),
  );
}
