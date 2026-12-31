<script lang="ts" setup>
import DataState from '@/components/DataState.vue';
import Skeleton from '@/components/Skeleton.vue';
import { actionStatus } from '@/libs/load-state';
import { useGovStore } from '@/stores';
import ProposalListItem from '@/components/ProposalListItem.vue';
import { computed, ref, onMounted, watchEffect } from 'vue';
import PaginationBar from '@/components/PaginationBar.vue';
import { PageRequest } from '@/types';

const tab = ref('2');
const store = useGovStore();
const pageRequest = ref(new PageRequest());

onMounted(() => {
  mounted.value = true;
  store.fetchProposals('2').then((x) => {
    if (x?.proposals?.length === 0) {
      tab.value = '3';
      store.fetchProposals('3');
    }
    store.fetchProposals('3');
    store.fetchProposals('4');
  });
});

// The store is reset when the chain finishes loading. If that wipes a list
// this page already fetched, fetch it again instead of showing it as empty.
const mounted = ref(false);
watchEffect(() => {
  if (mounted.value && store.loading[tab.value] === undefined) store.fetchProposals(tab.value);
});

const status = computed(() => (store.proposals[tab.value] ? 'ready' : actionStatus(`govStore/fetchProposals/${tab.value}`)));

const changeTab = (val: '2' | '3' | '4') => {
  tab.value = val;
};

function page(p: number) {
  pageRequest.value.setPage(p);
  store.fetchProposals(tab.value, pageRequest.value);
}
</script>
<template>
  <div>
    <div class="tabs tabs-boxed bg-transparent mb-4 text-center">
      <button type="button" class="tab uppercase" :class="{ 'tab-active': tab === '2' }" :aria-pressed="tab === '2'" @click="changeTab('2')">{{
        $t('gov.voting')
      }}</button>
      <button type="button" class="tab uppercase" :class="{ 'tab-active': tab === '3' }" :aria-pressed="tab === '3'" @click="changeTab('3')">{{
        $t('gov.passed')
      }}</button>
      <button type="button" class="tab uppercase" :class="{ 'tab-active': tab === '4' }" :aria-pressed="tab === '4'" @click="changeTab('4')">{{
        $t('gov.rejected')
      }}</button>
    </div>
    <div class="panel px-2 py-3">
      <DataState
        :status="status"
        :empty="!store.proposals[tab]?.proposals?.length"
        :retry="() => store.fetchProposals(tab)"
      >
        <template #loading>
          <Skeleton v-for="i in 4" :key="i" class="m-2 h-[124px] lg:!h-14" />
        </template>
        <ProposalListItem :proposals="store?.proposals[tab]" />
      </DataState>
    </div>
    <PaginationBar :total="store?.proposals[tab]?.pagination?.total" :limit="pageRequest.limit" :callback="page" />
  </div>
</template>
<route>
  {
    meta: {
      i18n: 'governance',
      order: 2
    }
  }
</route>
