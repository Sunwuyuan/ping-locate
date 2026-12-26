<script setup>
import { ref, shallowRef, computed, onUnmounted } from "vue";
import {
  mdiPlus,
  mdiMinus,
  mdiEyeOutline,
  mdiEyeOffOutline,
  mdiCrosshairsGps,
  mdiVolumeHigh,
  mdiVolumeOff,
  mdiClose,
  mdiContentCopy,
  mdiEarth,
  mdiRestore,
} from "@mdi/js";
import { measure, distance, nodes } from "latency-atlas";
import Globe from "./Globe.vue";
const globe = ref(),
  about = ref(false),
  hidden = ref(false),
  list = ref(false),
  running = ref(false),
  error = ref(""),
  notice = ref("");
const position = shallowRef(null),
  samples = shallowRef([]),
  selected = ref(null),
  gps = ref(null),
  pending = ref(false);
const unit = ref(localStorage.getItem("unit") || "km"),
  sound = ref(localStorage.getItem("sound") === "true"),
  accumulate = ref(false);
const stage = ref(""),
  progress = ref(0),
  count = ref(0);
const stages = {
  scouts: "正在测量全球节点",
  nearby: "正在测量附近节点",
  refine: "正在复测最快节点",
};
const format = (km) =>
  Math.round(km * (unit.value === "mi" ? 0.621371 : 1)).toLocaleString() +
  " " +
  unit.value;
const coord = computed(() => {
  const { lat, lon } = position.value;
  return `${Math.abs(lat).toFixed(2)}° ${lat >= 0 ? "N" : "S"}　${Math.abs(lon).toFixed(2)}° ${lon >= 0 ? "E" : "W"}`;
});
let controller,
  audio,
  version = 0;
