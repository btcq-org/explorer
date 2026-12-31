<script lang="ts" setup>
import { useBlockchain, useFormatter, useStakingStore, useTxDialog } from '@/stores';
import DynamicComponent from '@/components/dynamic/DynamicComponent.vue';
import DonutChart from '@/components/charts/DonutChart.vue';
import { computed, ref } from '@vue/reactivity';
import { onMounted } from 'vue';
import Icon from '@/components/AppIcon.vue';

import type { AuthAccount, Delegation, TxResponse, DelegatorRewards, UnbondingResponses } from '@/types';
import type { Coin } from '@cosmjs/amino';
import DataState from '@/components/DataState.vue';
import Skeleton from '@/components/Skeleton.vue';
import { combineStatus, useLoadState } from '@/libs/load-state';
import Countdown from '@/components/Countdown.vue';
import { fromBase64 } from '@cosmjs/encoding';
import { parseCoins } from '@cosmjs/stargate';
import { sumBaseAmounts } from '@/libs/amount';

const props = defineProps(['address', 'chain']);

const blockchain = useBlockchain();
const stakingStore = useStakingStore();
const dialog = useTxDialog();
const format = useFormatter();
const account = ref({} as AuthAccount);
const txs = ref([] as TxResponse[]);
const delegations = ref([] as Delegation[]);
const rewards = ref({} as DelegatorRewards);
const balances = ref([] as Coin[]);
const recentReceived = ref([] as TxResponse[]);
const unbonding = ref([] as UnbondingResponses[]);
const unbondingTotal = ref('0');
const chart = {};
onMounted(() => {
  loadAccount(props.address);
});
const totalAmountByCategory = computed(() => {
  let sumDel = 0;
  delegations.value?.forEach((x) => {
    sumDel += format.tokenAmountNumber(x.balance);
  });
  let sumRew = 0;
  rewards.value?.total?.forEach((x) => {
    sumRew += format.tokenAmountNumber(x);
  });
  let sumBal = 0;
  balances.value?.forEach((x) => {
    sumBal += format.tokenAmountNumber(x);
  });
  let sumUn = 0;
  unbonding.value?.forEach((x) => {
    x.entries?.forEach((y) => {
      sumUn += format.tokenAmountNumber({ amount: y.balance, denom: stakingStore.params.bond_denom });
    });
  });
  return [sumBal, sumDel, sumRew, sumUn];
});

const labels = ['Balance', 'Delegation', 'Reward', 'Unbonding'];

const totalAmount = computed(() => {
  return totalAmountByCategory.value.reduce((p, c) => c + p, 0);
});

const totalValue = computed(() => {
  let value = 0;
  delegations.value?.forEach((x) => {
    value += format.tokenValueNumber(x.balance);
  });
  rewards.value?.total?.forEach((x) => {
    value += format.tokenValueNumber(x);
  });
  balances.value?.forEach((x) => {
    value += format.tokenValueNumber(x);
  });
  unbonding.value?.forEach((x) => {
    x.entries?.forEach((y) => {
      value += format.tokenValueNumber({ amount: y.balance, denom: stakingStore.params.bond_denom });
    });
  });
  return format.formatNumber(value, '0,0.00');
});

const accountLoad = useLoadState();
const txsLoad = useLoadState();
const delegationsLoad = useLoadState();
const balancesLoad = useLoadState();
const receivedLoad = useLoadState();
const accountStatus = accountLoad.status;
const txsStatus = txsLoad.status;
const delegationsStatus = delegationsLoad.status;
const receivedStatus = receivedLoad.status;
const assetsStatus = computed(() => combineStatus(balancesLoad.status.value, delegationsStatus.value));

function retryAssets() {
  balancesLoad.retry();
  delegationsLoad.retry();
}

