<script lang="ts" setup>
import DataState from '@/components/DataState.vue';
import Skeleton from '@/components/Skeleton.vue';
import { useLoadState } from '@/libs/load-state';
import PaginationBar from '@/components/PaginationBar.vue';
import {
  useBlockchain,
  useFormatter,
  useTxDialog,
} from '@/stores';
import {
  PageRequest,
  type PaginatedBalances,
  type PaginatedTxs,
} from '@/types';
import Icon from '@/components/AppIcon.vue';
import { onMounted, ref } from 'vue';
import { useWasmStore } from '../WasmStore';
import DynamicComponent from '@/components/dynamic/DynamicComponent.vue';
import { useRoute } from 'vue-router';
import type { ContractInfo, PaginabledContractStates } from '../types';

import { JsonViewer } from 'vue3-json-viewer';
// if you used v1.0.5 or latster ,you should add import "vue3-json-viewer/dist/index.css"
import 'vue3-json-viewer/dist/index.css';

const chainStore = useBlockchain();
const format = useFormatter();
const wasmStore = useWasmStore();

const route = useRoute();
const page = ref(new PageRequest());
const pageRequest = ref(new PageRequest());

const txs = ref<PaginatedTxs>({ txs: [], tx_responses: [], pagination: { total: '0' } });

const dialog = useTxDialog();
const info = ref({} as ContractInfo);
const state = ref({} as PaginabledContractStates);
const selected = ref('');
const balances = ref({} as PaginatedBalances);

const contractAddress = String(route.query.contract);

const history = JSON.parse(localStorage.getItem('contract_history') || '{}');

if (history[chainStore.chainName]) {
  if (!history[chainStore.chainName].includes(contractAddress)) {
    history[chainStore.chainName].push(contractAddress);
    if (history[chainStore.chainName].length > 10) {
      history[chainStore.chainName].shift();
    }
  }
} else {
  history[chainStore.chainName] = [contractAddress];
}
localStorage.setItem('contract_history', JSON.stringify(history));

const infoLoad = useLoadState();
const txsLoad = useLoadState();
const fundsLoad = useLoadState();
const stateLoad = useLoadState();
const infoStatus = infoLoad.status;
const txsStatus = txsLoad.status;
const fundsStatus = fundsLoad.status;
const stateStatus = stateLoad.status;

onMounted(() => {
  const address = contractAddress;
  infoLoad.track(() =>
    wasmStore.wasmClient.getWasmContracts(address).then((x) => {
      info.value = x.contract_info;
    })
  );
  pageloadTxs();

  wasmStore.wasmClient.getWasmContractQueries(contractAddress).then((res) => {
    console.log('queries: ', res);
    queries.value = res;
    if (res && res.length > 0) {
      selectQuery(res[0]);
    }
  });

  showFunds();
  showState();
});

function pageload(pageNum: number) {
  page.value.setPage(pageNum);
  pageloadTxs();
}

function pageloadTxs() {
  const address = String(route.query.contract);
  txsLoad.track(() =>
    chainStore.rpc
      .getTxs("?order_by=2&events=execute._contract_address='{address}'", { address }, page.value)
      .then((res) => {
        txs.value = res;
      })
  );
}

function showFunds() {
  const address = String(route.query.contract);
  fundsLoad.track(() =>
    chainStore.rpc.getBankBalances(address).then((res) => {
      balances.value = res;
    })
  );
}
function showState() {
  const address = String(route.query.contract);
  selected.value = address;
  pageloadState(1);
}

function pageloadState(p: number) {
  pageRequest.value.setPage(p);
  stateLoad.track(() =>
    wasmStore.wasmClient.getWasmContractStates(selected.value, pageRequest.value).then((x) => {
      state.value = x;
    })
  );
}

function showQuery() {
  query.value = '';
  result.value = '';
}

function selectQuery(method: string) {
  query.value = `{"${method}":{}}`;
}

function queryContract() {
  try {
    if (selectedRadio.value === 'raw') {
      wasmStore.wasmClient
        .getWasmContractRawQuery(contractAddress, query.value)
        .then((x) => {
          result.value = x;
        })
        .catch((err) => {
          result.value = err;
        });
    } else {
      wasmStore.wasmClient
        .getWasmContractSmartQuery(contractAddress, query.value)
        .then((x) => {
          result.value = x;
        })
        .catch((err) => {
          result.value = err;
        });
    }
  } catch (err) {
    result.value = JSON.stringify(err); // not works for now
  }
  // TODO, show error in the result.
}

