<script lang="ts" setup>
import { CosmosRestClient } from '@/libs/client';
import { useBlockchain, useDashboard, useFormatter } from '@/stores';
import type { Coin, CoinWithPrice, Delegation } from '@/types';
import { fromBech32, toBase64, toBech32, toHex } from '@cosmjs/encoding';
import Icon from '@/components/AppIcon.vue';
import { computed } from 'vue';
import { ref } from 'vue';
import { scanLocalKeys, type AccountEntry, scanCompatibleAccounts, type LocalKey } from './utils';
import AdBanner from '@/components/ad/AdBanner.vue';

const dashboard = useDashboard();
const chainStore = useBlockchain();
const format = useFormatter();
const sourceAddress = ref(''); //
const sourceHdPath = ref("m/44/118/0'/0/0"); //
const selectedSource = ref({} as LocalKey); //
const importStep = ref('step1');

const conf = ref(JSON.parse(localStorage.getItem('imported-addresses') || '{}') as Record<string, AccountEntry[]>);
const balances = ref({} as Record<string, CoinWithPrice[]>);
const delegations = ref({} as Record<string, Delegation[]>);

// initial loading queue
// load balances
Object.values(conf.value).forEach((imported) => {
  let promise = Promise.resolve();
  for (let i = 0; i < imported.length; i++) {
    promise = promise.then(
      () =>
        new Promise((resolve) => {
          // continue only if the page is living
          if (imported[i].endpoint) {
            loadBalances(imported[i].chainName, imported[i].endpoint || '', imported[i].address).finally(() =>
              resolve()
            );
          } else {
            resolve();
          }
        })
    );
  }
});

const accounts = computed(() => {
  let a = [] as {
    key: string;
    subaccounts: {
      account: AccountEntry;
      delegation: CoinWithPrice;
      balances: CoinWithPrice[];
    }[];
  }[];
  Object.values(conf.value).forEach((x) => {
    const composition = x.map((entry) => {
      const d = delegations.value[entry.address];
      let delegation = {} as CoinWithPrice;
      if (d && d.length > 0) {
        d.forEach((b) => {
          delegation.amount = (Number(b.balance.amount) + Number(delegation.amount || 0)).toFixed();
          delegation.denom = b.balance.denom;
        });
        delegation.value = format.tokenValueNumber(delegation);
        delegation.change24h = format.priceChanges(delegation.denom);
      }
      return {
        account: entry,
        delegation,
        balances: balances.value[entry.address]
          ? balances.value[entry.address].map((x) => {
              const value = format.tokenValueNumber(x);
              return {
                amount: x.amount,
                denom: x.denom,
                value,
                change24h: format.priceChanges(x.denom),
              };
            })
          : [],
      };
    });
    if (x.at(0)) a.push({ key: x.at(0)?.address || ' ', subaccounts: composition });
  });
  return a;
});

const addresses = computed(() => {
  return accounts.value.flatMap((x) => x.subaccounts.map((a) => a.account.address));
  // const temp = [] as string[]
  // accounts.value.forEach((x) => x.accounts.forEach(a => {
  //   temp.push(a.account.address)
  // }));
  // return temp
});

const totalValue = computed(() => {
  return accounts.value
    .flatMap((x) => x.subaccounts)
    .reduce((s, e) => {
      s += e.delegation.value || 0;
      e.balances.forEach((b) => {
        s += b.value || 0;
      });
      return s;
    }, 0);
});

const totalChange = computed(() => {
  return accounts.value
    .flatMap((x) => x.subaccounts)
    .reduce((s, e) => {
      s += ((e.delegation.change24h || 0) * (e.delegation.value || 0)) / 100;
      e.balances.forEach((b) => {
        s += ((b.change24h || 0) * (b.value || 0)) / 100;
      });
      return s;
    }, 0);
});

// Adding Model Boxes
const availableAccount = computed(() => {
  if (sourceAddress.value) {
    return scanCompatibleAccounts([{ cosmosAddress: sourceAddress.value, hdPath: sourceHdPath.value }]).filter(
      (x) => !addresses.value.includes(x.address)
    );
  }
  return [];
});

// helper functions
// remove address from the list
function removeAddress(addr: string) {
  const newConf = {} as Record<string, AccountEntry[]>;
  Object.keys(conf.value).forEach((key) => {
    const acc = conf.value[key].filter((x) => x.address !== addr);
    if (acc.length > 0) newConf[key] = acc;
  });
  conf.value = newConf;
  localStorage.setItem('imported-addresses', JSON.stringify(conf.value));
}

