<script setup lang="ts">
defineProps<{
  /** Number of wrong guesses so far; one body part is drawn per wrong guess. */
  wrong: number
}>()
</script>

<template>
  <svg viewBox="0 0 200 240" class="figure" aria-label="Hangman drawing">
    <!-- gallows -->
    <g class="gallows">
      <line x1="20" y1="230" x2="140" y2="230" />
      <line x1="60" y1="230" x2="60" y2="20" />
      <line x1="60" y1="20" x2="140" y2="20" />
      <line x1="140" y1="20" x2="140" y2="50" />
    </g>
    <!-- body parts, revealed one per wrong guess -->
    <g class="body">
      <circle v-if="wrong > 0" cx="140" cy="70" r="20" />
      <line v-if="wrong > 1" x1="140" y1="90" x2="140" y2="150" />
      <line v-if="wrong > 2" x1="140" y1="105" x2="115" y2="130" />
      <line v-if="wrong > 3" x1="140" y1="105" x2="165" y2="130" />
      <line v-if="wrong > 4" x1="140" y1="150" x2="118" y2="190" />
      <line v-if="wrong > 5" x1="140" y1="150" x2="162" y2="190" />
    </g>
  </svg>
</template>

<style scoped>
.figure { width: 200px; height: 240px; }
.gallows line { stroke: var(--gallows); stroke-width: 5; stroke-linecap: round; }
.body circle, .body line {
  stroke: var(--fg); stroke-width: 4; stroke-linecap: round; fill: none;
  animation: draw 0.3s ease-out;
}
@keyframes draw { from { opacity: 0; } to { opacity: 1; } }
</style>
