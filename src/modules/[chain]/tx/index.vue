<script lang="ts" setup>
import Icon from '@/components/AppIcon.vue';
import { computed, ref } from '@vue/reactivity';
import { useBaseStore, useBlockchain, useFormatter } from '@/stores';
import type { PaginatedTxs } from '@/types';
import { useRouter } from 'vue-router';
import { onBeforeUnmount, onMounted } from 'vue';
import DataState from '@/components/DataState.vue';
import Skeleton from '@/components/Skeleton.vue';
import { actionStatus, type LoadStatus } from '@/libs/load-state';
import { debounce, normalizeTxHash, TX_SEARCH_DEBOUNCE_MS } from '@/libs/tx-search';
const props = defineProps(['chain']);
const vueRouters = useRouter();
const tab = ref('recent');

const base = useBaseStore();
const chainStore = useBlockchain();

const format = useFormatter();
const blocksStatus = computed<LoadStatus>(() =>
  base.recents.length > 0 ? 'ready' : actionStatus('baseStore/fetchLatest') === 'ready' ? 'error' : 'loading'
);
const hash = ref('');
const current = chainStore?.current?.chainName || '';
onMounted(() => {
  tab.value = String(vueRouters.currentRoute.value.query.tab || 'recent');
  console.log(tab.value);
});
const invalid = computed(() => hash.value.trim() !== '' && normalizeTxHash(hash.value) === null);

function search() {
  const txHash = normalizeTxHash(hash.value);
  if (txHash) {
    vueRouters.push({ path: `/${current}/tx/${txHash}` });
  }
}
// Search shortly after the user stops typing/pasting, instead of on blur;
// Enter searches immediately.
const debouncedSearch = debounce(search, TX_SEARCH_DEBOUNCE_MS);
function searchNow() {
  debouncedSearch.cancel();
  search();
}
onBeforeUnmount(() => debouncedSearch.cancel());
</script>
<template>
  <div>
    <div class="tabs tabs-boxed bg-transparent mb-4">
      <button type="button" class="tab uppercase" :class="{ 'tab-active': tab === 'recent' }" :aria-pressed="tab === 'recent'" @click="tab = 'recent'">{{
        $t('block.recent')
      }}</button>
      <button type="button" class="tab uppercase" :class="{ 'tab-active': tab === 'search' }" :aria-pressed="tab === 'search'" @click="tab = 'search'"
        >Search</button
      >
    </div>

    <div v-show="tab === 'recent'" class="panel overflow-x-auto">
      <table class="table w-full table-compact">
        <thead class="bg-base-200">
          <tr>
            <th style="position: relative; z-index: 2">{{ $t('account.height') }}</th>
            <th style="position: relative; z-index: 2">{{ $t('account.hash') }}</th>
            <th>{{ $t('account.messages') }}</th>
            <th>{{ $t('block.fees') }}</th>
          </tr>
        </thead>
        <tbody>
          <Skeleton v-if="blocksStatus === 'loading'" :rows="5" :cols="4" />
          <tr v-else-if="base.txsInRecents.length === 0">
            <td colspan="4"><DataState :status="blocksStatus" empty :retry="() => base.fetchLatest()" /></td>
          </tr>
          <tr v-for="(item, index) in base.txsInRecents" :index="index" class="hover">
            <td class="font-mono text-sm text-primary">
              <RouterLink :to="`/${props.chain}/block/${item.height}`">{{ item.height }}</RouterLink>
            </td>
            <td class="font-mono truncate text-primary" width="50%">
              <RouterLink :to="`/${props.chain}/tx/${item.hash}`">{{ item.hash }}</RouterLink>
            </td>
            <td>{{ format.messages(item.tx.body.messages) }}</td>
            <td class="font-mono">{{ format.formatTokensExact(item.tx.authInfo.fee?.amount) }}</td>
          </tr>
        </tbody>
      </table>
      <div class="p-4">
        <div class="flex items-center gap-2 rounded-lg border border-line bg-notice p-4 text-info">
            <Icon icon="info" class="text-2xl" />
            <span>{{ $t('block.only_tx') }}</span>
          </div>
      </div>
    </div>

    <div v-show="tab === 'search'" class="panel overflow-x-auto">
      <div class="p-4">
        <div class="form-control">
          <input
            v-model="hash"
            type="text"
            class="input input-bordered font-mono"
            :class="{ 'input-error': invalid }"
            placeholder="Search by Tx Hash"
            @input="debouncedSearch()"
            @keyup.enter="searchNow"
          />
          <label v-if="invalid" class="label">
            <span class="label-text-alt text-error">A tx hash is 64 hexadecimal characters</span>
          </label>
        </div>
      </div>
    </div>
  </div>
</template>

<route>
    {
      meta: {
        i18n: 'tx',
        order: 5
      }
    }
  </route>
