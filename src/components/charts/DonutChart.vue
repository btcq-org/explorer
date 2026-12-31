<script lang="ts" setup>
import ApexCharts from 'vue3-apexcharts';
import { computed } from 'vue';
import { getDonutChartConfig } from './apexChartConfig';

const props = defineProps(['series', 'labels']);

const expenseRationChartConfig = computed(() => {
  return getDonutChartConfig(props?.labels);
});
</script>

<template>
  <ApexCharts type="donut" height="410" :options="expenseRationChartConfig" :series="series" />
</template>
