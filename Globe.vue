<script setup>
import { ref, shallowRef, onMounted, onUnmounted, watch } from "vue";
import {
  geoOrthographic,
  geoPath,
  geoCircle,
  geoGraticule10,
  geoDistance,
  geoInterpolate,
} from "d3-geo";
import { feature, mesh } from "topojson-client";
import world from "world-atlas/countries-50m.json";
import coarse from "world-atlas/land-110m.json";
import cities from "./cities.json";
import { nodes, logLikelihood } from "latency-atlas";
import cableData from "./cables.json";
const cables = cableData.cables.map((c) => ({
  name: c.name || "海底光缆",
  km: c.km,
  type: "MultiLineString",
  coordinates: c.lines.map((line) =>
    Array.from({ length: line.length / 2 }, (_, i) =>
      line.slice(i * 2, i * 2 + 2),
    ),
  ),
}));
let cablePaths = [];

const props = defineProps(["position", "samples", "gps", "selected", "hidden"]);
const emit = defineEmits(["select"]);
const canvas = ref(),
  tip = shallowRef(null);
const land = feature(world, world.objects.land),
  preview = feature(coarse, coarse.objects.land);
const borders = mesh(world, world.objects.countries, (a, b) => a !== b);
const grid = geoGraticule10(),
  sphere = { type: "Sphere" },
  projection = geoOrthographic().precision(0.45);
const xy = (p) => [p.lon, p.lat];
const lights = cities.map((c) => [
  xy(c),
  Math.max(0.36, Math.log10(Math.max(1, c.pop)) * 0.38 - 1.35),
  c.name,
]);
let center = [112, 27],
  scale = 1,
  frame,
  flight,
  observer,
  targets = [],
  radius;
