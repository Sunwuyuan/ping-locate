<script setup>
import { ref, onMounted, onUnmounted, watch } from "vue";
import {
  geoEquirectangular,
  geoOrthographic,
  geoPath,
  geoGraticule,
  geoDistance,
  geoInterpolate,
} from "d3-geo";
import { feature } from "topojson-client";
import land from "world-atlas/land-110m.json";
import { nodes } from "ping-locate";

const props = defineProps(["position", "samples", "running"]);
const surface = ref(),
  motion = matchMedia("(prefers-reduced-motion: reduce)");
const project = geoOrthographic().scale(168).translate([200, 200]);
const grid = geoGraticule().step([20, 20])(),
  xy = (p) => [p.lon, p.lat];
const points = [];
// Rasterize the coastlines once, then project an equal-spaced lattice of land dots.
function sampleLand() {
  const buffer = document.createElement("canvas");
  buffer.width = 720;
  buffer.height = 360;
  const ctx = buffer.getContext("2d", { willReadFrequently: true });
  geoPath(
    geoEquirectangular()
      .scale(360 / Math.PI)
      .translate([360, 180]),
    ctx,
  )(feature(land, land.objects.land));
  ctx.fill();
  const data = ctx.getImageData(0, 0, 720, 360).data;
  for (let lat = -88; lat < 90; lat += 1.55) {
    const width = 1.55 / Math.cos((lat * Math.PI) / 180);
    for (let lon = -180; lon < 180; lon += width) {
      const i = Math.floor(2 * (90 - lat)) * 720 + Math.floor(2 * (lon + 180));
      if (data[i * 4 + 3] > 90) points.push([lon, lat]);
    }
  }
}
let center = [104, 26],
  frame,
  last = 0,
  drag = null,
  flight,
  intersecting = true,
  observer,
  paused = false;
const toRad = Math.PI / 180;
function draw(t) {
  const el = surface.value,
    ctx = el.getContext("2d"),
    scale = el.width / 400;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.clearRect(0, 0, 400, 400);
  project.rotate([-center[0], -center[1]]);
  const path = geoPath(project, ctx),
    visible = (p) => geoDistance(center, p) < Math.PI / 2;
  function line(feature, color, width) {
    ctx.beginPath();
    path(feature);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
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
  dot([200, 200], 168, "#fff", "#cdcec8");
  line(grid, "#e6e6e1", 0.7);
  ctx.beginPath();
  for (const coord of points) {
    if (!visible(coord)) continue;
    const [x, y] = project(coord);
    const r = 1.45 - (0.75 * ((x - 200) ** 2 + (y - 200) ** 2)) / 168 ** 2;
    ctx.moveTo(x + r, y);
    ctx.arc(x, y, r, 0, Math.PI * 2);
  }
  ctx.fillStyle = "#83847e";
  ctx.fill();
  const source = props.samples.length ? props.samples : nodes;
  const marks = [];
  for (const s of source) {
    const coord = xy(s);
    if (!visible(coord)) continue;
    const pt = project(coord);
    if (
      marks.some(
        (m) => Math.hypot(pt[0] - m.pt[0], pt[1] - m.pt[1]) < (s.ms ? 12 : 39),
      )
    )
      continue;
    marks.push({ pt, coord });
  }
  const anchor = props.position ? xy(props.position) : marks[0]?.coord;
  if (anchor) {
    for (const { coord } of marks.slice(1, 10))
      line(
        { type: "LineString", coordinates: [anchor, coord] },
        "#f35b2277",
        0.95,
      );
  }
  for (const [i, { pt }] of marks.entries()) {
    dot(pt, 3.5, "#f35b22", "#fff");
    if (!motion.matches && !paused && (props.running || !props.position)) {
      const phase = (t / 2650 + i * 0.27) % 1;
      if (phase < 0.42) {
        ctx.globalAlpha = 0.75 - phase * 1.7;
        dot(pt, 4 + phase * 26, null, "#f35b22");
        ctx.globalAlpha = 1;
      }
    }
  }
  if (props.position && visible(anchor)) {
    const p = project(anchor);
    dot(p, 15, "#f35b2222", "#f35b22");
    dot(p, 6, "#f35b22", "white");
  }
  for (let i = 0; i < 96; i++) {
    const a = i * 3.75 * toRad,
      r = i % 8 === 0 ? 193 : 188;
    ctx.beginPath();
    ctx.moveTo(200 + 184 * Math.cos(a), 200 + 184 * Math.sin(a));
    ctx.lineTo(200 + r * Math.cos(a), 200 + r * Math.sin(a));
    ctx.lineWidth = 1;
    ctx.strokeStyle = i % 8 === 0 ? "#989992" : "#d7d8d2";
    ctx.stroke();
  }
}
function tick(t) {
  frame = 0;
  if (document.hidden || !intersecting) return;
  const staticView = motion.matches || paused;
  if (!last || t - last >= 40 || drag || staticView) {
    if (flight) {
      const f = staticView
        ? 1
        : Math.min(1, Math.max(0, (t - flight.start) / 850));
      center = flight.path(f * f * (3 - 2 * f));
      if (f === 1) flight = null;
    } else if (!staticView && !drag && !props.position)
      center[0] = (center[0] + Math.min(64, t - last) * 0.0035) % 360;
    draw(t);
    last = t;
  }
  if (!staticView && !drag && (flight || !props.position || props.running))
    frame = requestAnimationFrame(tick);
}
function refresh() {
  last = 0;
  if (!frame) frame = requestAnimationFrame(tick);
}
function focus(p) {
  if (!p) return;
  flight = { start: performance.now(), path: geoInterpolate(center, xy(p)) };
  refresh();
}
watch(
  () => props.position,
  (p, prev) => {
    if (p && (!prev || !props.running || geoDistance(xy(p), center) > 0.55))
      focus(p);
    refresh();
  },
);
watch(
  () => props.running,
  (r) => {
    if (!r) focus(props.position);
    refresh();
  },
);
watch(() => props.samples, refresh);
function down(e) {
  drag = [e.clientX, e.clientY];
  flight = null;
  surface.value.setPointerCapture(e.pointerId);
}
function move(e) {
  if (!drag) return;
  center = [
    center[0] - (e.clientX - drag[0]) * 0.42,
    Math.max(-85, Math.min(85, center[1] + (e.clientY - drag[1]) * 0.42)),
  ];
  drag = [e.clientX, e.clientY];
  refresh();
}
function up() {
  drag = null;
  refresh();
}
function pause(value) {
  paused = value;
  refresh();
}
onMounted(() => {
  surface.value.width = surface.value.height =
    400 * Math.min(devicePixelRatio, 2);
  sampleLand();
  refresh();
  motion.addEventListener("change", refresh);
  document.addEventListener("visibilitychange", refresh);
  observer = new IntersectionObserver(([entry]) => {
    intersecting = entry.isIntersecting;
    refresh();
  });
  observer.observe(surface.value);
});
onUnmounted(() => {
  cancelAnimationFrame(frame);
  observer.disconnect();
  motion.removeEventListener("change", refresh);
  document.removeEventListener("visibilitychange", refresh);
});
</script>
<template>
  <canvas
    ref="surface"
    class="mini"
    aria-label="可拖动的地球，展示节点分布与估算位置"
    @pointerenter="pause(true)"
    @pointerleave="pause(false)"
    @pointerdown="down"
    @pointermove="move"
    @pointerup="up"
    @pointercancel="up"
  />
</template>
