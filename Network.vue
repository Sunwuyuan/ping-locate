<script setup>
import { geoEquirectangular, geoPath } from "d3-geo";
import { feature } from "topojson-client";
import land from "world-atlas/land-110m.json";
import { nodes } from "ping-locate";
defineProps(["position", "samples"]);
const project = geoEquirectangular()
  .translate([260, 140])
  .scale(510 / (Math.PI * 2));
const outline = geoPath(project)(feature(land, land.objects.land));
const point = (p) => `translate(${project([p.lon, p.lat])})`;
</script>
<template>
  <svg
    viewBox="0 0 520 230"
    class="network"
    role="img"
    aria-label="全球候选节点分布，橙色表示已响应节点"
  >
    <defs>
      <pattern id="dots" width="4.5" height="4.5" patternUnits="userSpaceOnUse">
        <circle cx="2" cy="2" r="1.22" fill="#666662" />
      </pattern>
    </defs>
    <path :d="outline" fill="url(#dots)" />
    <circle
      v-for="s in nodes"
      :key="s.id"
      :transform="point(s)"
      r="1.55"
      fill="#c6c6be"
    >
      <title>{{ s.name }}</title>
    </circle>
    <circle
      v-for="s in samples"
      :key="'r' + s.id"
      :transform="point(s)"
      r="2.7"
      fill="#ff865b"
    >
      <title>{{ s.name }} · {{ s.ms.toFixed(1) }} ms</title>
    </circle>
    <g v-if="position" :transform="point(position)" stroke="#fff" fill="none">
      <circle r="10" />
      <circle r="5" fill="#f35b22" />
    </g>
  </svg>
</template>
