<script lang="ts" setup>
import ApexCharts from 'vue3-apexcharts';
import { computed, ref } from '@vue/reactivity';
import { useBaseStore } from '@/stores';
import tokens from '@/theme/tokens.json';

const baseStore = useBaseStore();

const options = computed(() => {
  return {
    chart: {
      type: 'bar',
      height: 150,
      fontFamily: 'inherit',
    },
    plotOptions: {
      bar: {
        // borderRadius: 4,
        horizontal: false,
      },
    },
    dataLabels: {
      enabled: false,
    },
    colors: [tokens['series-1']],
    grid: { borderColor: tokens.line },
    tooltip: { theme: 'dark' },
    yaxis: { labels: { style: { colors: tokens.muted } } },
    xaxis: {
      axisBorder: { color: tokens.line },
      axisTicks: { color: tokens.line },
      labels: {
        show: false,
        rotate: -45,
      },
      show: false,
      categories: baseStore.recents
        .slice(0, 50)
        .map((x) => x.block.header.height)
        .concat(Array(Math.max(0, 50)).fill('')),
    },
  };
});
const series = computed(() => {
  return [
    {
      name: 'Txs',
      data: baseStore.recents?.map((x) => x.block.data.txs.length) || [],
    },
  ];
});
</script>

<template>
  <ApexCharts type="bar" height="150" :options="options" :series="series" />
</template>