function loadAccount(address: string) {
  accountLoad.track(() =>
    blockchain.rpc.getAuthAccount(address).then((x) => {
      account.value = x.account;
    })
  );
  txsLoad.track(() =>
    blockchain.rpc.getTxsBySender(address).then((x) => {
      txs.value = x.tx_responses;
    })
  );
  blockchain.rpc.getDistributionDelegatorRewards(address).then((x) => {
    rewards.value = x;
  });
  delegationsLoad.track(() =>
    blockchain.rpc.getStakingDelegations(address).then((x) => {
      delegations.value = x.delegation_responses;
    })
  );
  balancesLoad.track(() =>
    blockchain.rpc.getBankBalances(address).then((x) => {
      balances.value = x.balances;
    })
  );
  blockchain.rpc.getStakingDelegatorUnbonding(address).then((x) => {
    unbonding.value = x.unbonding_responses;
    // recomputed (not accumulated) so reloading after a tx does not double count;
    // summed as BigInt so large 18-decimal balances stay exact
    unbondingTotal.value = sumBaseAmounts(
      x.unbonding_responses?.flatMap((y) => y.entries.map((z) => z.balance)) ?? []
    );
  });

  const receivedQuery = `?&pagination.reverse=true&events=coin_received.receiver='${address}'&pagination.limit=5`;
  receivedLoad.track(() =>
    blockchain.rpc.getTxs(receivedQuery, {}).then((x) => {
      recentReceived.value = x.tx_responses;
    })
  );
}

function updateEvent() {
  loadAccount(props.address);
}

function mapAmount(events: { type: string; attributes: { key: string; value: string }[] }[]) {
  if (!events) return [];
  return events
    .find((x) => x.type === 'coin_received')
    ?.attributes.filter((x) => x.key === 'YW1vdW50' || x.key === `amount`)
    .map((x) => (x.key === 'amount' ? x.value : String.fromCharCode(...fromBase64(x.value))))
    .map(formatCoinString);
}

