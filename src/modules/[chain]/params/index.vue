<script lang="ts" setup>
import { useParamStore } from '@/stores';
import { computed, ref, onMounted } from 'vue';
import CardParameter from '@/components/CardParameter.vue';
import ArrayObjectElement from '@/components/dynamic/ArrayObjectElement.vue';
import DataState from '@/components/DataState.vue';
import ParameterSkeleton from '@/components/ParameterSkeleton.vue';
import Skeleton from '@/components/Skeleton.vue';
import { actionStatus } from '@/libs/load-state';
const store = useParamStore();
const chain = ref(store.chain);

const load = {
  chain: () => store.handleBaseBlockLatest(),
  staking: () => store.handleStakingParams(),
  gov: () => store.handleGovernanceParams(),
  distribution: () => store.handleDistributionParams(),
  slashing: () => store.handleSlashingParams(),
  abci: () => store.handleAbciInfo(),
};
const chainStatus = computed(() => actionStatus('paramstore/handleBaseBlockLatest'));
const stakingStatus = computed(() => actionStatus('paramstore/handleStakingParams'));
const govStatus = computed(() => actionStatus('paramstore/handleGovernanceParams'));
const distributionStatus = computed(() => actionStatus('paramstore/handleDistributionParams'));
const slashingStatus = computed(() => actionStatus('paramstore/handleSlashingParams'));
const abciStatus = computed(() => actionStatus('paramstore/handleAbciInfo'));

onMounted(() => {
  Object.values(load).forEach((run) => run());
});
</script>
<template>
  <div class="overflow-hidden">
    <!-- Chain ID -->
    <div class="panel px-4 pt-3 pb-4">
      <div class="text-base mb-3 text-main">{{ chain.title || 'Chain ID' }}</div>
      <DataState :status="chainStatus" :retry="load.chain">
        <template #loading><ParameterSkeleton :tiles="4" /></template>
        <div class="grid grid-cols-2 md:!grid-cols-4 lg:!grid-cols-5 2xl:!grid-cols-6 gap-4">
        <div v-for="(item, index) of chain.items" :key="index" class="rounded-lg bg-raised px-4 py-2">
          <div class="text-xs mb-2 text-secondary">{{ item.subtitle }}</div>
          <div class="key-number text-base">{{ item.value }}</div>
          </div>
        </div>
      </DataState>
    </div>
    <!-- minting Parameters  -->
    <CardParameter :cardItem="store.mint" />
    <!-- Staking Parameters  -->
    <CardParameter :cardItem="store.staking" :status="stakingStatus" :retry="load.staking" />
    <!-- Governance Parameters -->
    <CardParameter :cardItem="store.gov" :status="govStatus" :retry="load.gov" />
    <!-- Distribution Parameters -->
    <CardParameter :cardItem="store.distribution" :status="distributionStatus" :retry="load.distribution" />
    <!-- Slashing Parameters -->
    <CardParameter :cardItem="store.slashing" :status="slashingStatus" :retry="load.slashing" />
    <!-- Application Version -->
    <div class="panel px-4 pt-3 pb-4 mt-5">
      <div class="text-base mb-3 text-main">{{ store.appVersion?.title }}</div>
      <DataState :status="abciStatus" :retry="load.abci">
        <template #loading><Skeleton class="h-[320px] w-full" /></template>
        <ArrayObjectElement class="key-table" :value="store.appVersion?.items" :thead="false" />
      </DataState>
    </div>

    <!-- Node Information -->
    <div class="panel px-4 pt-3 pb-4 mt-5">
      <div class="text-base mb-3 text-main">{{ store.nodeVersion?.title }}</div>
      <DataState :status="abciStatus" :retry="load.abci">
        <template #loading><Skeleton class="h-[320px] w-full" /></template>
        <ArrayObjectElement class="key-table" :value="store.nodeVersion?.items" :thead="false" />
      </DataState>
    </div>
  </div>
</template>

<route>
{
  meta: {
    i18n: 'parameters',
    order: 50
  }
}
</route>
