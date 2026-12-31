<!-- A status is always an icon and a label, never a color alone. -->
<script lang="ts" setup>
import Icon from './AppIcon.vue';

defineProps<{ kind: 'success' | 'error' | 'pending' | 'info' }>();

const styles = {
  success: { icon: 'check-circle', class: 'bg-success/10 text-success' },
  error: { icon: 'x-circle', class: 'bg-error/10 text-error' },
  pending: { icon: 'clock', class: 'bg-warning/10 text-warning' },
  info: { icon: 'info', class: 'bg-info/10 text-info' },
};
</script>

<template>
  <span
    class="inline-flex w-fit items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold"
    :class="styles[kind].class"
  >
    <Icon :icon="styles[kind].icon" class="text-sm" />
    <slot></slot>
  </span>
</template>