const pointers = new Map();
function invalidate() {
  if (!frame) frame = requestAnimationFrame(draw);
}
function zoom(f) {
  scale = Math.min(10, Math.max(0.65, scale * f));
  invalidate();
}
function focus(point) {
  cancelAnimationFrame(flight);
  const interpolate = geoInterpolate(center, xy(point)),
    start = performance.now();
  function tick(now) {
    const t = Math.min(1, (now - start) / 650);
    center = interpolate(t * t * (3 - 2 * t));
    flight = t < 1 ? requestAnimationFrame(tick) : 0;
    invalidate();
  }
  flight = requestAnimationFrame(tick);
}
defineExpose({ zoom, focus });
function draw() {
  frame = 0;
  const el = canvas.value,
    w = el.clientWidth,
    h = el.clientHeight,
    dpr = Math.min(2, devicePixelRatio);
  if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) {
    el.width = Math.round(w * dpr);
    el.height = Math.round(h * dpr);
  }
  const ctx = el.getContext("2d"),
    mobile = w < 760,
    moving = flight || pointers.size;
  const x = w / 2,
    y = props.hidden ? h / 2 : h * (mobile ? 0.405 : 0.465);
  radius =
    Math.min(w * (mobile ? 0.47 : 0.415), h * (mobile ? 0.34 : 0.435)) * scale;
  projection.translate([x, y]).scale(radius).rotate([-center[0], -center[1]]);
  const path = geoPath(projection, ctx);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  function shape(obj, fill, stroke, width = 1) {
    ctx.beginPath();
    path(obj);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = width;
      ctx.stroke();
    }
  }
  function dot([x, y], r, fill, stroke) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.lineWidth = 1;
      ctx.strokeStyle = stroke;
      ctx.stroke();
    }
  }
  function glow(pt, r, color) {
    const g = ctx.createRadialGradient(...pt, 0, ...pt, r);
    g.addColorStop(0, color);
    g.addColorStop(1, "transparent");
    dot(pt, r, g);
  }
  const visible = (p) => geoDistance(center, p) < Math.PI / 2;
  ctx.shadowColor = "#77bfff55";
  ctx.shadowBlur = 22 * dpr;
  shape(sphere, "#101d29");
  ctx.shadowBlur = 0;
  shape(moving ? preview : land, "#233444", "#7793a8", 0.7);
  if (!moving) shape(borders, null, "#57718599", 0.55);
  shape(grid, null, "#a6c7e124", 0.5);
  cablePaths = [];
  if (!moving)
    for (const c of cables) {
      const data = geoPath(projection)(c);
      if (!data) continue;
      const line = new Path2D(data);
      cablePaths.push({ line, c });
      ctx.lineWidth = tip.value?.s === c ? 2 : 0.75;
      ctx.strokeStyle = tip.value?.s === c ? "#83d5ff" : "#5d9fda55";
      ctx.stroke(line);
    }
  const rim = ctx.createRadialGradient(x, y, 0, x, y, radius);
  rim.addColorStop(0, "#00000000");
  rim.addColorStop(0.79, "#070b1230");
  rim.addColorStop(0.975, "#669cce26");
  rim.addColorStop(1, "#a2cff455");
  shape(sphere, rim, "#94bad455");
  ctx.save();
  ctx.beginPath();
  path(sphere);
  ctx.clip();
  const labels = [];
  for (const [coord, size, name] of lights) {
    if (!visible(coord)) continue;
    const pt = projection(coord);
    if (pt[0] < 0 || pt[1] < 0 || pt[0] > w || pt[1] > h) continue;
    if (size > 1 && !moving) glow(pt, size * 6, "#ffd9aa77");
    dot(pt, size * 0.74, size > 0.9 ? "#ffe5bc" : "#fbdbad99");
    if (
      scale > 1.55 &&
      !moving &&
      size > 1.5 - scale * 0.17 &&
      !labels.some(
        ([a, b]) => Math.abs(a - pt[0]) < 85 && Math.abs(b - pt[1]) < 22,
      )
    ) {
      labels.push(pt);
      ctx.font = "12px sans-serif";
      ctx.fillStyle = "#ebf2fc";
      ctx.fillText(name, pt[0] + 5, pt[1] - 4);
    }
  }
  const pos = props.position;
  function circle(p, km, fill, stroke) {
    if (km < 20015)
      shape(
        geoCircle()
          .center(xy(p))
          .radius(km / 111.195)(),
        fill,
        stroke,
      );
  }
  function route(a, b, color) {
    shape(
      { type: "LineString", coordinates: [xy(a), xy(b)] },
      null,
      color,
      0.95,
    );
  }
  if (pos) {
    for (const s of props.samples)
      route(pos, s, s.id === props.selected?.id ? "#ffbb72" : "#a5cfe53d");
    const limit = props.selected || pos.fastest;
    circle(limit, limit.rangeKm, "#ffbd6f09", "#ffffffcc");
    if (!moving && visible(xy(pos))) {
      const [cx, cy] = projection(xy(pos)),
        span = Math.min(260, Math.max(16, (4 * pos.radiusKm * radius) / 6371));
      const step = Math.max(1, Math.ceil(span / 55));
      for (let a = -span; a <= span; a += step)
        for (let b = -span; b <= span; b += step) {
          const [lon, lat] = projection.invert([cx + a, cy + b]);
          const weight = Math.exp(
            logLikelihood(pos.model, { lat, lon }) - pos.peak,
          );
          if (weight < 0.02) continue;
          ctx.fillStyle = `rgba(255,${Math.floor(90 + 150 * weight)},70,${Math.min(0.75, weight)})`;
          ctx.fillRect(cx + a, cy + b, step, step);
        }
    }
    if (props.gps) {
      route(pos, props.gps, "#76efb6");
      if (visible(xy(props.gps)))
        dot(projection(xy(props.gps)), 5, "#76efb6", "white");
    }
  }
  targets = [];
  const measured = new Map(props.samples.map((s) => [s.id, s]));
  for (const s of [...nodes, ...props.samples]) {
    if (!visible(xy(s))) continue;
    const pt = projection(xy(s)),
      sample = measured.get(s.id);
    if (sample && !s.ms) continue;
    targets.push({ pt, s: sample || s });
    dot(
      pt,
      sample ? 3.4 : 1.2,
      sample ? "#e6f6ff" : "#aacce6aa",
      sample ? "#122639" : null,
    );
    if (s.id === props.selected?.id) dot(pt, 7, null, "#ffb46c");
  }
  if (pos && visible(xy(pos))) {
    const pt = projection(xy(pos));
    glow(pt, 23, "#ff9933aa");
    dot(pt, 10, null, "white");
    dot(pt, 4, "#ffac45", "white");
  }
  ctx.restore();
}
let origin, dragged;
function down(e) {
  cancelAnimationFrame(flight);
  flight = 0;
  canvas.value.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, e);
  origin = e;
  dragged = pointers.size > 1;
  tip.value = null;
}
function hit(e) {
  const pt = [e.clientX, e.clientY];
  const node = targets.findLast(
    ({ pt: [x, y] }) => Math.hypot(x - e.clientX, y - e.clientY) < 7,
  );
  if (node) return node;
  const ctx = canvas.value.getContext("2d");
  ctx.save();
  ctx.resetTransform();
  ctx.lineWidth = 6;
  const cable = cablePaths.find(({ line }) => ctx.isPointInStroke(line, ...pt));
  ctx.restore();
  if (cable) return { pt, s: cable.c };
}
function move(e) {
  const prev = pointers.get(e.pointerId);
  if (!prev) {
    tip.value = hit(e);
    return;
  }
  const delta = (a, b) =>
    Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
  if (delta(origin, e) > 4) dragged = true;
  const other = [...pointers.values()].find((p) => p !== prev);
  if (other) zoom(delta(e, other) / Math.max(1, delta(prev, other)));
  else {
    center = [
      center[0] - ((e.clientX - prev.clientX) * 65) / radius,
      Math.max(
        -89,
        Math.min(89, center[1] + ((e.clientY - prev.clientY) * 65) / radius),
      ),
    ];
    invalidate();
  }
  pointers.set(e.pointerId, e);
}
function up(e) {
  pointers.delete(e.pointerId);
  invalidate();
  if (!dragged && e.type === "pointerup") {
    tip.value = hit(e);
    if (tip.value?.s.id) emit("select", tip.value.s);
  }
}
watch(() => tip.value?.s?.km, invalidate);
watch(
  () => [
    props.samples,
    props.gps,
    props.position,
    props.selected,
    props.hidden,
  ],
  invalidate,
);
onMounted(() => {
  observer = new ResizeObserver(invalidate);
  observer.observe(canvas.value);
});
onUnmounted(() => {
  observer.disconnect();
  cancelAnimationFrame(frame);
  cancelAnimationFrame(flight);
});
</script>
<template>
  <canvas
    ref="canvas"
    aria-label="可拖动、缩放的地球和测速节点"
    @pointerdown="down"
    @pointermove="move"
    @pointerup="up"
    @pointercancel="up"
    @pointerleave="tip = null"
    @wheel.prevent="zoom(Math.exp(-$event.deltaY * 0.0015))"
  />
  <div
    v-if="tip && !hidden"
    class="tip"
    :style="{ left: tip.pt[0] + 'px', top: tip.pt[1] + 'px' }"
  >
    {{ tip.s.name }}
    {{
      tip.s.ms ? Math.round(tip.s.ms) + " ms" : tip.s.km ? tip.s.km + " km" : ""
    }}
  </div>
</template>
<style scoped>
canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  touch-action: none;
  cursor: grab;
}
canvas:active {
  cursor: grabbing;
}
.tip {
  position: absolute;
  transform: translate(-50%, -140%);
  pointer-events: none;
  background: #10171e;
  padding: 4px 10px;
  font-size: 13px;
  white-space: nowrap;
}
</style>