function tone(frequency) {
  if (!sound.value || !window.AudioContext) return;
  audio ??= new AudioContext();
  const sine = audio.createOscillator(),
    gain = audio.createGain();
  sine.frequency.value = frequency;
  gain.gain.value = 0.04;
  gain.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + 0.26);
  sine.connect(gain).connect(audio.destination);
  sine.start();
  sine.stop(audio.currentTime + 0.27);
}
function select(s) {
  selected.value = s?.ms ? s : null;
  if (s) globe.value.focus(s);
  if (innerWidth < 1040) list.value = false;
}
function reset() {
  controller?.abort();
  version++;
  pending.value = false;
  gps.value = null;
  position.value = null;
  samples.value = [];
  selected.value = null;
  running.value = false;
  error.value = "";
  list.value = false;
  progress.value = 0;
  count.value = 0;
}
async function start() {
  const previous = accumulate.value ? samples.value : [];
  reset();
  const run = version;
  controller = new AbortController();
  running.value = true;
  stage.value = "scouts";
  list.value = innerWidth >= 1040;
  tone(430);
  let lastStage = "";
  try {
    const result = await measure({
      signal: controller.signal,
      previous,
      onProgress: (e) => {
        stage.value = e.stage;
        progress.value = e.stage === "refine" ? 96 : (e.done / e.total) * 90;
        count.value = e.total;
        samples.value = e.samples;
        if (e.position) {
          position.value = e.position;
          if (lastStage !== stage.value) {
            lastStage = stage.value;
            globe.value.focus(e.position);
            tone(540);
          }
        }
      },
    });
    if (run !== version) return;
    position.value = result.position;
    samples.value = result.samples;
    selected.value = null;
    if (position.value) {
      globe.value.focus(position.value);
      tone(740);
    } else
      error.value =
        result.replies < 4
          ? "有效回复不足，请检查网络后重试。"
          : "延迟数据无法确定范围，请切换网络或关闭代理后重试。";
  } catch (e) {
    if (run === version) error.value = "测量失败，请稍后重试。";
  } finally {
    if (run === version) running.value = false;
  }
}
function compare() {
  if (!navigator.geolocation) {
    notice.value = "当前环境不支持设备定位";
    return;
  }
  const run = version;
  pending.value = true;
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => {
      if (run === version) {
        gps.value = { lat: coords.latitude, lon: coords.longitude };
        pending.value = false;
        select(position.value);
      }
    },
    () => {
      if (run === version) {
        notice.value = "无法获取设备位置，请检查定位权限";
        pending.value = false;
      }
    },
    { timeout: 12000 },
  );
}
async function copy() {
  const p = position.value;
  try {
    await navigator.clipboard.writeText(
      `网络延迟估算 · ${p.city.name}附近 · ${coord.value} · 半峰值半径 ${format(p.radiusKm)}`,
    );
    notice.value = "已复制估算结果";
  } catch {
    notice.value = "无法写入剪贴板";
  }
}
function key(e) {
  if (e.key.toLowerCase() === "h" && !e.metaKey && !e.ctrlKey && !about.value)
    hidden.value = !hidden.value;
}
window.addEventListener("keydown", key);
onUnmounted(() => {
  window.removeEventListener("keydown", key);
  controller?.abort();
  audio?.close();
});
</script>
<template>
  <v-app>
    <main>
      <Globe
        ref="globe"
        v-bind="{ position, samples, gps, selected, hidden }"
        @select="select"
      />
      <template v-if="!hidden">
        <header>
          <div>
            <h1>
              <svg
                width="26"
                height="26"
                viewBox="0 0 28 28"
                fill="none"
                stroke="currentColor"
                stroke-width="1.5"
              >
                <circle cx="14" cy="14" r="10" />
                <circle cx="14" cy="14" r="3" fill="currentColor" />
                <path d="M14 0v7m0 14v7M0 14h7m14 0h7" /></svg
              >ROUGHLY HERE
            </h1>
            <p>仅凭网络延迟估算位置</p>
          </div>
          <nav>
            <v-btn
              :icon="sound ? mdiVolumeHigh : mdiVolumeOff"
              aria-label="切换音效"
              @click="
                sound = !sound;
                localStorage.setItem('sound', sound);
                tone(520);
              "
            />
            <v-btn-toggle
              v-model="unit"
              mandatory
              color="primary"
              @update:model-value="localStorage.setItem('unit', $event)"
              ><v-btn value="km">km</v-btn
              ><v-btn value="mi">mi</v-btn></v-btn-toggle
            >
            <v-btn @click="about = true">原理</v-btn>
          </nav>
        </header>
        <aside v-if="list && (running || samples.length)" class="panel">
          <div class="row">
            <strong>测速节点 · {{ samples.length }}</strong
            ><v-btn
              :icon="mdiClose"
              size="small"
              aria-label="关闭节点列表"
              @click="list = false"
            />
          </div>
          <div class="entry legend">
            <span>位置</span><span>往返延迟</span><span>距离上限</span>
          </div>
          <div class="scroll">
            <button
              v-for="s in samples"
              :key="s.id"
              class="entry"
              :class="{ active: selected?.id === s.id }"
              :title="s.provider"
              @click="select(s)"
            >
              <span>{{ s.name }}</span
              ><span>{{ s.ms.toFixed(1) }} ms</span
              ><span>{{
                s.rangeKm >= 20015 ? "全球" : format(s.rangeKm)
              }}</span>
            </button>
          </div>
        </aside>
        <section class="panel" aria-live="polite">
          <template v-if="running"
            ><h2>{{ stages[stage] }}</h2>
            <v-progress-linear
              :model-value="progress"
              color="primary"
              height="3"
              class="my-3"
            />
            <div class="row">
              <p>
                {{ samples.length }} / {{ count || 56 }} 个节点已回复<span
                  v-if="position"
                >
                  · {{ position.city.name }}附近</span
                >
              </p>
              <v-btn @click="reset">取消</v-btn>
            </div></template
          >
          <template v-else-if="position">
            <div class="row">
              <h2>{{ position.city.name }}附近</h2>
              <v-btn
                :icon="mdiContentCopy"
                size="small"
                aria-label="复制结果"
                @click="copy"
              />
            </div>
            <p class="coord">
              {{ coord }} · 半峰值半径 {{ format(position.radiusKm) }}
            </p>
            <p>
              本地延迟 {{ position.delayMs.toFixed(1) }} ms · 绕行系数
              {{ position.inflation.toFixed(2)
              }}<span v-if="position.excluded.length">
                · 已排除 {{ position.excluded.length }} 个异常节点</span
              >
            </p>
            <div class="row">
              <v-checkbox-btn
                v-model="accumulate"
                label="累积测量"
                color="primary"
                density="compact"
              /><span v-if="gps"
                >与 GPS 相距 {{ format(distance(gps, position)) }}</span
              ><v-btn v-else :loading="pending" @click="compare"
                >与 GPS 对比</v-btn
              >
            </div>
            <div class="actions">
              <v-btn variant="flat" color="primary" @click="start"
                >重新测量</v-btn
              ><v-btn @click="list = !list">节点 {{ samples.length }}</v-btn
              ><v-btn @click="reset">重置</v-btn>
            </div>
          </template>
          <template v-else
            ><h2>
              {{ error ? "无法估算位置" : "信号往返一次，能推算出你在哪吗？" }}
            </h2>
            <p>{{ error || "测量全球服务器的响应时间，逐步缩小范围。" }}</p>
            <div class="actions">
              <v-btn
                variant="flat"
                color="primary"
                size="large"
                :prepend-icon="mdiCrosshairsGps"
                @click="start"
                >{{ error ? "重试" : "开始测量" }}</v-btn
              ><v-btn v-if="error" @click="reset">重置</v-btn
              ><small v-else>无需 GPS，也不查询 IP 归属地</small>
            </div></template
          >
        </section>
        <footer>
          地图 · Natural Earth　海缆 ·
          <a href="https://www.openstreetmap.org/copyright" target="_blank"
            >© OpenStreetMap</a
          >
        </footer>
      </template>
      <div class="tools">
        <template v-if="!hidden"
          ><v-btn
            v-if="running && !list"
            :icon="mdiEarth"
            aria-label="节点列表"
            @click="list = true" /><v-btn
            v-if="position"
            :icon="mdiRestore"
            aria-label="返回估算位置"
            @click="select(position)" /><v-btn
            :icon="mdiPlus"
            aria-label="放大"
            @click="globe.zoom(1.25)" /><v-btn
            :icon="mdiMinus"
            aria-label="缩小"
            @click="globe.zoom(0.8)" /></template
        ><v-btn
          :icon="hidden ? mdiEyeOffOutline : mdiEyeOutline"
          aria-label="切换界面 (H)"
          @click="hidden = !hidden"
        />
      </div>
      <v-dialog v-model="about" max-width="480"
        ><v-card title="如何用延迟估算位置？"
          ><v-card-text class="info">
            <p>
              光在光纤中每毫秒约走 200 公里。一次往返耗时 10 毫秒，单程最多约
              1,000 公里，再加上服务器位置的不确定性，就得到白圈标出的上限。
            </p>
            <p>
              从 {{ nodes.length }} 个候选节点中分批选择最多 56
              个，拟合本地延迟和线路绕行程度。暖色标记估算点，半峰值半径表示似然达到峰值一半以上的区域折算成圆后的半径。代理、网络拥塞和节点偏差都会影响结果。
            </p>
            <p>
              拖动旋转，滚轮或双指缩放。选择节点查看距离上限，按 H
              隐藏界面。蓝线是海缆，连向估算点的弧线仅示意直线距离。
            </p>
            <p>
              点击测量后，云服务、镜像站和高校等公开节点会看到你的出口
              IP。计算在本机完成。累积测量只在当前页面保留，换网络后请重置。仅点击对比时请求设备定位。
            </p>
            <p>
              参考
              <a href="https://roughlyhere.com/" target="_blank"
                >Roughly Here</a
              >
              · Gage Berghoff。海缆数据 © OpenStreetMap contributors，ODbL 1.0。
            </p>
            <a href="https://github.com/Sunwuyuan/roughly-here" target="_blank">在 GitHub 查看源码</a>
          </v-card-text
          ><v-card-actions
            ><v-spacer /><v-btn @click="about = false"
              >关闭</v-btn
            ></v-card-actions
          ></v-card
        ></v-dialog
      >
      <v-snackbar
        :model-value="!!notice"
        @update:model-value="notice = ''"
        :timeout="2200"
        >{{ notice }}</v-snackbar
      >
    </main></v-app
  >
