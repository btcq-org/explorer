<script lang="ts" setup>
import Icon from './AppIcon.vue';
</script>

<template>
  <button
    type="button"
    class="inline-flex h-6 w-6 items-center justify-center rounded text-muted hover:text-main"
    :aria-label="$t('a11y.copy')"
  >
    <Icon icon="copy" class="text-base" />
  </button>
</template>
