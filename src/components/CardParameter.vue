<script lang="ts" setup>
import type { PropType } from 'vue';
import { useFormatter } from '@/stores';
import { formatSeconds } from '@/libs/utils';
import DataState from '@/components/DataState.vue';
import ParameterSkeleton from '@/components/ParameterSkeleton.vue';
import type { LoadStatus } from '@/libs/load-state';
const props = defineProps({
  cardItem: {
    type: Object as PropType<{ title: string; items: Array<any> }>,
  },
  status: { type: String as PropType<LoadStatus>, default: 'ready' },
  retry: { type: Function as PropType<() => void> },
});

const formatter = useFormatter();
function calculateValue(value: any) {
  if (Array.isArray(value)) {
    return (value[0] && value[0].amount) || '-';
  }
  if (String(value).search(/^\d+s$/g) > -1) {
    return formatSeconds(value);
  }
  const newValue = Number(value);
  if (`${newValue}` === 'NaN' || typeof value === 'boolean') {
    return value;
  }

  if (newValue < 1 && newValue > 0) {
    return formatter.formatDecimalToPercent(value);
  }
  return newValue;
}

function formatTitle(v: string) {
  if (!v) return '';
  return v.replace(/_/g, ' ');
}
</script>
<template>
  <div
    class="panel px-4 pt-3 pb-4 mt-5"
    v-if="props.status !== 'ready' || (props.cardItem?.items && props.cardItem?.items?.length > 0)"
  >
    <div class="text-base mb-3 text-main">{{ props.cardItem?.title }}</div>
    <DataState :status="props.status" :retry="props.retry">
      <template #loading><ParameterSkeleton /></template>
    <div class="grid grid-cols-2 md:!grid-cols-4 lg:!grid-cols-5 2xl:!grid-cols-6 gap-4">
      <div v-for="(item, index) of props.cardItem?.items" :key="index" class="rounded-lg bg-raised px-4 py-2">
        <div class="text-xs mb-2 text-secondary capitalize">{{ formatTitle(item?.subtitle) }}</div>
        <div class="font-mono text-base text-main break-words">{{ calculateValue(item?.value) }}</div>
      </div>
    </div>
    </DataState>
  </div>
</template>
