<script lang="ts" setup>
import { useBlockchain, useFormatter } from '@/stores';
import DynamicComponent from '@/components/dynamic/DynamicComponent.vue';
import { computed, ref } from '@vue/reactivity';
import DataState from '@/components/DataState.vue';
import Skeleton from '@/components/Skeleton.vue';
import StatusBadge from '@/components/StatusBadge.vue';
import { useLoadState } from '@/libs/load-state';
import type { Tx, TxResponse } from '@/types';

const props = defineProps(['hash', 'chain']);

const blockchain = useBlockchain();
const format = useFormatter();
const tx = ref(
  {} as {
    tx: Tx;
    tx_response: TxResponse;
  }
);
const { status, track, retry } = useLoadState();
if (props.hash) {
  track(() => blockchain.rpc.getTx(props.hash).then((x) => (tx.value = x)));
}
const messages = computed(() => {
  return (
    tx.value.tx?.body?.messages.map((x) => {
      if (x.packet?.data) {
        // @ts-ignore
        x.message = format.base64ToString(x.packet.data);
      }
      return x;
    }) || []
  );
});
</script>
<template>
  <div>
    <div class="tabs tabs-boxed bg-transparent mb-4">
      <RouterLink class="tab uppercase" :to="`/${chain}/tx/?tab=recent`">{{
        $t('block.recent')
      }}</RouterLink>
      <RouterLink class="tab uppercase" :to="`/${chain}/tx/?tab=search`">Search</RouterLink>
      <span class="tab uppercase tab-active" aria-current="page">Transaction</span>
    </div>

    <div v-if="!tx.tx_response" class="panel px-4 pt-3 pb-4 mb-4">
      <h2 class="card-title truncate mb-2">{{ $t('tx.title') }}</h2>
      <DataState :status="status" :retry="retry">
        <template #loading><Skeleton class="h-[316px] w-full" /></template>
      </DataState>
    </div>

    <div v-if="tx.tx_response" class="panel px-4 pt-3 pb-4 mb-4">
      <h2 class="card-title truncate mb-2">{{ $t('tx.title') }}</h2>
      <div class="overflow-hidden">
        <table class="table text-sm">
          <tbody>
            <tr>
              <td class="text-muted">{{ $t('tx.tx_hash') }}</td>
              <td class="overflow-hidden font-mono break-all">{{ tx.tx_response.txhash }}</td>
            </tr>
            <tr>
              <td class="text-muted">{{ $t('account.height') }}</td>
              <td>
                <RouterLink :to="`/${props.chain}/block/${tx.tx_response.height}`" class="font-mono text-primary"
                  >{{ tx.tx_response.height }}
                </RouterLink>
              </td>
            </tr>
            <tr>
              <td class="text-muted">{{ $t('staking.status') }}</td>
              <td>
                <StatusBadge :kind="tx.tx_response.code === 0 ? 'success' : 'error'" class="mr-2">
                  {{ tx.tx_response.code === 0 ? 'Success' : 'Failed' }}
                </StatusBadge>
                <span>
                  {{ tx.tx_response.code === 0 ? '' : tx?.tx_response?.raw_log }}
                </span>
              </td>
            </tr>
            <tr>
              <td class="text-muted">{{ $t('account.time') }}</td>
              <td>
                {{ format.toLocaleDate(tx.tx_response.timestamp) }} ({{
                  format.toDay(tx.tx_response.timestamp, 'from')
                }})
              </td>
            </tr>
            <tr>
              <td class="text-muted">{{ $t('tx.gas') }}</td>
              <td class="font-mono">{{ tx.tx_response.gas_used }} / {{ tx.tx_response.gas_wanted }}</td>
            </tr>
            <tr>
              <td class="text-muted">{{ $t('tx.fee') }}</td>
              <td class="font-mono">
                {{ format.formatTokensExact(tx.tx?.auth_info?.fee?.amount) }}
              </td>
            </tr>
            <tr>
              <td class="text-muted">{{ $t('tx.memo') }}</td>
              <td>{{ tx.tx.body.memo }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <div v-if="tx.tx_response" class="panel px-4 pt-3 pb-4 mb-4">
      <h2 class="card-title truncate mb-2">{{ $t('account.messages') }}: ({{ messages.length }})</h2>
      <div v-for="(msg, i) in messages">
        <div class="border border-line rounded-lg mt-4">
          <DynamicComponent :value="msg" />
        </div>
      </div>
      <div v-if="messages.length === 0">{{ $t('tx.no_messages') }}</div>
    </div>

    <div v-if="tx.tx_response" class="panel px-4 pt-3 pb-4">
      <h2 class="card-title truncate mb-2">JSON</h2>
      <pre
        class="max-h-[600px] overflow-auto rounded-lg border border-line font-mono bg-raised p-4 text-xs leading-relaxed text-main"
        >{{ JSON.stringify(tx, null, 2) }}</pre
      >
    </div>
  </div>
</template>
