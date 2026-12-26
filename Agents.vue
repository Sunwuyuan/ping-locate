<script setup>
import AgentPrompt from "./AgentPrompt.vue";
import CodePanel from "./CodePanel.vue";
const sample = `import { measure } from 'ping-locate'

export async function locateVisitor(signal, onProgress) {
  const { position, reason, timedOut } = await measure({
    signal, onProgress, maxDuration: 30000
  })
  if (!position) return { reason }
  const { city, lat, lon, radiusKm } = position
  return { city: city?.name ?? null, lat, lon, radiusKm, timedOut }
}`;
</script>
<template>
  <main class="wrap docs agents">
    <aside>
      <div class="eyebrow">FOR AGENTS</div>
      <a href="#prompt">接入提示词</a><a href="#example">调用示例</a
      ><a href="#checks">验收要点</a>
    </aside>
    <article>
      <section id="prompt">
        <h1><span>Agent</span> 接入指南</h1>
        <p>
          复制下面的提示词交给编程 Agent，或直接把 Markdown 链接作为项目上下文。
        </p>
        <div class="resources">
          <a href="/agents.md">agents.md ↗</a><a href="/llms.txt">llms.txt ↗</a
          ><a href="/docs">调用文档 ↗</a>
        </div>
        <AgentPrompt preview />
      </section>
      <section id="example">
        <h2>调用示例</h2>
        <p>
          在客户端安装 <code>ping-locate</code>。每轮测量新建一个
          AbortController，将 signal 和进度回调传给下方函数，取消或卸载时调用
          controller.abort()。
        </p>
        <CodePanel label="JavaScript" :code="sample" />
        <p>
          只需要粗略位置时可用 <code>await locate()</code>，它返回精简结果或
          null。详细接口 <code>measure()</code> 的城市名位于
          <code>position.city?.name</code>。
        </p>
      </section>
      <section id="checks">
        <h2>验收要点</h2>
        <ul>
          <li>
            页面加载时没有测速请求。用户点击后才访问公开节点，且可以随时取消。
          </li>
          <li>
            显示参考城市和范围，保留没有城市名的有效坐标。不要把空结果显示为零度经纬度。
          </li>
          <li>
            达到时限时先检查
            position。有结果就展示并标注测量未完成，没结果则给出重试入口。
          </li>
          <li>
            捕获取消异常，避免上一轮结果覆盖新测量。在测试中注入
            ping，无需访问真实节点。
          </li>
        </ul>
      </section>
    </article>
  </main>
</template>
