<script setup>
import { ref, onMounted, nextTick } from "vue";
import CodePanel from "./CodePanel.vue";
import { version } from "ping-locate/package.json";
const mode = ref("ESM");
const snippets = {
  ESM: `import { locate } from 'ping-locate'

document.querySelector('button').onclick = async () => {
  const point = await locate()
  console.log(point?.city ?? '无法估算')
}`,
  CommonJS: `const { locate } = require('ping-locate')

locate().then(console.log).catch(console.error)`,
  CDN: `<button>测量位置</button>
<script src="https://cdn.jsdelivr.net/npm/ping-locate@${version}/dist/ping-locate.min.js"><\/script>
<script>
  document.querySelector('button').onclick = async () => {
    const point = await PingLocate.locate()
    console.log(point)
  }
<\/script>`,
};
const advanced = `import { measure } from 'ping-locate'

const controller = new AbortController()
// 在取消按钮的点击事件中调用 controller.abort()
try {
  const result = await measure({
    signal: controller.signal,
    maxDuration: 15000,
    onProgress({ stage, done, total }) {
      console.log(stage, done, total)
    }
  })
  console.log(result.position ?? result.reason)
} catch (error) {
  if (error.name !== 'AbortError') throw error
}`;
const offline = `import { estimate, distance } from 'ping-locate'

const point = estimate([
  { id: 'a', lat: 31.23, lon: 121.47, ms: 20 },
  { id: 'b', lat: 30.27, lon: 120.15, ms: 18 },
  { id: 'c', lat: 32.06, lon: 118.80, ms: 13 },
  { id: 'd', lat: 28.17, lon: 112.93, ms: 22 }
])
if (point) console.log(distance(point, point.fastest))`;
const sections = {
  start: "安装与调用",
  result: "返回结果",
  measure: "进度与取消",
  options: "参数参考",
  offline: "离线计算",
};
onMounted(async () => {
  await nextTick();
  document.getElementById(location.hash.slice(1))?.scrollIntoView();
});
</script>
<template>
  <main class="wrap docs">
    <aside>
      <div class="eyebrow">PING-LOCATE / V{{ version }}</div>
      <a v-for="(title, id) in sections" :key="id" :href="'#' + id">
        {{ title }}
      </a>
    </aside>
    <article>
      <section id="start">
        <h1>
          调用
          <span>文档</span>
        </h1>
        <p>
          在用户点击后调用
          <code>locate()</code>
          。测量发生在运行代码的设备上。在服务器上调用得到的是服务器的网络位置。
        </p>
        <CodePanel label="安装" code="npm install ping-locate" />
        <CodePanel label="调用示例" :code="snippets[mode]">
          <template #label>
            <div class="tabs">
              <button
                v-for="(_, key) in snippets"
                :key="key"
                :aria-pressed="mode === key"
                @click="mode = key"
              >
                {{ key }}
              </button>
            </div>
          </template>
        </CodePanel>
        <p>
          ESM 示例需要页面中有一个按钮。CDN 示例可直接保存为
          HTML，无需安装。包内含 TypeScript 声明。在线测速需要 Fetch 和
          AbortController，Node.js 建议使用 18 或更新版本。
        </p>
      </section>
      <section id="result">
        <h2>返回结果</h2>
        <p>
          下面是示例数据。
          <code>city</code>
          是最近的参考城市，可能为空。坐标使用十进制度，北纬、东经为正。
          <code>replies</code>
          是本轮响应节点数。
        </p>
        <CodePanel
          label="JSON · 示例"
          :code="
            JSON.stringify(
              {
                city: '武汉',
                lat: 30.504,
                lon: 114.25,
                radiusKm: 117.6,
                replies: 22,
              },
              null,
              2,
            )
          "
        />
        <p>
          <code>radiusKm</code>
          是似然达到峰值一半以上的区域折算成圆后的半径，单位为公里。它不保证设备位于圆内。有效回复少于
          4 个或没有可行估计时，
          <code>locate()</code>
          返回
          <code>null</code>
          。
        </p>
      </section>
      <section id="measure">
        <h2>进度与取消</h2>
        <p>
          <code>measure()</code>
          提供详细样本和中间估计。阶段依次为全球初测 scouts、周边补测 nearby
          和复测 refine。复测时节点计数不再增加。
        </p>
        <CodePanel label="JavaScript" :code="advanced" />
        <p>
          达到总时限时
          <code>timedOut</code>
          为 true，已有样本仍会参与计算。无结果时
          <code>reason</code>
          为 timeout（超时）、insufficient（回复不足）或
          inconsistent（约束冲突或无法定位）。主动取消会拒绝 Promise。
        </p>
      </section>
      <section id="options">
        <h2>参数参考</h2>
        <p>两个在线接口都接受同一个可选配置对象。</p>
        <table>
          <thead>
            <tr>
              <th>参数</th>
              <th>默认值与用途</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="(text, key) in {
                timeout: '单次探测上限，默认 6000 毫秒。',
                maxDuration: '整轮网络测量上限，默认 30000 毫秒。',
                concurrency: '同时测量的节点数，默认 6，复测最多 2。',
                signal: '传入 AbortController.signal 以便取消。',
                onProgress: '接收 stage、done、total、samples 和 position。',
                servers:
                  '自定义节点数组。每个节点需有唯一 id、lat、lon 及探测地址 url。',
                ping: '自定义 ping(server, signal)，返回往返毫秒数或 Promise。请响应取消信号。',
                cities: '参考城市数组，每项包含 name、lat 和 lon。',
                previous:
                  '传入上次的 samples 以合并最短延迟。更换网络后请清空。',
              }"
              :key="key"
            >
              <td>
                <code>{{ key }}</code>
              </td>
              <td>{{ text }}</td>
            </tr>
          </tbody>
        </table>
        <p>
          默认向公开节点发送不带凭据的 HEAD 请求，节点会看到出口
          IP。代理、VPN、内容安全策略和跨域请求限制都可能影响测量。
        </p>
      </section>
      <section id="offline">
        <h2>离线计算</h2>
        <p>
          已有延迟数据时，传入至少 4 个不同节点的样本。
          <code>estimate()</code>
          返回详细位置或 null，
          <code>distance()</code>
          返回球面距离，单位为公里。
        </p>
        <CodePanel label="JavaScript" :code="offline" />
      </section>
    </article>
  </main>
</template>
