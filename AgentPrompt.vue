<script setup>
import { ref, onUnmounted } from "vue";
import { mdiContentCopy, mdiCheck } from "@mdi/js";
defineProps({ preview: Boolean });
const prompt = `请先阅读 https://where.wuyuan.dev/agents.md ，然后在当前项目中接入 ping-locate。根据项目现有的包管理器和界面风格，实现一个由用户点击触发的网络延迟定位功能。在浏览器端调用 measure()，显示测量进度、参考城市、经纬度和估算半径，支持取消与重试。提示用户公开节点会看到出口 IP，说明结果为粗略估算。不要自动测量、请求 GPS 或上传结果。处理超时、无有效结果和组件卸载，使用模拟数据测试成功、失败与取消路径。完成后说明改动和验证结果。`;
const state = ref("");
let timer;
async function copy() {
  clearTimeout(timer);
  try {
    await navigator.clipboard.writeText(prompt);
    state.value = "已复制";
  } catch {
    const input = document.createElement("textarea");
    input.value = prompt;
    input.style.cssText = "position:fixed;left:-9999px;top:0";
    document.body.append(input);
    input.select();
    try {
      state.value = document.execCommand("copy") ? "已复制" : "请手动复制";
    } catch {
      state.value = "请手动复制";
    } finally {
      input.remove();
    }
  }
  timer = setTimeout(() => {
    if (state.value === "已复制") state.value = "";
  }, 2200);
}
onUnmounted(() => clearTimeout(timer));
</script>
<template>
  <div class="prompt">
    <p v-if="preview || state === '请手动复制'" class="prompt-text">
      {{ prompt }}
    </p>
    <v-btn
      variant="outlined"
      :prepend-icon="state === '已复制' ? mdiCheck : mdiContentCopy"
      @click="copy"
      ><span aria-live="polite">{{ state || "复制 Agent 提示词" }}</span></v-btn
    >
  </div>
</template>
