<!-- Skeleton of a grid of parameter tiles (see CardParameter.vue). -->
<script lang="ts" setup>
import Skeleton from './Skeleton.vue';

withDefaults(defineProps<{ tiles?: number }>(), { tiles: 5 });
</script>

<template>
  <div
    class="grid grid-cols-2 md:!grid-cols-4 lg:!grid-cols-5 2xl:!grid-cols-6 gap-4"
  >
    <Skeleton v-for="tile in tiles" :key="tile" class="h-[68px]" />
  </div>
</template>
