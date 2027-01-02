<script lang="ts" setup>
import { defineAsyncComponent } from 'vue';
// ApexCharts (~140 KB gzipped) is only downloaded when this chart actually renders: on the
// dashboard that's only for chains listed on CoinGecko, so it stays out of the initial load.
const ApexCharts = defineAsyncComponent(() => import('vue3-apexcharts'));
import { getMarketPriceChartConfig } from './apexChartConfig';
import { useIndexModule } from '@/modules/[chain]/indexStore';
import { computed, ref } from '@vue/reactivity';

const store = useIndexModule();
const chartConfig = computed(() => {
  const labels = store.marketData.prices.map((item: any) => item[0]);
  return getMarketPriceChartConfig(labels);
});
const kind = ref('price');
const series = computed(() => {
  return [
    {
      name: kind.value === 'price' ? 'Price' : 'Volume',
      data:
        kind.value === 'price'
          ? store.marketData.prices.map((item: any) => item[1])
          : store.marketData.total_volumes.map((item: any) => item[1]),
    },
  ];
});

function changeChart(type: string) {
  kind.value = type;
}
</script>

<template>
  <div class="tabs tabs-boxed bg-transparent justify-end">
    <button
      type="button"
      class="tab text-xs mr-2 text-muted uppercase"
      :class="{ 'tab-active': kind === 'price' }"
      :aria-pressed="kind === 'price'"
      @click="changeChart('price')"
    >
      Price
    </button>
    <button
      type="button"
      class="tab text-xs text-muted uppercase"
      :class="{ 'tab-active': kind === 'volume' }"
      :aria-pressed="kind === 'volume'"
      @click="changeChart('volume')"
    >
      Volume
    </button>
  </div>
  <ApexCharts type="area" height="230" :options="chartConfig" :series="series" />
</template>
