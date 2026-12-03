<script lang="ts" setup>
import { useFormatter } from '@/stores';
import type { Coin } from '@/types';

const props = defineProps<{ value: Coin }>();

const format = useFormatter();
</script>
<template>
  <div class="overflow-auto">{{ format.formatTokenExact(value) }}</div>
</template>
