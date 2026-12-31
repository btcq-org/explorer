<script lang="ts" setup>
import { sanitizeHtml } from '@/libs/sanitize';
// The Markdown renderer (~44 KB gzipped) is only downloaded when Markdown is actually rendered.
const MdEditor = defineAsyncComponent(() => import('md-editor-v3'));
import PriceMarketChart from '@/components/charts/PriceMarketChart.vue';

import Icon from '@/components/AppIcon.vue';
import { useBlockchain, useFormatter, useTxDialog, useWalletStore, useStakingStore, useParamStore, useGovStore } from '@/stores';
import { actionStatus } from '@/libs/load-state';
import { defineAsyncComponent, onMounted, ref } from 'vue';
import { useIndexModule, colorMap, tickerUrl } from './indexStore';
import { computed } from '@vue/reactivity';

import CardStatisticsVertical from '@/components/CardStatisticsVertical.vue';
import ProposalListItem from '@/components/ProposalListItem.vue';
import ArrayObjectElement from '@/components/dynamic/ArrayObjectElement.vue';
import DataState from '@/components/DataState.vue';
import Skeleton from '@/components/Skeleton.vue';

const props = defineProps(['chain']);

const blockchain = useBlockchain();
const store = useIndexModule();
const walletStore = useWalletStore();
const format = useFormatter();
const dialog = useTxDialog();
const stakingStore = useStakingStore();
const paramStore = useParamStore();
const govStore = useGovStore();
const coinInfo = computed(() => {
  return store.coinInfo;
});
const versionStatus = computed(() => actionStatus('paramstore/handleAbciInfo'));
const proposalsStatus = computed(() => {
  const status = actionStatus('govStore/fetchProposals/2');
  // Proposals are requested after the staking params, and not at all if those fail.
  return status === 'loading' && actionStatus('stakingStore/fetchParams') === 'error' ? 'error' : status;
});
// The SWAP widget (<ping-token-convert>) swaps through Osmosis over IBC and
// reads a Keplr-style wallet from localStorage. QBTC has no IBC path to
// Osmosis and connects through Vultisig, so the widget can't work there.
const canSwap = computed(() => blockchain.current?.bech32Prefix !== 'qbtc');

onMounted(() => {
  store.loadDashboard();
  walletStore.loadMyAsset();
  paramStore.handleAbciInfo();
  // if(!(coinInfo.value && coinInfo.value.name)) {
  // }
});
const ticker = computed(() => store.coinInfo.tickers[store.tickerIndex]);

const currName = ref('');
blockchain.$subscribe((m, s) => {
  if (s.chainName !== currName.value) {
    currName.value = s.chainName;
    store.loadDashboard();
    walletStore.loadMyAsset();
    paramStore.handleAbciInfo();
  }
});
function shortName(name: string, id: string) {
  return name.toLowerCase().startsWith('ibc/') || name.toLowerCase().startsWith('0x') ? id : name;
}

const comLinks = computed(() => {
  return [
    {
      name: 'Website',
      icon: 'globe',
      href: store.homepage,
    },
    {
      name: 'Twitter',
      icon: 'x-logo',
      href: store.twitter,
    },
    {
      name: 'Telegram',
      icon: 'telegram-logo',
      href: store.telegram,
    },
    {
      name: 'Github',
      icon: 'github-logo',
      href: store.github,
    },
  ];
});

// wallet box
const change = computed(() => {
  const token = walletStore.balanceOfStakingToken;
  return token ? format.priceChanges(token.denom) : 0;
});
const color = computed(() => {
  switch (true) {
    case change.value > 0:
      return 'text-success';
    case change.value === 0:
      return 'text-muted';
    case change.value < 0:
      return 'text-error';
  }
});

function updateState() {
  walletStore.loadMyAsset();
}

function trustColor(v: string) {
  return `text-${colorMap(v)}`;
}

const quantity = ref(100);
const qty = computed({
  get: () => {
    return parseFloat(quantity.value.toFixed(6));
  },
  set: (val) => {
    quantity.value = val;
  },
});
const amount = computed({
  get: () => {
    return quantity.value * ticker.value.converted_last.usd || 0;
  },
  set: (val) => {
    quantity.value = val / ticker.value.converted_last.usd || 0;
  },
});
</script>

