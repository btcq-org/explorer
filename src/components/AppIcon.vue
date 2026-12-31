<script lang="ts" setup>
import { computed } from 'vue';
import { iconBody, isIconName } from './icon-set';

// Names can come from stores and routes, so any string is accepted.
// Decorative by default: put the accessible name on the button or link.
const props = defineProps<{ icon: string }>();

const body = computed(() => {
  if (import.meta.env.DEV && !isIconName(props.icon)) {
    console.warn(
      `Unknown icon "${props.icon}", add it to src/components/icon-set.ts`
    );
  }
  return iconBody(props.icon);
});
</script>

<template>
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 256 256"
    width="1em"
    height="1em"
    fill="currentColor"
    class="shrink-0"
    aria-hidden="true"
    v-html="body"
  ></svg>
</template>
