<script setup lang="ts">
import {
  useBankStore,
  useBlockchain,
  useDistributionStore,
  useFormatter,
  useMintStore,
  useStakingStore,
  useTxDialog,
} from '@/stores';
import { onMounted, computed, ref } from 'vue';
import Icon from '@/components/AppIcon.vue';
import CommissionRate from '@/components/ValidatorCommissionRate.vue';
import { consensusPubkeyToHexAddress, operatorAddressToAccount, parseCoins, pubKeyToValcons } from '@/libs';
import {
  PageRequest,
  type Coin,
  type Delegation,
  type PaginatedDelegations,
  type PaginatedTxs,
  type Validator,
} from '@/types';
import CopyButton from '@/components/CopyButton.vue';
import DataState from '@/components/DataState.vue';
import Skeleton from '@/components/Skeleton.vue';
import StatusBadge from '@/components/StatusBadge.vue';
import { useLoadState } from '@/libs/load-state';
import PaginationBar from '@/components/PaginationBar.vue';
import { fromBase64, toBase64 } from '@cosmjs/encoding';
import { safeExternalUrl, stringToUint8Array, uint8ArrayToString } from '@/libs/utils';

const props = defineProps(['validator', 'chain']);

const staking = useStakingStore();
const blockchain = useBlockchain();
const format = useFormatter();
const dialog = useTxDialog();
const page = new PageRequest();

const validator: string = props.validator;

const v = ref({} as Validator);
const cache = JSON.parse(localStorage.getItem('avatars') || '{}');
const avatars = ref(cache || {});
const identity = ref('');
const rewards = ref([] as Coin[] | undefined);
const commission = ref([] as Coin[] | undefined);
const delegations = ref({} as PaginatedDelegations);
const addresses = ref(
  {} as {
    account: string;
    operAddress: string;
    hex: string;
    valCons: string;
  }
);
const selfBonded = ref({} as Delegation);

addresses.value.account = operatorAddressToAccount(validator);
// load self bond
staking.fetchValidatorDelegation(validator, addresses.value.account).then((x) => {
  if (x) {
    selfBonded.value = x.delegation_response;
  }
});

const txs = ref({} as PaginatedTxs);

const validatorLoad = useLoadState();
const rewardsLoad = useLoadState();
const txsLoad = useLoadState();
const eventsLoad = useLoadState();
const validatorStatus = validatorLoad.status;
const rewardsStatus = rewardsLoad.status;
const txsStatus = txsLoad.status;
const eventsStatus = eventsLoad.status;

txsLoad.track(() =>
  blockchain.rpc.getTxsBySender(addresses.value.account).then((x) => {
    txs.value = x;
  })
);

const apr = computed(() => {
  const rate = Number(v.value.commission?.commission_rates.rate || 0);
  const inflation = useMintStore().inflation;
  const communityTax = Number(useDistributionStore().params.community_tax);
  const bondedRatio =
    Number(staking.pool.bonded_tokens) / Number(useBankStore().supply.amount);

  return format.percent(((1 - communityTax) * (1 - rate) * Number(inflation)) / bondedRatio);
});

const selfRate = computed(() => {
  if (selfBonded.value.balance?.amount) {
    return format.calculatePercent(selfBonded.value.balance.amount, v.value.tokens);
  }
  return '-';
});

const logo = (identity?: string) => {
  if (!identity) return '';
  const url = avatars.value[identity] || '';
  return url.startsWith('http') ? url : `https://s3.amazonaws.com/keybase_processed_uploads/${url}`;
};

const fetchAvatar = (identity: string) => {
  // fetch avatar from keybase
  return new Promise<void>((resolve) => {
    staking
      .keybase(identity)
      .then((d) => {
        if (Array.isArray(d.them) && d.them.length > 0) {
          const uri = String(d.them[0]?.pictures?.primary?.url).replace(
            'https://s3.amazonaws.com/keybase_processed_uploads/',
            ''
          );

          avatars.value[identity] = uri;
          resolve();
        } else throw new Error(`failed to fetch avatar for ${identity}.`);
      })
      .catch((error) => {
        // console.error(error); // uncomment this if you want the user to see if the avatar failed to load.
        resolve();
      });
  });
};

