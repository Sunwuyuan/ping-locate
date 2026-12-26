<script setup>
import { computed, ref, onUnmounted } from "vue";
import { mdiContentCopy, mdiCheck } from "@mdi/js";
const props = defineProps({ code: String, label: String });
const copied = ref(false),
  block = ref();
const tokens = computed(() =>
  props.code
    .split(
      /(\/\/[^\n]*|"(?:\\.|[^"\\])*"|'[^'\n]*'|\b(?:await|const|import|from|if|true|false|null|async|new|return|let|\d+\.?\d*)\b|[a-zA-Z_$][\w$]*)/g,
    )
    .map((text, i, parts) => ({
      text,
      kind:
        i % 2 === 0
          ? ""
          : text.startsWith("//")
            ? "comment"
            : /^['"]/.test(text)
              ? /^\s*:/.test(parts[i + 1])
                ? "key"
                : "string"
              : /^(await|const|import|from|if|true|false|null|async|new|return|let)$|^\d/.test(
                    text,
                  )
                ? "keyword"
                : "key",
    })),
);
let timer;
async function copy() {
  try {
    await navigator.clipboard.writeText(props.code);
    copied.value = true;
    clearTimeout(timer);
    timer = setTimeout(() => (copied.value = false), 1600);
  } catch {
    window.getSelection()?.selectAllChildren(block.value);
  }
}
onUnmounted(() => clearTimeout(timer));
</script>
<template>
  <div class="terminal">
    <div class="bar">
      <slot name="label">
        <span>{{ label }}</span>
      </slot>
      <button @click="copy" :aria-label="'复制' + label">
        <v-icon :icon="copied ? mdiCheck : mdiContentCopy" size="16" />
        {{ copied ? "已复制" : "复制" }}
      </button>
    </div>
    <div class="terminal-body">
      <pre
        ref="block"
        tabindex="0"
      ><code><span v-for="({text,kind},i) of tokens" :key="i" :class="kind">{{text}}</span></code></pre>
      <slot />
    </div>
    <slot name="bottom" />
  </div>
</template>