</template>
<style>
html {
  overflow: hidden !important;
}
main {
  position: fixed;
  inset: 0;
  color: #eef3f7;
  font-family: system-ui, sans-serif;
  font-size: 14px;
  font-variant-numeric: tabular-nums;
}
header,
section,
aside,
footer,
.tools {
  position: absolute;
}
header,
.row,
nav,
.actions,
h1 {
  display: flex;
  align-items: center;
}
header,
.row {
  justify-content: space-between;
}
header {
  inset: 24px 26px auto;
  align-items: flex-start;
  pointer-events: none;
}
nav {
  pointer-events: auto;
  gap: 8px;
}
h1 {
  font-size: 16px;
  letter-spacing: 2px;
  gap: 10px;
  margin-bottom: 6px;
}
h1 svg,
.active {
  color: #ffb46c;
}
h2 {
  font-size: 22px;
  font-weight: 600;
  line-height: 1.5;
}
p,
small,
.legend,
footer {
  color: #aebcca;
}
p {
  line-height: 1.7;
}
small {
  font-size: 13px;
}
main .v-btn {
  text-transform: none;
  letter-spacing: 0;
}
nav > .v-btn,
nav .v-btn-toggle,
.tools .v-btn,
.panel {
  background: #141e27f7;
  border: 1px solid #36414c;
  border-radius: 5px !important;
}
nav .v-btn,
nav .v-btn-toggle,
.tools .v-btn {
  height: 36px !important;
}
nav .v-btn-toggle .v-btn,
nav > .v-btn {
  padding: 0 12px;
  min-width: 0;
}
nav .v-btn--icon,
.tools .v-btn {
  width: 36px;
  font-size: 13px;
}
.tools {
  right: 26px;
  bottom: 48px;
  display: grid;
  gap: 6px;
}
section {
  width: min(510px, calc(100% - 28px));
  bottom: 30px;
  left: 50%;
  transform: translateX(-50%);
  padding: 18px 21px;
  max-height: 80dvh;
  overflow: auto;
}
section > p {
  margin-top: 6px;
}
.actions {
  gap: 14px;
  margin-top: 16px;
}
.row + .actions {
  margin-top: 8px;
}
.coord {
  color: #ffcb95;
}
.v-checkbox-btn .v-label {
  font-size: 14px;
}
footer {
  right: 26px;
  bottom: 15px;
  font-size: 11px;
}
a {
  color: inherit;
}
aside {
  top: 110px;
  bottom: 30px;
  left: 26px;
  width: min(300px, calc(50vw - 310px));
  display: flex;
  flex-direction: column;
  z-index: 1;
}
aside .row {
  padding: 7px 10px 7px 15px;
}
.scroll {
  overflow: auto;
  scrollbar-width: thin;
}
.entry {
  display: grid;
  grid-template-columns: 1fr 72px 88px;
  font-size: 13px;
  text-align: right;
  width: 100%;
  border-top: 1px solid #33404b;
  padding: 9px 12px;
}
.entry span:first-child {
  text-align: left;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
button.entry:hover,
.active {
  background: #23323e;
}
.info p {
  margin-bottom: 12px;
}
.legend {
  font-size: 12px;
}
@media (max-width: 1150px) {
  aside {
    width: 290px;
    bottom: 265px;
  }
  footer {
    display: none;
  }
}
@media (max-width: 1039px) {
  aside {
    inset: 80px auto 20px 12px;
    width: min(320px, 90vw);
    background: #141e27;
    box-shadow: 0 8px 30px #0006;
  }
}
@media (max-width: 759px) {
  header {
    inset: 15px 14px auto;
  }
  h1 {
    font-size: 12px;
    gap: 6px;
    letter-spacing: 1px;
  }
  h1 svg {
    width: 20px;
  }
  header p {
    display: none;
  }
  nav {
    gap: 4px;
  }
  nav .v-btn-toggle .v-btn,
  nav > .v-btn {
    padding: 0 8px;
    font-size: 12px;
  }
  section {
    bottom: 14px;
    padding: 14px;
  }
  h2 {
    font-size: 18px;
  }
  small {
    font-size: 11px;
  }
  .actions {
    gap: 7px;
  }
  .actions .v-btn {
    padding: 0 12px;
  }
  .tools {
    bottom: auto;
    top: 65px;
    right: 14px;
  }
  .tools .v-btn {
    width: 32px;
    height: 32px !important;
  }
  section p {
    font-size: 13px;
  }
  .coord {
    font-size: 12px;
  }
}
@media (max-height: 540px) {
  section {
    width: min(490px, 76vw);
    bottom: 8px;
    padding: 10px 14px;
  }
  footer {
    display: none;
  }
  aside {
    bottom: 10px;
  }
  header {
    top: 10px;
  }
  .tools {
    top: 60px;
    bottom: auto;
  }
}
main nav .v-btn--icon,
main .tools .v-btn--icon {
  min-width: 0;
  width: 36px;
  height: 36px !important;
}
main .v-btn-toggle .v-btn {
  padding: 0 11px;
}
main .v-btn-toggle .v-btn--active {
  background: #ffb46c;
  color: #111a22 !important;
}
main .v-btn-toggle .v-btn--active .v-btn__overlay {
  opacity: 0;
}
@media (max-width: 365px) {
  header h1 {
    font-size: 10px;
    letter-spacing: 0;
  }
  main .v-btn-toggle .v-btn {
    padding: 0 6px;
  }
  .actions {
    flex-wrap: wrap;
  }
}
</style>
