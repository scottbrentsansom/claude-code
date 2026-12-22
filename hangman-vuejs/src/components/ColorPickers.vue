<script setup lang="ts">
import { computed } from 'vue'
import { DEFAULT_THEME, useTheme } from '../theme'

const { theme, reset } = useTheme()

const isDefault = computed(
  () => theme.value.bg === DEFAULT_THEME.bg && theme.value.fg === DEFAULT_THEME.fg,
)
</script>

<template>
  <div class="pickers">
    <label>
      Background
      <input v-model="theme.bg" type="color" />
    </label>
    <label>
      Text
      <input v-model="theme.fg" type="color" />
    </label>
    <button type="button" class="reset" :disabled="isDefault" @click="reset">Reset</button>
  </div>
</template>

<style scoped>
.pickers {
  display: flex; align-items: center; justify-content: center; gap: 1rem; flex-wrap: wrap;
  margin-top: 0.75rem; font-size: 0.9rem;
}
label { display: flex; align-items: center; gap: 0.4rem; cursor: pointer; }
input[type='color'] {
  width: 2.2rem; height: 1.8rem; padding: 0; cursor: pointer;
  border: 2px solid var(--fg); border-radius: 6px; background: var(--surface);
}
.reset {
  padding: 0.3rem 0.8rem; font-size: 0.9rem; cursor: pointer;
  border: 2px solid var(--fg); border-radius: 6px; background: var(--surface); color: var(--fg);
}
.reset:hover:not(:disabled) { background: var(--fg); color: var(--surface); }
.reset:disabled { opacity: 0.5; cursor: default; }
</style>
