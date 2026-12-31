<script setup lang="ts">
import Icon from '@/components/AppIcon.vue';
import Skeleton from '@/components/Skeleton.vue';
import type { LoadStatus } from '@/libs/load-state';
import { controlledComputed } from '@vueuse/core';

interface Props {
  title: string;
  color?: string;
  icon: string;
  stats: string;
  change?: number;
  subtitle?: string;
  status?: LoadStatus;
}

const props = withDefaults(defineProps<Props>(), {
  color: 'primary',
  status: 'ready',
});

const isPositive = controlledComputed(
  () => props.change,
  () => Math.sign(props.change || 0) === 1
);
</script>

<template>
  <div class="panel h-full px-2 py-4">
    <div class="flex items-center justify-center">
      <div v-if="props.icon" class="relative w-9 h-9 rounded-lg overflow-hidden flex items-center justify-center">
        <Icon :class="[`text-${props?.color}`]" :icon="props.icon" />
        <div class="absolute top-0 left-0 bottom-0 right-0 opacity-20" :class="[`bg-${props?.color}`]"></div>
      </div>

      <div
        v-if="props.change"
        :class="isPositive ? 'text-success' : 'text-error'"
        class="flex items-center text-sm font-semibold"
      >
        <span>{{ isPositive ? `+${props.change}` : props.change }}%</span>
        <Icon :icon="isPositive ? 'caret-up' : 'caret-down'" />
      </div>
    </div>

    <div class="">
      <h6 class="key-number text-lg tracking-tight text-center font-semibold mt-2 mb-1">
        <Skeleton v-if="props.status === 'loading'" class="mx-auto h-7 w-24" />
        <template v-else>{{ (props.status === 'ready' && props.stats) || '-' }}</template>
      </h6>
      <p class="text-sm text-center text-muted">
        {{ props.title }}
      </p>

      <div v-if="props.subtitle" size="x-small" class="font-semibold">
        <span class="truncate">{{ props.subtitle }}</span>
      </div>
    </div>
  </div>
</template>
