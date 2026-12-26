import { build } from "esbuild";
import { fileURLToPath } from "node:url";
const base = {
  absWorkingDir: fileURLToPath(
    new URL("../packages/ping-locate/", import.meta.url),
  ),
  entryPoints: ["index.js"],
  bundle: true,
  target: "es2019",
  minify: true,
};
await Promise.all([
  build({
    ...base,
    format: "cjs",
    platform: "node",
    outfile: "dist/index.cjs",
  }),
  build({
    ...base,
    format: "iife",
    globalName: "PingLocate",
    outfile: "dist/ping-locate.min.js",
  }),
]);