const loadAvatar = (identity: string) => {
  // fetches avatar from keybase and stores it in localStorage
  fetchAvatar(identity).then(() => {
    localStorage.setItem('avatars', JSON.stringify(avatars.value));
  });
};

onMounted(() => {
  if (validator) {
    validatorLoad.track(() =>
      staking.fetchValidator(validator).then((res) => {
        v.value = res.validator;
        identity.value = res.validator?.description?.identity || '';
        if (identity.value && !avatars.value[identity.value])
          loadAvatar(identity.value);

        addresses.value.hex = consensusPubkeyToHexAddress(v.value.consensus_pubkey);
        addresses.value.valCons = pubKeyToValcons(
          v.value.consensus_pubkey,
          blockchain.current?.bech32ConsensusPrefix || ''
        );
      })
    );
    rewardsLoad.track(() =>
      Promise.all([
        blockchain.rpc.getDistributionValidatorOutstandingRewards(validator).then((res) => {
          rewards.value = res.rewards?.rewards?.sort((a, b) => Number(b.amount) - Number(a.amount));
          res.rewards?.rewards?.forEach((x) => {
            if (x.denom.startsWith('ibc/')) {
              format.fetchDenomTrace(x.denom);
            }
          });
        }),
        blockchain.rpc.getDistributionValidatorCommission(validator).then((res) => {
          commission.value = res.commission?.commission?.sort((a, b) => Number(b.amount) - Number(a.amount));
          res.commission?.commission?.forEach((x) => {
            if (x.denom.startsWith('ibc/')) {
              format.fetchDenomTrace(x.denom);
            }
          });
        }),
      ])
    );

    // Disable delegations due to its bad performance
    // Comment out the following code if you want to enable it
    // pageload(1)
  }
});
let showCopyToast = ref(0);
const copyWebsite = async (url: string) => {
  if (!url) {
    return;
  }
  try {
    await navigator.clipboard.writeText(url);
    showCopyToast.value = 1;
    setTimeout(() => {
      showCopyToast.value = 0;
    }, 1000);
  } catch (err) {
    showCopyToast.value = 2;
    setTimeout(() => {
      showCopyToast.value = 0;
    }, 1000);
  }
};
const tipMsg = computed(() => {
  return showCopyToast.value === 2
    ? { class: 'error', msg: 'Copy Error!' }
    : { class: 'success', msg: 'Copy Success!' };
});

function pageload(p: number) {
  page.setPage(p);
  page.limit = 10;

  blockchain.rpc.getStakingValidatorsDelegations(validator, page).then((res) => {
    delegations.value = res;
  });
}

const events = ref({} as PaginatedTxs);

enum EventType {
  Delegate = 'delegate',
  Unbond = 'unbond',
}

const selectedEventType = ref(EventType.Delegate);

function loadPowerEvents(p: number, type: EventType) {
  selectedEventType.value = type;
  page.setPage(p);
  page.setPageSize(5);
  eventsLoad.track(() =>
    blockchain.rpc
      .getTxs("?order_by=2&events={type}.validator='{validator}'", { type: selectedEventType.value, validator }, page)
      .then((res) => {
        events.value = res;
      })
  );
}

function pagePowerEvents(page: number) {
  loadPowerEvents(page, selectedEventType.value);
}

pagePowerEvents(1);