<template>
  <div>
    <div v-if="coinInfo && coinInfo.name" class="panel">
      <div class="grid grid-cols-2 md:grid-cols-3 p-4">
        <div class="col-span-2 md:col-span-1">
          <div class="text-xl font-semibold text-main">
            {{ coinInfo.name }} (<span class="uppercase">{{ coinInfo.symbol }}</span
            >)
          </div>
          <div class="text-xs mt-2">
            {{ $t('index.rank') }}:
            <div
              class="badge text-xs border-line bg-raised text-main"
            >
              #{{ coinInfo.market_cap_rank }}
            </div>
          </div>

          <div class="my-4 flex flex-wrap items-center">
            <a
              v-for="(item, index) of comLinks"
              :key="index"
              :href="item.href"
              class="link link-primary px-2 py-1 rounded-sm no-underline hover:text-primary hover:bg-hover flex items-center"
            >
              <Icon :icon="item?.icon" />
              <span class="ml-1 text-sm uppercase">{{ item?.name }}</span>
            </a>
          </div>

          <div>
            <div class="dropdown dropdown-hover w-full">
              <label>
                <div
                  class="bg-raised flex items-center justify-between px-4 py-2 cursor-pointer rounded"
                >
                  <div>
                    <div
                      class="font-semibold text-xl text-main"
                    >
                      {{ ticker?.market?.name || '' }}
                    </div>
                    <div class="text-info text-sm">
                      {{ shortName(ticker?.base, ticker?.coin_id) }}/{{
                        shortName(ticker?.target, ticker?.target_coin_id)
                      }}
                    </div>
                  </div>

                  <div class="text-right">
                    <div
                      class="text-xl font-semibold text-main"
                    >
                      ${{ ticker?.converted_last?.usd }}
                    </div>
                    <div class="text-sm" :class="store.priceColor">{{ store.priceChange }}%</div>
                  </div>
                </div>
              </label>
              <div class="dropdown-content pt-1">
                <div class="h-64 overflow-auto w-full rounded">
                  <ul class="menu w-full bg-raised rounded">
                    <li
                      v-for="(item, index) in store.coinInfo.tickers"
                      :key="index"
                      @click="store.selectTicker(index)"
                    >
                      <div
                        class="flex items-center justify-between hover:bg-hover"
                      >
                        <div class="flex-1">
                          <div
                            class="text-main text-sm"
                            :class="trustColor(item.trust_score)"
                          >
                            {{ item?.market?.name }}
                          </div>
                          <div class="text-sm text-muted">
                            {{ shortName(item?.base, item?.coin_id) }}/{{
                              shortName(item?.target, item?.target_coin_id)
                            }}
                          </div>
                        </div>

                        <div class="text-base text-main">${{ item?.converted_last?.usd }}</div>
                      </div>
                    </li>
                  </ul>
                </div>
              </div>
            </div>

            <div class="flex">
              <label role="button" tabindex="0" class="btn btn-primary !px-1 my-5 mr-2" for="calculator" :aria-label="$t('index.price_calculator')">
                <Icon icon="calculator" class="text-2xl" />
              </label>
              <!-- Put this part before </body> tag -->
              <input type="checkbox" id="calculator" class="modal-toggle" />
              <div class="modal">
                <div class="modal-box">
                  <h3 class="text-lg font-bold">
                    {{ $t('index.price_calculator') }}
                  </h3>
                  <div class="flex flex-col w-full mt-5">
                    <div
                      class="grid h-20 flex-grow card rounded-box place-items-center"
                    >
                      <div class="join w-full">
                        <label class="join-item btn">
                          <span class="uppercase">{{ coinInfo.symbol }}</span>
                        </label>
                        <input
                          type="number"
                          v-model="qty"
                          min="0"
                          placeholder="Input a number"
                          class="input grow input-bordered join-item"
                        />
                      </div>
                    </div>
                    <div class="divider">=</div>
                    <div
                      class="grid h-20 flex-grow card rounded-box place-items-center"
                    >
                      <div class="join w-full">
                        <label class="join-item btn">
                          <span>USD</span>
                        </label>
                        <input
                          type="number"
                          v-model="amount"
                          min="0"
                          placeholder="Input amount"
                          class="join-item grow input input-bordered"
                        />
                      </div>
                    </div>
                  </div>
                </div>
                <label class="modal-backdrop" for="calculator" :aria-label="$t('index.price_calculator')">{{
                  $t('index.close')
                }}</label>
              </div>
              <a
                class="my-5 btn grow btn-line"
                :class="{ '!btn-success': store.trustColor === 'green', '!btn-warning': store.trustColor === 'yellow' }"
                :href="tickerUrl(ticker.trade_url)"
                target="_blank"
              >
                {{ $t('index.buy') }} {{ coinInfo.symbol || '' }}
              </a>
            </div>
          </div>
        </div>

        <div class="col-span-2">
          <PriceMarketChart />
        </div>
      </div>
      <div class="h-[1px] w-full bg-line"></div>
      <div class="max-h-[250px] overflow-auto p-4 text-sm">
        <MdEditor
          :model-value="coinInfo.description?.en"
          :sanitize="sanitizeHtml"
          previewOnly
        ></MdEditor>
      </div>
      <div class="mx-4 flex flex-wrap items-center">
        <div
          v-for="tag in coinInfo.categories"
          class="mr-2 mb-4 text-xs bg-raised px-3 rounded-full py-1"
        >
          {{ tag }}
        </div>
      </div>
    </div>

    <div class="grid grid-cols-1 gap-4 md:!grid-cols-3 lg:!grid-cols-6 mt-4">
      <div v-for="(item, key) in store.stats" :key="key">
        <CardStatisticsVertical v-bind="item" />
      </div>
    </div>

    <div
      v-if="blockchain.supportModule('governance')"
      class="panel mt-4"
    >
      <div class="px-4 pt-4 pb-2 text-lg font-semibold text-main">
        {{ $t('index.active_proposals') }}
      </div>
      <DataState :status="proposalsStatus" :retry="() => govStore.fetchProposals('2')">
        <template #loading>
          <div class="px-4 pb-8"><Skeleton class="h-6 w-full" /></div>
        </template>
        <div class="px-4 pb-4">
          <ProposalListItem :proposals="store?.proposals" />
        </div>
        <div
          class="pb-8 text-center"
          v-if="store.proposals?.proposals?.length === 0"
        >
          {{ $t('index.no_active_proposals') }}
        </div>
      </DataState>
    </div>

    <div class="panel mt-4">
      <div class="flex justify-between px-4 pt-4 pb-2 text-lg font-semibold text-main">
        <span class="truncate" :class="{ 'font-mono': walletStore.currentAddress }">{{ walletStore.currentAddress || 'Not Connected' }}</span>
        <RouterLink
          v-if="walletStore.currentAddress"
          class="float-right text-sm cursor-pointert link link-primary no-underline font-medium"
          :to="`/${chain}/account/${walletStore.currentAddress}`"
          >{{ $t('index.more') }}</RouterLink
        >
      </div>
      <div
        class="grid grid-cols-1 md:!grid-cols-4 auto-cols-auto gap-4 px-4 pb-6"
      >
        <div class="panel-inset px-4 py-3">
          <div class="text-sm mb-1 text-muted">{{ $t('account.balance') }}</div>
          <div class="font-mono text-lg font-semibold text-main">
            {{ format.formatTokenExact(walletStore.balanceOfStakingToken) }}
          </div>
          <div class="text-sm" :class="color">${{ format.tokenValue(walletStore.balanceOfStakingToken) }}</div>
        </div>
        <div class="panel-inset px-4 py-3">
          <div class="text-sm mb-1 text-muted">{{ $t('module.staking') }}</div>
          <div class="font-mono text-lg font-semibold text-main">
            {{ format.formatTokenExact(walletStore.stakingAmount) }}
          </div>
          <div class="text-sm" :class="color">${{ format.tokenValue(walletStore.stakingAmount) }}</div>
        </div>
        <div class="panel-inset px-4 py-3">
          <div class="text-sm mb-1 text-muted">{{ $t('index.reward') }}</div>
          <div class="font-mono text-lg font-semibold text-main">
            {{ format.formatTokenExact(walletStore.rewardAmount) }}
          </div>
          <div class="text-sm" :class="color">${{ format.tokenValue(walletStore.rewardAmount) }}</div>
        </div>
        <div class="panel-inset px-4 py-3">
          <div class="text-sm mb-1 text-muted">{{ $t('index.unbonding') }}</div>
          <div class="font-mono text-lg font-semibold text-main">
            {{ format.formatTokenExact(walletStore.unbondingAmount) }}
          </div>
          <div class="text-sm" :class="color">${{ format.tokenValue(walletStore.unbondingAmount) }}</div>
        </div>
      </div>

      <div
        v-if="walletStore.delegations.length > 0"
        class="px-4 pb-4 overflow-auto"
      >
        <table class="table table-compact w-full">
          <thead>
            <tr>
              <th>{{ $t('account.validator') }}</th>
              <th>{{ $t('account.delegations') }}</th>
              <th>{{ $t('account.rewards') }}</th>
              <th>{{ $t('staking.actions') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(item, index) in walletStore.delegations" :key="index">
              <td>
                <RouterLink
                  class="link link-primary no-underline"
                  :to="`/${chain}/staking/${item?.delegation?.validator_address}`"
                >
                  {{ format.validatorFromBech32(item?.delegation?.validator_address) }}
                </RouterLink>
              </td>
              <td>{{ format.formatTokenExact(item?.balance) }}</td>
              <td>
                {{
                  format.formatTokensExact(
                    walletStore?.rewards?.rewards?.find(
                      (el) => el?.validator_address === item?.delegation?.validator_address
                    )?.reward
                  )
                }}
              </td>
              <td>
                <div>
                  <label
                    role="button"
                    tabindex="0"
                    for="delegate"
                    class="btn btn-xs btn-line mr-2"
                    @click="
                      dialog.open('delegate', { validator_address: item.delegation.validator_address }, updateState)
                    "
                  >
                    {{ $t('account.btn_delegate') }}
                  </label>
                  <label
                    role="button"
                    tabindex="0"
                    for="withdraw"
                    class="btn btn-xs btn-line"
                    @click="
                      dialog.open('withdraw', { validator_address: item.delegation.validator_address }, updateState)
                    "
                  >
                    {{ $t('index.btn_withdraw_reward') }}
                  </label>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="grid gap-4 px-4 pb-6 mt-4" :class="canSwap ? 'grid-cols-3' : 'grid-cols-2'">
        <label role="button" tabindex="0" v-if="canSwap" for="PingTokenConvert" class="btn btn-primary">{{ $t('index.btn_swap') }}</label>
        <label role="button" tabindex="0" for="send" class="btn btn-primary" @click="dialog.open('send', {}, updateState)">{{
          $t('account.btn_send')
        }}</label>
        <label
          role="button"
          tabindex="0"
          for="delegate"
          class="btn btn-line"
          @click="dialog.open('delegate', {}, updateState)"
          >{{ $t('account.btn_delegate') }}</label
        >
        <RouterLink to="/wallet/receive" class="btn btn-line hidden">{{
          $t('index.receive')
        }}</RouterLink>
      </div>
      <Teleport v-if="canSwap" to="body">
        <ping-token-convert
          :chain-name="blockchain?.current?.prettyName"
          :endpoint="blockchain?.endpoint?.address"
          :hd-path="walletStore?.connectedWallet?.hdPath"
        ></ping-token-convert>
      </Teleport>
    </div>

    <div class="panel mt-4">
      <div class="px-4 pt-4 pb-2 text-lg font-semibold text-main">
        {{ $t('index.app_versions') }}
      </div>
      <!-- Application Version -->
      <DataState :status="versionStatus" :retry="() => paramStore.handleAbciInfo()">
        <template #loading>
          <div class="px-4"><Skeleton class="h-[320px] w-full" /></div>
        </template>
        <ArrayObjectElement :value="paramStore.appVersion?.items" :thead="false" />
      </DataState>
      <div class="h-4"></div>
    </div>

    <div v-if="!store.coingeckoId" class="panel mt-4">
      <div class="px-4 pt-4 pb-2 text-lg font-semibold text-main">
        {{ $t('index.node_info') }}
      </div>
      <DataState :status="versionStatus" :retry="() => paramStore.handleAbciInfo()">
        <template #loading>
          <div class="px-4"><Skeleton class="h-[320px] w-full" /></div>
        </template>
        <ArrayObjectElement :value="paramStore.nodeVersion?.items" :thead="false" />
      </DataState>
      <div class="h-4"></div>
    </div>
  </div>
</template>

<route>
  {
    meta: {
      i18n: 'dashboard',
      order: 1,
    }
  }
</route>