// add address to the local list
async function addAddress(acc: AccountEntry) {
  const { data } = fromBech32(acc.address);
  const key = toBase64(data);

  if (conf.value[key]) {
    // existed
    if (conf.value[key].findIndex((x) => x.address === acc.address) > -1) {
      return;
    }
    conf.value[key].push(acc);
  } else {
    conf.value[key] = [acc];
  }

  // also add chain to favorite
  if (!dashboard?.favoriteMap?.[acc.chainName]) {
    dashboard.favoriteMap[acc.chainName] = true;
    window.localStorage.setItem('favoriteMap', JSON.stringify(dashboard.favoriteMap));
  }

  if (acc.endpoint) {
    loadBalances(acc.chainName, acc.endpoint, acc.address);
  }

  localStorage.setItem('imported-addresses', JSON.stringify(conf.value));
}

// load balances for an address
async function loadBalances(chainName: string, endpoint: string, address: string) {
  const endpointObj = chainStore.randomEndpoint(chainName);
  const client = CosmosRestClient.newDefault(endpointObj?.address || endpoint);
  await client.getBankBalances(address).then((res) => {
    balances.value[address] = res.balances.filter((x) => x.denom.length < 10);
  });
  await client.getStakingDelegations(address).then((res) => {
    delegations.value[address] = res.delegation_responses;
  });
}
</script>
<template>
  <div>
    <div class="overflow-x-auto w-full rounded-md">
      <div class="panel flex flex-wrap justify-between p-5">
        <div class="min-w-0">
          <h2 class="text-2xl font-bold leading-7 sm:!truncate sm:!text-3xl sm:!tracking-tight">Accounts</h2>
          <div class="mt-1 flex flex-col sm:!mt-0 sm:!flex-row sm:!flex-wrap sm:!space-x-6">
            <div class="mt-2 items-center text-sm text-muted hidden md:!flex">
              <Icon icon="briefcase" class="mr-1.5 h-5 w-5 flex-shrink-0 text-muted" />
              Manage all your assets in one page
            </div>
          </div>
        </div>
        <div class="flex flex-col text-right">
          <span>Total Value</span>
          <span class="text-xl key-number font-bold">${{ format.formatNumber(totalValue, '0,0.[00]') }}</span>
          <span class="text-sm" :class="format.color(totalChange)">{{
            format.formatNumber(totalChange, '+0,0.[00]')
          }}</span>
        </div>
      </div>
    </div>

    <AdBanner
      id="account-banner-ad"
      unit="banner"
      width="970px"
      height="90px"
    />

    <div class="overflow-x-auto">
      <div
        v-for="{ key, subaccounts } in accounts"
        class="panel my-5 py-5"
      >
        <div class="flex justify-self-center">
          <div class="mx-2 p-2">
            <Icon icon="wallet" class="text-[28px] text-primary" />
          </div>
          <div>
            <div class="max-w-md overflow-hidden">
              <div class="font-bold">{{ key }}</div>
            </div>
            <div class="dropdown">
              <label tabindex="0" class="cursor-pointer">{{ subaccounts.length }} addresses</label>
              <ul tabindex="0" class="-left-14 dropdown-content menu p-2 bg-raised rounded-box z-50">
                <li v-for="x in subaccounts">
                  <a>
                    <img :src="x.account.logo" class="w-8 h-8 mr-2" />
                    <span class="font-bold capitalize"
                      >{{ dashboard.displayName(x.account.chainName) }} <br />
                      <span class="text-xs font-normal sm:w-16 sm:overflow-hidden font-mono">{{ x.account.address }}</span>
                    </span>
                    <label class="btn btn-xs btn-line text-error" @click="removeAddress(x.account.address)">Remove</label>
                  </a>
                </li>
              </ul>
            </div>
          </div>
        </div>
        <div class="p-4 bg-base-200 mt-2">Delegations</div>
        <div>
          <ul class="!menu w-full">
            <div v-for="x in subaccounts">
              <li v-if="x.delegation.amount">
                <RouterLink
                  :to="`/${x.account.chainName}/account/${x.account.address}`"
                >
                  <img :src="x.account.logo" class="w-6 h-6 mr-2" />
                  <span class="font-bold value-link"
                    >{{ format.formatToken(x.delegation, true, '0,0.[00]', 'all') }} <br /><span
                      class="text-xs"
                      :class="format.color(x.delegation.change24h)"
                      >{{ format.formatNumber(x.delegation.change24h, '+0.[00]') }}%</span
                    ></span
                  >
                  <span class="float-right text-right"
                    >${{ format.formatNumber(x.delegation.value, '0,0.[00]') }}<br /><span
                      class="text-xs"
                      :class="format.color(x.delegation.change24h)"
                      >{{
                        format.formatNumber(
                          ((x.delegation.change24h || 0) * (x.delegation.value || 0)) / 100,
                          '+0,0.[00]'
                        )
                      }}</span
                    ></span
                  >
                </RouterLink>
              </li>
            </div>
          </ul>
        </div>
        <div class="p-4 bg-base-200">Balances</div>
        <div>
          <ul class="!menu w-full">
            <div v-for="s in subaccounts">
              <li v-for="x in s.balances">
                <RouterLink
                  :to="`/${s.account.chainName}/account/${s.account.address}`"
                >
                  <img :src="s.account.logo" class="w-6 h-6 mr-2" />
                  <span class="font-bold value-link"
                    >{{ format.formatToken(x, true, '0,0.[00]', 'all') }} <br /><span
                      class="text-xs"
                      :class="format.color(x.change24h)"
                      >{{ format.formatNumber(x.change24h, '+0.[00]') }}%</span
                    ></span
                  >
                  <span class="float-right text-right"
                    >${{ format.formatNumber(x.value, '0,0.[00]') }}<br /><span
                      class="text-xs"
                      :class="format.color(x.change24h)"
                      >{{ format.formatNumber(((x.change24h || 0) * (x.value || 0)) / 100, '+0,0.[00]') }}</span
                    ></span
                  >
                </RouterLink>
              </li>
            </div>
          </ul>
        </div>
      </div>

      <div class="panel text-center my-4 p-4">
        <a
          href="#address-modal"
          class="btn btn-sm btn-line ml-3"
        >
          <Icon icon="link" class="text-base" />
          Import Address
        </a>
      </div>
    </div>
    <!-- Put this part before </body> tag -->
    <div class="modal" id="address-modal">
      <div class="modal-box">
        <a
          href="#"
          class="btn btn-sm btn-circle btn-ghost absolute right-2 top-2"
          :aria-label="$t('index.close')"
          ><Icon icon="x" /></a
        >
        <h3 class="font-bold text-lg mb-2">Derive Account From Address</h3>
        <div>
          <label class="my-2">
            <input
              v-model="sourceAddress"
              class="input input-bordered w-full input-sm"
              placeholder="Input an address"
              @change="importStep = 'step2'"
            />
            <input v-model="sourceHdPath" class="input input-bordered w-full input-sm" placeholder="m/44/118/0'/0/0" />
          </label>
        </div>
        <div
          v-show="importStep === 'step2'"
          class="py-4 max-h-72 overflow-y-auto"
        >
          <table class="table table-compact">
            <tr v-for="acc in availableAccount">
              <td>
                <div class="flex items-center space-x-2">
                  <div class="avatar">
                    <div class="mask mask-squircle w-8 h-8">
                      <img :src="acc.logo" :alt="acc.address" />
                    </div>
                  </div>
                  <div>
                    <div
                      class="tooltip"
                      :class="acc.compatiable ? 'tooltip-success' : 'tooltip-error'"
                      :data-tip="`Coin Type: ${acc.coinType}`"
                    >
                      <div class="font-bold capitalize" :class="acc.compatiable ? 'text-success' : 'text-error'">
                        {{ dashboard.displayName(acc.chainName) }}
                      </div>
                    </div>
                    <div class="font-mono text-xs text-muted hidden md:!block">
                      {{ acc.address }}
                    </div>
                  </div>
                </div>
              </td>
              <td class="text-right">
                <button
                  type="button"
                  class="btn btn-primary btn-xs"
                  @click="addAddress(acc)"
                >
                  <Icon icon="plus" />
                </button>
              </td>
            </tr>
          </table>
        </div>
        <div class="modal-action mt-2 mb-0">
          <a
            href="#"
            class="btn btn-primary btn-sm"
            @click="importStep = 'step1'"
            >Close</a
          >
        </div>
      </div>
    </div>
  </div>
</template>