function mapEvents(events: { type: string; attributes: { key: string; value: string }[] }[]) {
  const attributes = events
    .filter((x) => x.type === selectedEventType.value)
    .filter(
      (x) =>
        x.attributes.findIndex(
          (attr) => attr.value === validator || attr.value === toBase64(stringToUint8Array(validator))
        ) > -1
    )
    .map((x) => {
      // check if attributes need to decode
      const output = {} as { [key: string]: string };

      if (x.attributes.findIndex((a) => a.key === `amount`) > -1) {
        x.attributes.forEach((attr) => {
          output[attr.key] = attr.value;
        });
      } else {
        x.attributes.forEach((attr) => {
          output[uint8ArrayToString(fromBase64(attr.key))] = uint8ArrayToString(fromBase64(attr.value));
        });
      }

      return output;
    });

  const coinsAsString = attributes.map((x: any) => x.amount).join(',');
  const coins = parseCoins(coinsAsString);

  return coins.map((coin) => format.formatTokenExact(coin)).join(', ');
}

function mapDelegators(messages: any[]) {
  if (!messages) return [];
  return Array.from(new Set(messages.map((x) => x.delegator_address || x.grantee)));
}
</script>
<template>
  <div>
    <div v-if="validatorStatus !== 'ready'" class="panel px-4 pt-3 pb-4">
      <DataState :status="validatorStatus" :retry="validatorLoad.retry">
        <template #loading>
          <div class="flex gap-4 pt-2">
            <Skeleton class="h-24 w-24 shrink-0" />
            <div class="flex-1">
              <Skeleton class="mb-3 h-6 w-48 max-w-full" />
              <Skeleton class="h-8 w-64 max-w-full" />
            </div>
          </div>
          <Skeleton class="mt-6 h-[620px] w-full lg:!h-[300px]" />
        </template>
      </DataState>
    </div>
    <div v-else class="panel px-4 pt-3 pb-4">
      <div class="flex flex-col lg:!flex-row pt-2 pb-1">
        <div class="flex-1">
          <div class="flex">
            <div class="avatar mr-4 relative w-24 rounded-lg overflow-hidden">
              <div class="w-24 h-24 rounded-lg absolute bg-raised"></div>
              <div class="relative w-24 rounded-lg">
                <img
                  v-if="identity && avatars[identity] !== 'undefined'"
                  v-lazy="logo(identity)"
                  class="object-contain"
                  @error="
                    (e) => {
                      loadAvatar(identity);
                    }
                  "
                />
                <Icon v-else class="p-5 text-8xl text-muted" :icon="`question`" />
              </div>
            </div>
            <div class="mx-2">
              <h4 class="font-semibold">{{ v.description?.moniker }}</h4>
              <div class="font-mono text-sm text-muted mb-4">
                {{ v.description?.identity || '-' }}
              </div>
              <label
                role="button"
                tabindex="0"
                for="delegate"
                class="btn btn-primary btn-sm w-full"
                @click="
                  dialog.open('delegate', {
                    validator_address: v.operator_address,
                  })
                "
                >{{ $t('account.btn_delegate') }}</label
              >
            </div>
          </div>
          <div class="m-4 text-sm">
            <p class="text-sm mb-3 font-medium">{{ $t('staking.about_us') }}</p>
            <div class="card-list">
              <div class="flex items-center mb-2">
                <Icon icon="globe" class="text-xl mr-2 text-muted" />
                <span class="font-bold mr-2"
                  >{{ $t('staking.website') }}:
                </span>
                <a
                  v-if="safeExternalUrl(v?.description?.website)"
                  :href="safeExternalUrl(v?.description?.website)"
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  class="cursor-pointer"
                >
                  {{ v.description?.website }}
                </a>
                <span v-else class="cursor-default">
                  {{ v.description?.website || '-' }}
                </span>
              </div>
              <div class="flex items-center">
                <Icon icon="envelope-simple" class="text-xl mr-2 text-muted" />
                <span class="font-bold mr-2"
                  >{{ $t('staking.contact') }}:
                </span>
                <a
                  v-if="v.description?.security_contact"
                  :href="'mailto:' + v.description.security_contact || '#'"
                  class="cursor-pointer"
                >
                  {{ v.description?.security_contact || '-' }}
                </a>
              </div>
            </div>
            <p class="text-sm mt-4 mb-3 font-medium">
              {{ $t('staking.validator_status') }}
            </p>
            <div class="card-list">
              <div class="flex items-center mb-2">
                <Icon icon="shield-check" class="text-xl mr-2 text-muted" />
                <span class="font-bold mr-2">{{ $t('staking.status') }}: </span
                ><StatusBadge :kind="v.status === 'BOND_STATUS_BONDED' ? 'success' : 'pending'">
                  {{ String(v.status).replace('BOND_STATUS_', '') }}
                </StatusBadge>
              </div>
              <div class="flex items-center">
                <Icon icon="shield-warning" class="text-xl mr-2 text-muted" />
                <span class="font-bold mr-2">{{ $t('staking.jailed') }}: </span>
                <StatusBadge v-if="v.jailed" kind="error">{{ v.jailed }}</StatusBadge>
                <span v-else> - </span>
              </div>
            </div>
            <p class="text-sm mt-4 mb-3 font-medium">
              {{ $t('staking.liquid_staking') }}
            </p>
            <div class="card-list">
              <div class="flex items-center mb-2">
                <Icon icon="lock-simple" class="text-xl mr-2 text-muted" />
                <span class="font-bold mr-2">{{ $t('staking.validator_bond_share') }}: </span>
                <span>
                  {{ format.formatToken({ amount: v.validator_bond_shares, denom: staking.params.bond_denom }, false) }}
                </span>
              </div>
              <div class="flex items-center">
                <Icon icon="waves" class="text-xl mr-2 text-muted" />
                <span class="font-bold mr-2"
                  >{{ $t('staking.liquid_staking_shares') }}:
                </span>
                <span>
                  {{ format.formatToken({ amount: v.liquid_shares, denom: staking.params.bond_denom }, false) }}
                </span>
              </div>
            </div>
          </div>
        </div>
        <div class="flex-1">
          <div class="flex flex-col mt-10">
            <div class="flex mb-2">
              <div class="flex items-center justify-center rounded-lg border border-line w-10 h-10">
                <Icon icon="coins" class="text-xl text-primary" />
              </div>
              <div class="ml-3 flex flex-col justify-center">
                <h4 class="font-mono">
                  {{
                    format.formatToken2({
                      amount: v.tokens,
                      denom: staking.params.bond_denom,
                    })
                  }}
                </h4>
                <span class="text-sm text-muted">{{ $t('staking.total_bonded') }}</span>
              </div>
            </div>
            <div class="flex mb-2">
              <div class="flex items-center justify-center rounded-lg border border-line w-10 h-10">
                <Icon icon="percent" class="text-xl text-primary" />
              </div>
              <div class="ml-3 flex flex-col justify-center">
                <h4 class="font-mono">{{ format.formatToken(selfBonded.balance) }} ({{ selfRate }})</h4>
                <span class="text-sm text-muted">{{ $t('staking.self_bonded') }}</span>
              </div>
            </div>

            <div class="flex mb-2">
              <div class="flex items-center justify-center rounded-lg border border-line w-10 h-10">
                <Icon icon="user-circle" class="text-xl text-primary" />
              </div>

              <div class="ml-3 flex flex-col">
                <h4 class="font-mono">{{ format.formatTokenExact({ amount: v.min_self_delegation, denom: staking.params.bond_denom }) }}</h4>
                <span class="text-sm text-muted">{{ $t('staking.min_self') }}</span>
              </div>
            </div>
            <div class="flex mb-2">
              <div class="flex items-center justify-center rounded-lg border border-line w-10 h-10">
                <Icon icon="chart-line-up" class="text-xl text-primary" />
              </div>
              <div class="ml-3 flex flex-col justify-center">
                <h4 class="font-mono">{{ apr }}</h4>
                <span class="text-sm text-muted">{{ $t('staking.annual_profit') }}</span>
              </div>
            </div>

            <div class="flex mb-2">
              <div class="flex items-center justify-center rounded-lg border border-line w-10 h-10">
                <Icon icon="arrow-circle-down" class="text-xl text-primary" />
              </div>
              <div class="ml-3 flex flex-col justify-center">
                <h4 class="font-mono">{{ v.unbonding_height }}</h4>
                <span class="text-sm text-muted">{{
                  $t('staking.unbonding_height')
                }}</span>
              </div>
            </div>

            <div class="flex mb-2">
              <div class="flex items-center justify-center rounded-lg border border-line w-10 h-10">
                <Icon icon="clock" class="text-xl text-primary" />
              </div>
              <div class="ml-3 flex flex-col justify-center">
                <h4 v-if="v.unbonding_time && !v.unbonding_time.startsWith('1970')">
                  {{ format.toDay(v.unbonding_time, 'from') }}
                </h4>
                <h4 v-else>-</h4>
                <span class="text-sm text-muted">{{ $t('staking.unbonding_time') }}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
      <div class="text-sm text-muted px-4 pt-3 border-t border-line">{{ v.description?.details }}</div>
    </div>

    <div class="mt-3 grid grid-cols-1 md:!grid-cols-3 gap-4">
      <div>
        <CommissionRate :commission="v.commission"></CommissionRate>
      </div>
      <div class="panel relative overflow-auto">
        <div class="text-lg font-semibold text-main px-4 pt-4">
          {{ $t('staking.commissions_&_rewards') }}
        </div>
        <div class="px-4 mt-1 flex flex-col justify-between pb-4 max-h-72" style="height: calc(100% - 50px)">
          <div class="overflow-auto flex-1">
            <DataState v-if="rewardsStatus !== 'ready'" :status="rewardsStatus" :retry="rewardsLoad.retry">
              <template #loading><Skeleton class="h-28 w-full" /></template>
            </DataState>
            <template v-else>
            <div class="text-sm mb-2">{{ $t('staking.commissions') }}</div>
            <div
              v-for="(i, k) in commission"
              :key="`reward-${k}`"
              class="mr-1 mb-1 badge border-line bg-raised font-mono text-xs"
            >
              {{ format.formatToken2(i) }}
            </div>
            <div class="text-sm mb-2 mt-2">{{ $t('staking.outstanding') }} {{ $t('account.rewards') }}</div>
            <div v-for="(i, k) in rewards" :key="`reward-${k}`" class="mr-1 mb-1 badge border-line bg-raised font-mono text-xs">
              {{ format.formatToken2(i) }}
            </div>
            </template>
          </div>
          <div class="">
            <label
              role="button"
              tabindex="0"
              for="withdraw_commission"
              class="btn btn-line w-full"
              @click="
                dialog.open('withdraw_commission', {
                  validator_address: v.operator_address,
                })
              "
              >{{ $t('account.btn_withdraw') }}</label
            >
          </div>
        </div>
      </div>
      <div class="panel overflow-x-auto">
        <div class="px-4 pt-4 mb-2 text-main font-lg font-semibold">
          {{ $t('staking.addresses') }}
        </div>
        <div class="px-4 pb-4">
          <div class="mb-3">
            <div class="text-sm text-muted flex items-center">
              {{ $t('staking.account_addr') }}
              <CopyButton v-show="addresses.account" class="ml-1" @click="copyWebsite(addresses.account || '')" />
            </div>
            <RouterLink class="font-mono break-all text-xs text-primary" :to="`/${chain}/account/${addresses.account}`">
              {{ addresses.account }}
            </RouterLink>
          </div>
          <div class="mb-3">
            <div class="text-sm text-muted flex items-center">
              {{ $t('staking.operator_addr') }}
              <CopyButton v-show="v.operator_address" class="ml-1" @click="copyWebsite(v.operator_address || '')" />
            </div>
            <div class="font-mono break-all text-xs">
              {{ v.operator_address }}
            </div>
          </div>
          <div class="mb-3">
            <div class="text-sm text-muted flex items-center">
              {{ $t('staking.hex_addr') }}
              <CopyButton v-show="addresses.hex" class="ml-1" @click="copyWebsite(addresses.hex || '')" />
            </div>
            <div class="font-mono break-all text-xs">{{ addresses.hex }}</div>
          </div>
          <div class="mb-3">
            <div class="text-sm text-muted flex items-center">
              {{ $t('staking.signer_addr') }}
              <CopyButton v-show="addresses.valCons" class="ml-1" @click="copyWebsite(addresses.valCons || '')" />
            </div>
            <div class="font-mono break-all text-xs">{{ addresses.valCons }}</div>
          </div>
          <div>
            <div class="text-sm text-muted flex items-center">
              {{ $t('staking.consensus_pub_key') }}
              <CopyButton v-show="v.consensus_pubkey" class="ml-1" @click="copyWebsite(JSON.stringify(v.consensus_pubkey) || '')" />
            </div>
            <div class="font-mono break-all text-xs">{{ v.consensus_pubkey }}</div>
          </div>
        </div>
      </div>
    </div>

    <div v-if="delegations.delegation_responses" class="panel mt-5 p-4">
      <div class="text-lg mb-4 font-semibold">
        {{ $t('account.delegations') }}
        <span class="float-right">
          {{ delegations.delegation_responses?.length || 0 }} / {{ delegations.pagination?.total || 0 }}
        </span>
      </div>
      <div class="rounded overflow-auto">
        <table class="table validatore-table w-full">
          <thead>
            <th class="text-left pl-4" style="position: relative; z-index: 2">
              {{ $t('account.delegator') }}
            </th>
            <th class="text-left pl-4">{{ $t('account.delegation') }}</th>
          </thead>
          <tbody>
            <tr v-for="{ balance, delegation } in delegations.delegation_responses">
              <td class="font-mono text-sm text-primary">
                {{ delegation.delegator_address }}
              </td>
              <td class="font-mono truncate text-primary">
                {{ format.formatTokenExact(balance) }}
              </td>
            </tr>
          </tbody>
        </table>
        <PaginationBar :total="delegations.pagination?.total" :limit="page.limit" :callback="pageload" />
      </div>
    </div>

    <div class="panel mt-5 p-4">
      <div class="text-lg mb-4 font-semibold">
        {{ $t('account.transactions') }}
      </div>
      <div class="rounded overflow-auto">
        <table class="table validatore-table w-full">
          <thead>
            <th class="text-left pl-4" style="position: relative; z-index: 2">
              {{ $t('account.height') }}
            </th>
            <th class="text-left pl-4">{{ $t('account.hash') }}</th>
            <th class="text-left pl-4" width="40%">
              {{ $t('account.messages') }}
            </th>
            <th class="text-left pl-4">{{ $t('account.time') }}</th>
          </thead>
          <tbody>
            <Skeleton v-if="txsStatus === 'loading'" :rows="5" :cols="4" />
            <tr v-else-if="txsStatus !== 'ready' || !txs.tx_responses?.length">
              <td colspan="4"><DataState :status="txsStatus" empty :retry="txsLoad.retry" /></td>
            </tr>
            <tr v-for="(item, i) in txs.tx_responses">
              <td class="font-mono text-sm text-primary">
                <RouterLink :to="`/${props.chain}/block/${item.height}`">{{ item.height }}</RouterLink>
              </td>
              <td class="font-mono truncate text-primary" style="max-width: 200px">
                <RouterLink :to="`/${props.chain}/tx/${item.txhash}`">
                  {{ item.txhash }}
                </RouterLink>
              </td>
              <td>
                <div class="flex items-center">
                  <span class="mr-2">{{ format.messages(item.tx.body.messages) }}</span>
                  <Icon v-if="item.code === 0" icon="check" class="text-yes" />
                  <Icon v-else icon="x" class="text-no" />
                </div>
              </td>
              <td width="150">{{ format.toDay(item.timestamp, 'from') }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <div class="panel mt-5 p-4">
      <div class="text-lg mb-4 font-semibold">
        <div class="tabs tabs-boxed bg-transparent">
          <span class="mr-10">Voting Power Events: </span>
          <button
            type="button"
            class="tab"
            :class="{ 'tab-active': selectedEventType === EventType.Delegate }"
            :aria-pressed="selectedEventType === EventType.Delegate"
            @click="loadPowerEvents(1, EventType.Delegate)"
            >{{ $t('account.btn_delegate') }}</button
          >
          <button
            type="button"
            class="tab"
            :class="{ 'tab-active': selectedEventType === EventType.Unbond }"
            :aria-pressed="selectedEventType === EventType.Unbond"
            @click="loadPowerEvents(1, EventType.Unbond)"
            >{{ $t('account.btn_unbond') }}</button
          >
        </div>
      </div>
      <div class="rounded overflow-auto">
        <table class="table validatore-table w-full">
          <thead>
            <th class="text-left pl-4">{{ $t('account.delegator') }}</th>
            <th class="text-left pl-4">{{ $t('account.amount') }}</th>
            <th class="text-left pl-4">
              {{ $t('account.height') }} / {{ $t('account.time') }}
            </th>
          </thead>
          <tbody>
            <Skeleton v-if="eventsStatus === 'loading'" :rows="5" :cols="3" />
            <tr v-else-if="eventsStatus !== 'ready' || !events.tx_responses?.length">
              <td colspan="3"><DataState :status="eventsStatus" empty :retry="eventsLoad.retry" /></td>
            </tr>
            <tr v-for="(item, i) in events.tx_responses">
              <td class="font-mono pr-2 truncate text-primary" style="max-width: 250px">
                <RouterLink
                  v-for="d in mapDelegators(item.tx?.body?.messages)"
                  :to="`/${props.chain}/account/${d}`"
                >
                  {{ d }}
                </RouterLink>
              </td>
              <td>
                <div
                  class="flex items-center font-mono"
                  :class="{
                    'text-yes': selectedEventType === EventType.Delegate,
                    'text-no': selectedEventType === EventType.Unbond,
                  }"
                >
                  <RouterLink :to="`/${props.chain}/tx/${item.txhash}`">
                    <span class="mr-2">
                      {{ selectedEventType === EventType.Delegate ? '+' : '-' }} {{ mapEvents(item.events) }}</span
                    >
                  </RouterLink>
                  <Icon v-if="item.code === 0" icon="check" class="text-yes" />
                  <Icon v-else icon="x" class="text-no" />
                </div>
              </td>
              <td width="150">
                <RouterLink class="font-mono text-primary mb-0" :to="`/${props.chain}/block/${item.height}`">{{
                  item.height
                }}</RouterLink
                ><br />
                <span class="text-xs text-muted pt-0 mt-0">{{ format.toDay(item.timestamp, 'from') }}</span>
              </td>
            </tr>
          </tbody>
        </table>
        <PaginationBar :total="events.pagination?.total" :limit="page.limit" :callback="pagePowerEvents" />
      </div>
    </div>
    <!-- end -->
    <div class="toast" v-show="showCopyToast === 1">
      <div class="alert alert-success">
        <div class="text-xs md:!text-sm">
          <span>{{ tipMsg.msg }}</span>
        </div>
      </div>
    </div>
    <div class="toast" v-show="showCopyToast === 2">
      <div class="alert alert-error">
        <div class="text-xs md:!text-sm">
          <span>{{ tipMsg.msg }}</span>
        </div>
      </div>
    </div>
  </div>
</template>

<style>
.validatore-table.table :where(th, td) {
  padding: 0.6rem 1rem;
  font-size: 14px;
}
</style>
