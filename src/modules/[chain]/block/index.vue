<script lang="ts" setup>
import { computed, ref } from 'vue';
import { useBaseStore, useFormatter } from '@/stores';
import DataState from '@/components/DataState.vue';
import Skeleton from '@/components/Skeleton.vue';
import { actionStatus, type LoadStatus } from '@/libs/load-state';
import TxsInBlocksChart from '@/components/charts/TxsInBlocksChart.vue';

const props = defineProps(['chain']);

const tab = ref('blocks');

const base = useBaseStore();

const format = useFormatter();

const list = computed(() => {
  // const recents = base.recents
  // return recents.sort((a, b) => (Number(b.block.header.height) - Number(a.block.header.height)))
  return base.recents;
});
// fetchLatest() handles its own failure: it then finishes without a block.
const status = computed<LoadStatus>(() =>
  list.value.length > 0 ? 'ready' : actionStatus('baseStore/fetchLatest') === 'ready' ? 'error' : 'loading'
);
</script>
<template>
  <div>
    <div class="tabs tabs-boxed bg-transparent mb-4">
      <button type="button" class="tab uppercase" :class="{ 'tab-active': tab === 'blocks' }" :aria-pressed="tab === 'blocks'" @click="tab = 'blocks'">{{
        $t('block.recent')
      }}</button>
      <RouterLink
        class="tab uppercase"
        :to="`/${chain}/block/${Number(base.latest?.block?.header.height || 0) + 10000}`"
        >{{ $t('block.future') }}</RouterLink
      >
    </div>

    <div v-show="tab === 'blocks'">
      <TxsInBlocksChart />

      <div class="grid xl:!grid-cols-6 md:!grid-cols-4 grid-cols-1 gap-3">
        <template v-if="status === 'loading'">
          <Skeleton v-for="i in 6" :key="i" class="h-[92px] !rounded-2xl" />
        </template>
        <DataState v-else-if="status === 'error'" class="col-span-full" :status="status" :retry="() => base.fetchLatest()" />
        <RouterLink
          v-for="item in list"
          class="panel hover:bg-hover transition-colors flex flex-col justify-between p-4"
          :to="`/${chain}/block/${item.block.header.height}`"
        >
          <div class="flex justify-between">
            <h3 class="font-mono text-md font-bold sm:!text-lg">
              {{ item.block.header.height }}
            </h3>
            <span class="rounded text-xs whitespace-nowrap font-medium text-muted">
              {{ format.toDay(item.block?.header?.time, 'from') }}
            </span>
          </div>
          <div class="flex justify-between tooltip" data-tip="Block Proposor">
            <div class="mt-2 hidden text-sm sm:!block truncate">
              <span>{{ format.validator(item.block?.header?.proposer_address) }}</span>
            </div>
            <span class="text-right mt-1 whitespace-nowrap"> {{ item.block?.data?.txs.length }} txs </span>
          </div>
        </RouterLink>
      </div>
    </div>
  </div>
</template>

<route>
    {
      meta: {
        i18n: 'blocks',
        order: 5
      }
    }
  </route>
