<script setup>
import { ref, onUnmounted } from "vue";
import { mdiContentCopy, mdiCheck } from "@mdi/js";
defineProps({ preview: Boolean });
const prompt = "Please read https://where.wuyuan.dev/agents.md first, then integrate ping-locate into the current project.";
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
    <p v-if="preview || state === '请手动复制'" class="prompt-text" lang="en" translate="no">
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
