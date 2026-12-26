<script setup>
import {
  ref,
  shallowRef,
  computed,
  defineAsyncComponent,
  onUnmounted,
} from "vue";
import {
  mdiGithub,
  mdiArrowRight,
  mdiArrowTopRight,
  mdiClose,
  mdiPlus,
  mdiMinus,
  mdiArrowExpand,
} from "@mdi/js";
import { measure, nodes, distance } from "ping-locate";
import { version } from "ping-locate/package.json";
import CodePanel from "./CodePanel.vue";
import MiniGlobe from "./MiniGlobe.vue";
import AgentPrompt from "./AgentPrompt.vue";
const Agents = defineAsyncComponent(() => import("./Agents.vue"));
const Globe = defineAsyncComponent(() => import("./Globe.vue"));
const Docs = defineAsyncComponent(() => import("./Docs.vue"));
const docs = location.pathname.replace(/\/$/, "") === "/docs";
const agents = location.pathname.replace(/\/$/, "") === "/agents";
if (agents) document.title = "Agent 接入指南 · Ping Locate";
if (docs) document.title = "调用文档 · Ping Locate";
const repo = "https://github.com/Sunwuyuan/ping-locate";
const running = ref(false),
  status = ref("等待测量"),
  progress = ref(0),
  samples = shallowRef([]),
  position = shallowRef(null),
  result = shallowRef(null),
  error = ref("");
const globe = ref(),
  mapOpen = ref(false),
  selected = ref(null),
  gps = ref(null),
  gpsStatus = ref(""),
  accumulate = ref(false),
  tab = ref("JavaScript"),
  unit = ref("km");
const stageNames = {
  scouts: "测量全球节点",
  nearby: "测量附近节点",
  refine: "复测最快节点",
};
const format = (km) =>
  Math.round(km * (unit.value === "mi" ? 0.621371 : 1)).toLocaleString() +
  " " +
  unit.value;