const selectedRadio = ref('smart');
const query = ref('');
const result = ref({});
const queries = ref<string[]>([]);
const tab = ref('detail');
</script>
<template>
  <div>
    <div class="tabs tabs-boxed bg-transparent mb-4">
      <button type="button" class="tab uppercase" :class="{ 'tab-active': tab === 'detail' }" :aria-pressed="tab === 'detail'" @click="tab = 'detail'">{{
        $t('cosmwasm.contract_detail')
      }}</button>
      <button
        type="button"
        class="tab uppercase"
        :class="{ 'tab-active': tab === 'transaction' }"
        :aria-pressed="tab === 'transaction'"
        @click="tab = 'transaction'"
        >Transactions</button
      >
      <button type="button" class="tab uppercase" :class="{ 'tab-active': tab === 'query' }" :aria-pressed="tab === 'query'" @click="tab = 'query'">Query</button>
    </div>

    <div v-show="tab === 'detail'">
      <div class="panel px-4 pt-3 pb-4 mb-4">
        <h2 class="card-title truncate w-full">
          {{ $t('cosmwasm.contract_detail') }}
        </h2>
        <DataState :status="infoStatus" :retry="infoLoad.retry">
          <template #loading><Skeleton class="h-60 w-full" /></template>
          <DynamicComponent :value="info" />
        </DataState>
      </div>

      <div class="panel px-4 pt-3 pb-4 mb-4">
        <div class="flex items-center justify-between px-3 pt-2">
          <div class="text-lg">{{ $t('cosmwasm.contract_balances') }}</div>
        </div>
        <DataState :status="fundsStatus" :retry="fundsLoad.retry">
          <template #loading><Skeleton class="mt-5 h-20 w-full" /></template>
        <ul class="menu mt-5">
          <li v-for="b in balances.balances">
            <a class="flex justify-between"
              ><span>{{ format.formatTokenExact(b) }}</span> {{ b.amount }}
            </a>
          </li>
          <li v-if="balances.pagination?.total === '0'" class="my-10 text-center">
            {{ $t('cosmwasm.no_escrowed_assets') }}
          </li>
        </ul>
        </DataState>
      </div>

      <div class="panel px-4 pt-3 pb-4 mb-4">
        <div class="flex items-center justify-between px-3 pt-2 mb-4">
          <div class="text-lg">{{ $t('cosmwasm.contract_states') }}</div>
        </div>
        <div class="overflow-auto">
          <DataState :status="stateStatus" :empty="!state.models?.length" :retry="stateLoad.retry">
            <template #loading><Skeleton class="h-40 w-full" /></template>
          <JsonViewer
            :value="
              state.models?.map((v) => ({
                key: format.hexToString(v.key),
                value: JSON.parse(format.base64ToString(v.value)),
              })) || ''
            "
            theme="dark"
            style="background: transparent"
            copyable
            boxed
            sort
            :expand-depth="5"
          />
          </DataState>
          <PaginationBar :limit="pageRequest.limit" :total="state.pagination?.total" :callback="pageloadState" />
        </div>
      </div>

      <div class="text-center mb-4">
        <RouterLink :to="`../${info.code_id}/contracts`"
          ><span class="btn btn-xs text-xs mr-2"> Back </span>
        </RouterLink>

        <label
          role="button"
          tabindex="0"
          for="wasm_migrate_contract"
          class="btn btn-primary btn-xs text-xs mr-2"
          @click="dialog.open('wasm_migrate_contract', { contract: contractAddress })"
        >
          {{ $t('cosmwasm.btn_migrate') }}
        </label>

        <label
          role="button"
          tabindex="0"
          for="wasm_update_admin"
          class="btn btn-primary btn-xs text-xs mr-2"
          @click="dialog.open('wasm_update_admin', { contract: contractAddress })"
        >
          {{ $t('cosmwasm.btn_update_admin') }}
        </label>

        <label
          role="button"
          tabindex="0"
          for="wasm_clear_admin"
          class="btn btn-primary btn-xs text-xs mr-2"
          @click="dialog.open('wasm_clear_admin', { contract: contractAddress })"
        >
          {{ $t('cosmwasm.btn_clear_admin') }}
        </label>

        <label
          role="button"
          tabindex="0"
          for="wasm_execute_contract"
          class="btn btn-primary btn-xs text-xs mr-2"
          @click="dialog.open('wasm_execute_contract', { contract: contractAddress })"
        >
          {{ $t('cosmwasm.btn_execute') }}
        </label>
      </div>
    </div>

    <div v-show="tab === 'transaction'" class="panel px-4 pt-3 pb-4 mb-4">
      <h2 class="card-title truncate w-full mt-4 mb-2">Transactions</h2>
      <table class="table">
        <thead class="bg-base-200">
          <tr>
            <td>{{ $t('ibc.height') }}</td>
            <td>{{ $t('ibc.txhash') }}</td>
            <td>{{ $t('ibc.messages') }}</td>
            <td>{{ $t('ibc.time') }}</td>
          </tr>
        </thead>
        <tbody>
          <Skeleton v-if="txsStatus === 'loading'" :rows="5" :cols="4" />
          <tr v-else-if="!txs?.tx_responses?.length">
            <td colspan="4"><DataState :status="txsStatus" empty :retry="txsLoad.retry" /></td>
          </tr>
          <tr v-for="resp in txs?.tx_responses">
            <td>{{ resp.height }}</td>
            <td>
              <div class="font-mono text-xs truncate text-primary">
                <RouterLink :to="`/${chainStore.chainName}/tx/${resp.txhash}`">{{ resp.txhash }} </RouterLink>
              </div>
            </td>
            <td>
              <div class="flex">
                {{ format.messages(resp.tx.body.messages) }}
                <Icon v-if="resp.code === 0" icon="check" class="text-success text-lg" />
                <Icon v-else icon="x" class="text-error text-lg" />
              </div>
            </td>
            <td>{{ format.toLocaleDate(resp.timestamp) }}</td>
          </tr>
        </tbody>
      </table>
      <PaginationBar :limit="page.limit" :total="txs.pagination?.total" :callback="pageload" />
    </div>

    <div v-show="tab === 'query'">
      <div class="panel px-4 pt-3 pb-4 mb-4">
        <div class="flex items-center justify-between px-3 pt-2 mb-4">
          <div class="text-lg font-semibold">{{ $t('cosmwasm.suggested_messages') }}</div>
        </div>
        <div class="px-3">
          <div>
            <div>
              <button type="button" v-for="q in queries" class="btn btn-xs btn-line mx-1" @click="selectQuery(q)">{{ q }}</button>
            </div>
            <textarea
              v-model="query"
              placeholder="Query String, {}"
              label="Query String"
              class="my-2 textarea textarea-bordered w-full"
            />

            <div class="mt-4 mb-4 text-center">
              <button class="btn btn-primary btn-sm px-4" @click="queryContract()">
                {{ $t('cosmwasm.btn_query') }}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>

    <div v-show="tab === 'execute'">
      <div class="panel px-4 pt-3 pb-4 mb-4">
        <div class="flex items-center justify-between px-3 pt-2 mb-4">
          <div class="text-lg font-semibold">{{ $t('cosmwasm.suggested_messages') }}</div>
        </div>
        <div class="px-3">
          <div>
            <div>
              <button type="button" v-for="q in queries" class="btn btn-xs btn-line mx-1" @click="selectQuery(q)">{{ q }}</button>
            </div>
            <textarea
              v-model="query"
              placeholder="Query String, {}"
              label="Query String"
              class="my-2 textarea textarea-bordered w-full"
            />

            <div class="mt-4 mb-4 text-center">
              <button class="btn btn-primary btn-sm px-4" @click="queryContract()">
                {{ $t('cosmwasm.btn_execute') }}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>

    <div v-if="tab === 'execute' || tab === 'query'" class="panel px-4 pt-3 pb-4 mb-4">
      <div class="flex items-center justify-between px-3 pt-2 mb-4">
        <div class="text-lg font-semibold">{{ $t('cosmwasm.result') }}</div>
      </div>
      <JsonViewer
        :value="result"
        theme="dark"
        style="background: transparent"
        copyable
        boxed
        sort
        :expand-depth="5"
      />
    </div>
  </div>
</template>