// event amounts are coin strings in base units, e.g. "800qbtc" or "1uatom,2ufoo"
function formatCoinString(value: string) {
  try {
    const coins = parseCoins(value);
    return coins.length > 0 ? format.formatTokensExact(coins) : value;
  } catch {
    return value;
  }
}
</script>
<template>
  <div v-if="account">
    <!-- address -->
    <div class="panel px-4 pt-3 pb-4 mb-4">
      <div class="flex items-center">
        <!-- img -->
        <div class="inline-flex relative w-11 h-11 rounded-md">
          <div class="w-11 h-11 absolute rounded-lg opacity-10 bg-primary"></div>
          <div class="w-full inline-flex items-center align-middle flex-none justify-center">
            <Icon icon="qr-code" class="text-primary" style="width: 27px; height: 27px" />
          </div>
        </div>
        <!-- content -->
        <div class="flex flex-1 flex-col truncate pl-4">
          <h2 class="text-sm card-title">{{ $t('account.address') }}:</h2>
          <span class="font-mono text-xs truncate"> {{ address }}</span>
        </div>
      </div>
    </div>

    <!-- Assets -->
    <div class="panel px-4 pt-3 pb-4 mb-4">
      <div class="flex justify-between">
        <h2 class="card-title mb-4">{{ $t('account.assets') }}</h2>
        <!-- button -->
        <div class="flex justify-end mb-4 pr-5">
          <label role="button" tabindex="0" for="send" class="btn btn-primary btn-sm mr-2" @click="dialog.open('send', {}, updateEvent)">{{
            $t('account.btn_send')
          }}</label>
          <label
            role="button"
            tabindex="0"
            for="transfer"
            class="btn btn-line btn-sm"
            @click="
              dialog.open(
                'transfer',
                {
                  chain_name: blockchain.current?.prettyName,
                },
                updateEvent
              )
            "
            >{{ $t('account.btn_transfer') }}</label
          >
        </div>
      </div>
      <DataState :status="assetsStatus" :retry="retryAssets">
        <template #loading>
          <div class="grid gap-4 md:!grid-cols-3">
            <Skeleton class="mx-auto h-56 w-56 !rounded-full" />
            <Skeleton class="h-56 md:!col-span-2" />
          </div>
        </template>
      <div class="grid md:!grid-cols-3">
        <div class="md:!col-span-1">
          <DonutChart :series="totalAmountByCategory" :labels="labels" />
        </div>
        <div class="mt-4 md:!col-span-2 md:!mt-0 md:!ml-4">
          <!-- list-->
          <div class="">
            <!--balances  -->
            <div class="flex items-center px-4 mb-2" v-for="(balanceItem, index) in balances" :key="index">
              <div class="w-9 h-9 rounded-lg bg-raised flex items-center justify-center mr-4">
                <Icon icon="wallet" class="text-lg text-[var(--color-series-1)]" />
              </div>
              <div class="flex-1">
                <div class="font-mono text-sm font-semibold">
                  {{ format.formatTokenExact(balanceItem) }}
                </div>
                <div class="font-mono text-xs text-muted">
                  {{ format.calculatePercent(format.tokenAmountNumber(balanceItem), totalAmount) }}
                </div>
              </div>
              <div class="font-mono text-xs truncate py-1 px-3 rounded-full w-fit bg-raised text-main mr-2">
                ${{ format.tokenValue(balanceItem) }}
              </div>
            </div>
            <!--delegations  -->
            <div class="flex items-center px-4 mb-2" v-for="(delegationItem, index) in delegations" :key="index">
              <div class="w-9 h-9 rounded-lg bg-raised flex items-center justify-center mr-4">
                <Icon icon="clock" class="text-lg text-[var(--color-series-2)]" />
              </div>
              <div class="flex-1">
                <div class="font-mono text-sm font-semibold">
                  {{ format.formatTokenExact(delegationItem?.balance) }}
                </div>
                <div class="font-mono text-xs text-muted">
                  {{ format.calculatePercent(format.tokenAmountNumber(delegationItem?.balance), totalAmount) }}
                </div>
              </div>
              <div class="font-mono text-xs truncate py-1 px-3 rounded-full w-fit bg-raised text-main mr-2">
                ${{ format.tokenValue(delegationItem?.balance) }}
              </div>
            </div>
            <!-- rewards.total -->
            <div class="flex items-center px-4 mb-2" v-for="(rewardItem, index) in rewards.total" :key="index">
              <div class="w-9 h-9 rounded-lg bg-raised flex items-center justify-center mr-4">
                <Icon icon="arrow-circle-up" class="text-lg text-[var(--color-series-3)]" />
              </div>
              <div class="flex-1">
                <div class="font-mono text-sm font-semibold">
                  {{ format.formatTokenExact(rewardItem) }}
                </div>
                <div class="font-mono text-xs text-muted">
                  {{ format.calculatePercent(format.tokenAmountNumber(rewardItem), totalAmount) }}
                </div>
              </div>
              <div class="font-mono text-xs truncate py-1 px-3 rounded-full w-fit bg-raised text-main mr-2">${{
                  format.tokenValue(rewardItem)
                }}
              </div>
            </div>
            <!-- unbonding -->
            <div class="flex items-center px-4">
              <div class="w-9 h-9 rounded-lg bg-raised flex items-center justify-center mr-4">
                <Icon icon="arrow-circle-right" class="text-lg text-[var(--color-series-4)]" />
              </div>
              <div class="flex-1">
                <div class="font-mono text-sm font-semibold">
                  {{
                    format.formatTokenExact({
                      amount: String(unbondingTotal),
                      denom: stakingStore.params.bond_denom,
                    })
                  }}
                </div>
                <div class="font-mono text-xs text-muted">
                  {{
                    format.calculatePercent(
                      format.tokenAmountNumber({
                        amount: String(unbondingTotal),
                        denom: stakingStore.params.bond_denom,
                      }),
                      totalAmount
                    )
                  }}
                </div>
              </div>
              <div class="font-mono text-xs truncate py-1 px-3 rounded-full w-fit bg-raised text-main mr-2">
                ${{
                  format.tokenValue({
                    amount: String(unbondingTotal),
                    denom: stakingStore.params.bond_denom,
                  })
                }}
              </div>
            </div>
          </div>
          <div
            class="mt-4 text-lg font-semibold mr-5 pl-5 border-t border-line pt-4 text-right"
          >
            {{ $t('account.total_value') }}: <span class="key-number">${{ totalValue }}</span>
          </div>
        </div>
      </div>
      </DataState>
    </div>

    <!-- Delegations -->
    <div class="panel px-4 pt-3 pb-4 mb-4">
      <div class="flex justify-between">
        <h2 class="card-title mb-4">{{ $t('account.delegations') }}</h2>
        <div class="flex justify-end mb-4">
          <label role="button" tabindex="0" for="delegate" class="btn btn-line btn-sm mr-2" @click="dialog.open('delegate', {}, updateEvent)">{{
            $t('account.btn_delegate')
          }}</label>
          <label role="button" tabindex="0" for="withdraw" class="btn btn-line btn-sm" @click="dialog.open('withdraw', {}, updateEvent)">{{
            $t('account.btn_withdraw')
          }}</label>
        </div>
      </div>
      <div class="overflow-x-auto">
        <table class="table w-full text-sm">
          <thead>
            <tr>
              <th class="py-3">{{ $t('account.validator') }}</th>
              <th class="py-3">{{ $t('account.delegation') }}</th>
              <th class="py-3">{{ $t('account.rewards') }}</th>
              <th class="py-3">{{ $t('account.action') }}</th>
            </tr>
          </thead>
          <tbody class="text-sm">
            <Skeleton v-if="delegationsStatus === 'loading'" :rows="3" :cols="4" />
            <tr v-else-if="delegationsStatus !== 'ready'">
              <td colspan="10"><DataState :status="delegationsStatus" :retry="delegationsLoad.retry" /></td>
            </tr>
            <tr v-else-if="delegations.length === 0">
              <td colspan="10">
                <div class="text-center">{{ $t('account.no_delegations') }}</div>
              </td>
            </tr>
            <tr v-for="(v, index) in delegations" :key="index">
              <td class="text-caption value-link py-3">
                <RouterLink :to="`/${chain}/staking/${v.delegation.validator_address}`">{{
                  format.validatorFromBech32(v.delegation.validator_address) || v.delegation.validator_address
                }}</RouterLink>
              </td>
              <td class="font-mono py-3">
                {{ format.formatTokenExact(v.balance) }}
              </td>
              <td class="font-mono py-3">
                {{
                  format.formatTokensExact(
                    rewards?.rewards?.find((x) => x.validator_address === v.delegation.validator_address)?.reward
                  )
                }}
              </td>
              <td class="py-3">
                <div v-if="v.balance" class="flex justify-end">
                  <label
                    role="button"
                    tabindex="0"
                    for="delegate"
                    class="btn btn-line btn-xs mr-2"
                    @click="
                      dialog.open(
                        'delegate',
                        {
                          validator_address: v.delegation.validator_address,
                        },
                        updateEvent
                      )
                    "
                    >{{ $t('account.btn_delegate') }}</label
                  >
                  <label
                    role="button"
                    tabindex="0"
                    for="redelegate"
                    class="btn btn-line btn-xs mr-2"
                    @click="
                      dialog.open(
                        'redelegate',
                        {
                          validator_address: v.delegation.validator_address,
                        },
                        updateEvent
                      )
                    "
                    >{{ $t('account.btn_redelegate') }}</label
                  >
                  <label
                    role="button"
                    tabindex="0"
                    for="unbond"
                    class="btn btn-line btn-xs"
                    @click="
                      dialog.open(
                        'unbond',
                        {
                          validator_address: v.delegation.validator_address,
                        },
                        updateEvent
                      )
                    "
                    >{{ $t('account.btn_unbond') }}</label
                  >
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- Unbonding Delegations -->
    <div class="panel px-4 pt-3 pb-4 mb-4" v-if="unbonding && unbonding.length > 0">
      <h2 class="card-title mb-4">{{ $t('account.unbonding_delegations') }}</h2>
      <div class="overflow-x-auto">
        <table class="table text-sm w-full">
          <thead>
            <tr>
              <th class="py-3">{{ $t('account.creation_height') }}</th>
              <th class="py-3">{{ $t('account.initial_balance') }}</th>
              <th class="py-3">{{ $t('account.balance') }}</th>
              <th class="py-3">{{ $t('account.completion_time') }}</th>
            </tr>
          </thead>
          <tbody class="text-sm" v-for="(v, index) in unbonding" :key="index">
            <tr>
              <td class="text-caption value-link py-3 bg-raised" colspan="10">
                <RouterLink :to="`/${chain}/staking/${v.validator_address}`">{{ v.validator_address }}</RouterLink>
              </td>
            </tr>
            <tr v-for="entry in v.entries">
              <td class="font-mono py-3">{{ entry.creation_height }}</td>
              <td class="font-mono py-3">
                {{
                  format.formatTokenExact({
                    amount: entry.initial_balance,
                    denom: stakingStore.params.bond_denom,
                  })
                }}
              </td>
              <td class="font-mono py-3">
                {{
                  format.formatTokenExact({
                    amount: entry.balance,
                    denom: stakingStore.params.bond_denom,
                  })
                }}
              </td>
              <td class="py-3">
                <Countdown :time="new Date(entry.completion_time).getTime() - new Date().getTime()" />
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- Transactions -->
    <div class="panel px-4 pt-3 pb-4 mb-4">
      <h2 class="card-title mb-4">{{ $t('account.transactions') }}</h2>
      <div class="overflow-x-auto">
        <table class="table w-full text-sm">
          <thead>
            <tr>
              <th class="py-3">{{ $t('account.height') }}</th>
              <th class="py-3">{{ $t('account.hash') }}</th>
              <th class="py-3">{{ $t('account.messages') }}</th>
              <th class="py-3">{{ $t('account.time') }}</th>
            </tr>
          </thead>
          <tbody class="text-sm">
            <Skeleton v-if="txsStatus === 'loading'" :rows="5" :cols="4" />
            <tr v-else-if="txsStatus !== 'ready'">
              <td colspan="10"><DataState :status="txsStatus" :retry="txsLoad.retry" /></td>
            </tr>
            <tr v-else-if="txs.length === 0">
              <td colspan="10">
                <div class="text-center">{{ $t('account.no_transactions') }}</div>
              </td>
            </tr>
            <tr v-for="(v, index) in txs" :key="index">
              <td class="font-mono text-sm py-3">
                <RouterLink
                  :to="`/${chain}/block/${v.height}`"
                  class="value-link"
                  >{{ v.height }}</RouterLink
                >
              </td>
              <td class="font-mono truncate py-3" style="max-width: 200px">
                <RouterLink
                  :to="`/${chain}/tx/${v.txhash}`"
                  class="value-link"
                >
                  {{ v.txhash }}
                </RouterLink>
              </td>
              <td class="flex items-center py-3">
                <div class="mr-2">
                  {{ format.messages(v.tx.body.messages) }}
                </div>
                <Icon v-if="v.code === 0" icon="check" class="text-success text-lg" />
                <Icon v-else icon="x" class="text-error text-lg" />
              </td>
              <td class="py-3">
                {{ format.toLocaleDate(v.timestamp) }}
                <span class="text-xs">({{ format.toDay(v.timestamp, 'from') }})</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- Received -->
    <div class="panel px-4 pt-3 pb-4 mb-4">
      <h2 class="card-title mb-4">{{ $t('account.received') }}</h2>
      <div class="overflow-x-auto">
        <table class="table w-full text-sm">
          <thead>
            <tr>
              <th class="py-3">{{ $t('account.height') }}</th>
              <th class="py-3">{{ $t('account.hash') }}</th>
              <th class="py-3">{{ $t('account.amount') }}</th>
              <th class="py-3">{{ $t('account.time') }}</th>
            </tr>
          </thead>
          <tbody class="text-sm">
            <Skeleton v-if="receivedStatus === 'loading'" :rows="5" :cols="4" />
            <tr v-else-if="receivedStatus !== 'ready'">
              <td colspan="10"><DataState :status="receivedStatus" :retry="receivedLoad.retry" /></td>
            </tr>
            <tr v-else-if="recentReceived.length === 0">
              <td colspan="10">
                <div class="text-center">{{ $t('account.no_transactions') }}</div>
              </td>
            </tr>
            <tr v-for="(v, index) in recentReceived" :key="index">
              <td class="font-mono text-sm py-3">
                <RouterLink
                  :to="`/${chain}/block/${v.height}`"
                  class="value-link"
                  >{{ v.height }}</RouterLink
                >
              </td>
              <td class="font-mono truncate py-3" style="max-width: 200px">
                <RouterLink
                  :to="`/${chain}/tx/${v.txhash}`"
                  class="value-link"
                >
                  {{ v.txhash }}
                </RouterLink>
              </td>
              <td class="flex items-center py-3">
                <div class="mr-2">
                  {{ mapAmount(v.events)?.join(', ') }}
                </div>
                <Icon v-if="v.code === 0" icon="check" class="text-success text-lg" />
                <Icon v-else icon="x" class="text-error text-lg" />
              </td>
              <td class="py-3">
                {{ format.toLocaleDate(v.timestamp) }}
                <span class="text-xs">({{ format.toDay(v.timestamp, 'from') }})</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- Account -->
    <div class="panel px-4 pt-3 pb-4 mb-4">
      <h2 class="card-title mb-4">{{ $t('account.acc') }}</h2>
      <DataState :status="accountStatus" :retry="accountLoad.retry">
        <template #loading><Skeleton class="h-[210px] w-full" /></template>
        <DynamicComponent :value="account" />
      </DataState>
    </div>
  </div>
  <div v-else class="text-no text-sm">{{ $t('account.error') }}</div>
</template>