const code = computed(() => {
  if (tab.value === "JavaScript")
    return `import { locate } from 'ping-locate'\n\nconst point = await locate()\n\nif (point) {\n  console.log(point.city)\n  console.log(point.lat, point.lon)\n}`;
  const p = position.value;
  return JSON.stringify(
    p
      ? {
          city: p.city?.name ?? null,
          lat: +p.lat.toFixed(4),
          lon: +p.lon.toFixed(4),
          radiusKm: +p.radiusKm.toFixed(1),
          replies: result.value?.replies ?? samples.value.length,
        }
      : {
          stage: status.value,
          replies: result.value?.replies ?? samples.value.length,
          position: null,
        },
    null,
    2,
  );
});
let controller;
async function start() {
  if (running.value) {
    controller.abort();
    return;
  }
  const previous = accumulate.value ? samples.value : [];
  controller = new AbortController();
  running.value = true;
  position.value = null;
  result.value = null;
  samples.value = [];
  selected.value = null;
  gps.value = null;
  gpsStatus.value = "";
  error.value = "";
  status.value = "连接节点";
  tab.value = "JSON";
  progress.value = 0;
  try {
    const data = await measure({
      signal: controller.signal,
      previous,
      onProgress: (e) => {
        status.value = stageNames[e.stage];
        progress.value = e.stage === "refine" ? 96 : (e.done / e.total) * 90;
        samples.value = e.samples;
        position.value = e.position;
      },
    });
    result.value = data;
    position.value = data.position;
    samples.value = data.samples;
    status.value = data.timedOut
      ? "已到时限"
      : `用时 ${(data.durationMs / 1000).toFixed(1)} 秒`;
    if (!data.position)
      error.value =
        data.reason === "inconsistent"
          ? "节点延迟相互冲突，换个网络再试。"
          : "有效回复不足，请检查网络后重试。";
  } catch (e) {
    status.value = controller.signal.aborted ? "已取消" : "测量失败";
    if (!controller.signal.aborted) error.value = e.message;
    position.value = null;
    samples.value = [];
    tab.value = "JavaScript";
  } finally {
    running.value = false;
  }
}
function compare() {
  const current = position.value;
  if (!navigator.geolocation) {
    gpsStatus.value = "设备定位不可用";
    return;
  }
  gpsStatus.value = "正在定位…";
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => {
      if (position.value === current) {
        gps.value = { lat: coords.latitude, lon: coords.longitude };
        gpsStatus.value = "";
      }
    },
    () => {
      if (position.value === current) gpsStatus.value = "未获得设备位置";
    },
    { timeout: 12000 },
  );
}
function focus(s) {
  selected.value = s?.ms ? s : null;
  if (s) globe.value?.focus(s);
}
function escape(e) {
  if (e.key === "Escape") mapOpen.value = false;
}
window.addEventListener("keydown", escape);
onUnmounted(() => {
  controller?.abort();
  window.removeEventListener("keydown", escape);
});
</script>
<template>
  <v-app>
    <header>
      <nav class="wrap">
        <a href="/" class="brand">
          <img src="/pin.svg" width="27" alt="" />
          Ping Locate
        </a>
        <div class="links">
          <a href="/" :aria-current="!docs && !agents ? 'page' : null"
            >在线测量</a
          >
          <a href="/docs" :aria-current="docs ? 'page' : null">调用文档</a>
          <a href="/agents" :aria-current="agents ? 'page' : null">Agent</a>
        </div>
        <div class="external">
          <a :href="repo" aria-label="GitHub">
            <v-icon :icon="mdiGithub" size="20" />
            <span>GitHub</span>
          </a>
          <a href="https://www.npmjs.com/package/ping-locate">
            npm
            <v-icon :icon="mdiArrowTopRight" size="15" />
          </a>
        </div>
      </nav>
    </header>
    <Docs v-if="docs" />
    <Agents v-else-if="agents" />
    <main v-else class="wrap home">
      <section class="hero">
        <div class="intro">
          <div class="eyebrow">PING-LOCATE / V{{ version }}</div>
          <h1 v-if="result && position">
            你可能在<br /><span>{{ position.city?.name || "估算点" }}</span
            >附近
          </h1>
          <h1 v-else>
            <b>用<span>网络延迟</span></b
            ><br /><b>估算你的位置</b>
          </h1>
          <p v-if="error" role="alert">{{ error }}</p>
          <p v-else-if="result && position">
            半峰值半径约 {{ format(position.radiusKm) }}，本地延迟
            {{ position.delayMs.toFixed(1) }} ms。代理和网络绕行会影响结果。
          </p>
          <p v-else>
            测量浏览器与全球节点之间的往返时间。<br />无需 GPS，也不查询 IP
            归属地。
          </p>
          <div class="actions">
            <v-btn
              variant="flat"
              color="primary"
              :append-icon="running ? mdiClose : mdiArrowRight"
              @click="start"
            >
              {{
                running ? "取消测量" : result || error ? "重新测量" : "开始测量"
              }}
            </v-btn>
            <AgentPrompt />
          </div>
          <div class="agent-links">
            <a href="/agents">Agent 文档 ↗</a><a href="/agents.md">Markdown</a
            ><a href="/llms.txt">llms.txt</a>
          </div>
        </div>
        <div class="orbital">
          <svg class="traces" viewBox="0 0 600 440" aria-hidden="true">
            <g
              fill="none"
              stroke="#deded8"
              stroke-width="1"
              stroke-dasharray="3 4"
            >
              <path d="M0 220H600M300 0V440" />
              <ellipse
                cx="300"
                cy="220"
                rx="275"
                ry="85"
                transform="rotate(-23 300 220)"
              />
              <ellipse
                cx="300"
                cy="220"
                rx="258"
                ry="106"
                transform="rotate(31 300 220)"
              />
            </g>
            <ellipse
              class="signal"
              fill="none"
              stroke="#f35b22"
              stroke-width="1.5"
              stroke-dasharray="38 1200"
              cx="300"
              cy="220"
              rx="275"
              ry="85"
              transform="rotate(-23 300 220)"
            />
          </svg>
          <MiniGlobe
            :position="position"
            :samples="samples"
            :running="running"
          />
          <button
            class="expand"
            aria-label="全屏查看地球"
            title="全屏查看地球"
            @click="mapOpen = true"
          >
            <v-icon :icon="mdiArrowExpand" size="20" />
          </button>
        </div>
      </section>
      <section class="readout" :class="{ running }">
        <v-progress-linear
          v-if="running"
          height="2"
          color="primary"
          :model-value="progress"
        />
        <div>
          <small>测量状态</small><strong role="status">{{ status }}</strong>
        </div>
        <div>
          <small>{{ running || result ? "响应节点" : "候选节点" }}</small
          ><strong>{{
            result?.replies ?? (running ? samples.length : nodes.length)
          }}</strong>
        </div>
        <div>
          <small>最短往返时间</small
          ><strong>{{
            samples.length ? samples[0].ms.toFixed(1) + " ms" : "—"
          }}</strong>
        </div>
        <div>
          <small>估算坐标</small
          ><strong>{{
            position
              ? `${position.lat.toFixed(2)}°, ${position.lon.toFixed(2)}°`
              : "—"
          }}</strong>
        </div>
      </section>
      <div v-if="result" class="details">
        <div class="row">
          <label>
            <input type="checkbox" v-model="accumulate" />
            累积测量
          </label>
          <button @click="unit = unit === 'km' ? 'mi' : 'km'">
            单位 {{ unit }}
          </button>
          <template v-if="position">
            <span v-if="gps">
              与 GPS 相距 {{ format(distance(gps, position)) }}
            </span>
            <button v-else @click="compare">
              {{ gpsStatus || "与 GPS 对比" }}
            </button>
          </template>
        </div>
        <details v-if="samples.length">
          <summary>节点明细（{{ samples.length }}）</summary>
          <table>
            <thead>
              <tr>
                <th>节点</th>
                <th>服务商</th>
                <th>往返延迟</th>
                <th>距离上限</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="s of samples" :key="s.id">
                <td>
                  <button
                    @click="
                      selected = s;
                      mapOpen = true;
                    "
                  >
                    {{ s.name }}
                  </button>
                </td>
                <td>{{ s.provider }}</td>
                <td>{{ s.ms.toFixed(1) }} ms</td>
                <td>{{ s.rangeKm >= 20015 ? "全球" : format(s.rangeKm) }}</td>
              </tr>
            </tbody>
          </table>
        </details>
      </div>
      <p class="privacy">
        点击测量后，所选节点会看到你的出口 IP。估算结果仅保留在当前页面。
      </p>
      <section class="integration">
        <div>
          <div class="eyebrow">JAVASCRIPT API</div>
          <h2>在项目中使用</h2>
          <p>安装 ping-locate，调用 locate() 获取参考城市、坐标和估算半径。</p>
          <a href="/docs">查看调用文档 →</a>
        </div>
        <CodePanel :code="code" :label="tab"
          ><template #label
            ><div class="tabs">
              <button
                v-for="name in ['JavaScript', 'JSON']"
                :key="name"
                :aria-pressed="tab === name"
                @click="tab = name"
              >
                {{ name }}
              </button>
            </div></template
          ></CodePanel
        >
      </section>
      <div v-if="mapOpen" class="map" role="dialog" aria-label="交互地球">
        <Globe
          ref="globe"
          v-bind="{ position, samples, selected, gps }"
          @select="focus"
          @vue:mounted="focus(selected || position)"
        />
        <div class="controls">
          <v-btn
            aria-label="关闭地球"
            :icon="mdiClose"
            @click="mapOpen = false"
          />
          <v-btn aria-label="放大" :icon="mdiPlus" @click="globe?.zoom(1.3)" />
          <v-btn
            aria-label="缩小"
            :icon="mdiMinus"
            @click="globe?.zoom(0.77)"
          />
        </div>
        <div class="credit">
          Natural Earth · 海缆 ©
          <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>
        </div>
      </div>
    </main>
    <footer class="wrap">
      <span>Ping Locate · MIT</span>
      <a href="https://roughlyhere.com/">灵感来自 Roughly Here ↗</a>
    </footer>
  </v-app>
</template>
