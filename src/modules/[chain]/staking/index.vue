<script lang="ts" setup>
import { useBaseStore, useBlockchain, useFormatter, useMintStore, useStakingStore, useTxDialog } from '@/stores';
import { computed } from '@vue/reactivity';
import { onMounted, ref } from 'vue';
import Icon from '@/components/AppIcon.vue';
import DataState from '@/components/DataState.vue';
import Skeleton from '@/components/Skeleton.vue';
import StatusBadge from '@/components/StatusBadge.vue';
import { actionStatus, useLoadState, type LoadStatus } from '@/libs/load-state';
import type { Key, SlashingParam, Validator } from '@/types';
import { formatSeconds } from '@/libs/utils';
import { diff } from 'semver';

const staking = useStakingStore();
const base = useBaseStore();
const format = useFormatter();
const dialog = useTxDialog();
const chainStore = useBlockchain();
const mintStore = useMintStore();

const cache = JSON.parse(localStorage.getItem('avatars') || '{}');
const avatars = ref(cache || {});
const latest = ref({} as Record<string, number>);
const yesterday = ref({} as Record<string, number>);
const tab = ref('active');
const unbondList = ref([] as Validator[]);
const slashing = ref({} as SlashingParam);

const slashingLoad = useLoadState();
const slashingStatus = slashingLoad.status;
const paramsStatus = computed(() => actionStatus('stakingStore/fetchParams'));
const inflationStatus = computed(() => actionStatus('mintStore/fetchInflation'));
const inactive = useLoadState();
function loadInactive() {
  const lists = [
    staking.fetchUnbondingValdiators().then((res) => {
      unbondList.value = res.concat(unbondList.value);
    }),
    staking.fetchInacitveValdiators().then((res) => {
      unbondList.value = unbondList.value.concat(res);
    }),
  ];
  inactive.track(() => Promise.all(lists));
}
const listStatus = computed<LoadStatus>(() => {
  if (tab.value === 'inactive') return unbondList.value.length > 0 ? 'ready' : inactive.status.value;
  return staking.validators.length > 0 ? 'ready' : actionStatus('stakingStore/fetchAcitveValdiators');
});
function retryList() {
  if (tab.value === 'inactive') {
    unbondList.value = [];
    loadInactive();
  } else staking.fetchAcitveValdiators();
}

onMounted(() => {
  loadInactive();
  slashingLoad.track(() =>
    chainStore.rpc.getSlashingParams().then((res) => {
      slashing.value = res.params;
    })
  );
});

async function fetchChange(blockWindow: number = 14400) {
  let page = 0;

  let height = Number(base.latest?.block?.header?.height || 0);
  if (height > blockWindow) {
    height -= blockWindow;
  } else {
    height = 1;
  }
  // voting power in 24h ago
  while (page < staking.validators.length && height > 0) {
    await base.fetchValidatorByHeight(height, page).then((x) => {
      x.validators.forEach((v) => {
        yesterday.value[v.pub_key.key] = Number(v.voting_power);
      });
    });
    page += 100;
  }

  page = 0;
  // voting power for now
  while (page < staking.validators.length) {
    await base.fetchLatestValidators(page).then((x) => {
      x.validators.forEach((v) => {
        latest.value[v.pub_key.key] = Number(v.voting_power);
      });
    });
    page += 100;
  }
}

const changes = computed(() => {
  const changes = {} as Record<string, number>;
  Object.keys(latest.value).forEach((k) => {
    const l = latest.value[k] || 0;
    const y = yesterday.value[k] || 0;
    changes[k] = l - y;
  });
  return changes;
});

const change24 = (entry: { consensus_pubkey: Key; tokens: string }) => {
  const txt = entry.consensus_pubkey.key;
  // const n: number = latest.value[txt];
  // const o: number = yesterday.value[txt];
  // // console.log( txt, n, o)
  // return n > 0 && o > 0 ? n - o : 0;

  const latestValue = latest.value[txt];
  if (!latestValue) {
    return 0;
  }

  const displayTokens = format.tokenAmountNumber({
    amount: parseInt(entry.tokens, 10).toString(),
    denom: staking.params.bond_denom,
  });
  const coefficient = displayTokens / latestValue;
  return changes.value[txt] * coefficient;
};

const change24Text = (entry: { consensus_pubkey: Key; tokens: string }) => {
  if (!entry) return '';
  const v = change24(entry);
  return v && v !== 0 ? format.showChanges(v) : '';
};

const change24Color = (entry: { consensus_pubkey: Key; tokens: string }) => {
  if (!entry) return '';
  const v = change24(entry);
  if (v > 0) return 'text-success';
  if (v < 0) return 'text-error';
};

const calculateRank = function (position: number) {
  let sum = 0;
  for (let i = 0; i < position; i++) {
    sum += Number(staking.validators[i]?.delegator_shares);
  }
  const percent = sum / staking.totalPower;

  switch (true) {
    case tab.value === 'active' && percent < 0.33:
      return 'error';
    case tab.value === 'active' && percent < 0.67:
      return 'warning';
    default:
      return 'primary';
  }
};

function isFeatured(endpoints: string[], who?: { website?: string; moniker: string }) {
  if (!endpoints || !who) return false;
  return (
    endpoints.findIndex(
      (x) =>
        (who.website && who.website?.substring(0, who.website?.lastIndexOf('.')).endsWith(x)) ||
        who?.moniker?.toLowerCase().search(x.toLowerCase()) > -1
    ) > -1
  );
}

const list = computed(() => {
  if (tab.value === 'active') {
    return staking.validators.map((x, i) => ({ v: x, rank: calculateRank(i), logo: logo(x.description.identity) }));
  } else if (tab.value === 'featured') {
    const endpoint = chainStore.current?.endpoints?.rest?.map((x) => x.provider);
    if (endpoint) {
      endpoint.push('ping');
      return staking.validators
        .filter((x) => isFeatured(endpoint.filter(Boolean) as string[], x.description))
        .map((x, i) => ({ v: x, rank: 'primary', logo: logo(x.description.identity) }));
    }
    return [];
  }
  return unbondList.value.map((x, i) => ({ v: x, rank: 'primary', logo: logo(x.description.identity) }));
});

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
        } else throw new Error(`failed to fetch avatar for ${identity}`);
      })
      .catch((error) => {
        // console.error(error); // uncomment this if you want the user to see which avatars failed to load.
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

const loadAvatars = () => {
  // fetches all avatars from keybase and stores it in localStorage
  const promises = staking.validators.map((validator) => {
    const identity = validator.description?.identity;

    // Here we also check whether we haven't already fetched the avatar
    if (identity && !avatars.value[identity]) {
      return fetchAvatar(identity);
    } else {
      return Promise.resolve();
    }
  });

  Promise.all(promises).then(() => localStorage.setItem('avatars', JSON.stringify(avatars.value)));
};

const logo = (identity?: string) => {
  if (!identity || !avatars.value[identity]) return '';
  const url = avatars.value[identity] || '';
  return url.startsWith('http') ? url : `https://s3.amazonaws.com/keybase_processed_uploads/${url}`;
};

const loaded = ref(false);
base.$subscribe((_, s) => {
  if (s.recents.length >= 2 && loaded.value === false) {
    loaded.value = true;
    const diff_time = Date.parse(s.recents[1].block.header.time) - Date.parse(s.recents[0].block.header.time);
    const diff_height = Number(s.recents[1].block.header.height) - Number(s.recents[0].block.header.height);
    const block_window = Number(Number((86400 * 1000 * diff_height) / diff_time).toFixed(0));
    fetchChange(block_window);
  }
});

loadAvatars();
</script>
<template>
  <div>
    <div class="panel grid gap-y-3 sm:grid-cols-1 md:grid-cols-4 p-4">
      <div class="flex">
        <span>
          <div class="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center mr-2">
            <Icon class="text-lg text-primary" icon="trend-up" />
          </div>
        </span>
        <span>
          <div class="key-number font-bold">
            <Skeleton v-if="inflationStatus === 'loading'" class="h-6 w-16" />
            <template v-else>{{ inflationStatus === 'ready' ? format.percent(mintStore.inflation) : '-' }}</template>
          </div>
          <div class="text-xs text-muted">{{ $t('staking.inflation') }}</div>
        </span>
      </div>
      <div class="flex">
        <span>
          <div class="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center mr-2">
            <Icon class="text-lg text-primary" icon="lock-simple-open" />
          </div>
        </span>
        <span>
          <div class="key-number font-bold">
            <Skeleton v-if="paramsStatus === 'loading'" class="h-6 w-16" />
            <template v-else>{{ paramsStatus === 'ready' ? formatSeconds(staking.params?.unbonding_time) : '-' }}</template>
          </div>
          <div class="text-xs text-muted">{{ $t('staking.unbonding_time') }}</div>
        </span>
      </div>
      <div class="flex">
        <span>
          <div class="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center mr-2">
            <Icon class="text-lg text-primary" icon="warning-octagon" />
          </div>
        </span>
        <span>
          <div class="key-number font-bold">
            <Skeleton v-if="slashingStatus === 'loading'" class="h-6 w-16" />
            <template v-else>{{ slashingStatus === 'ready' ? format.percent(slashing.slash_fraction_double_sign) : '-' }}</template>
          </div>
          <div class="text-xs text-muted">{{ $t('staking.double_sign_slashing') }}</div>
        </span>
      </div>
      <div class="flex">
        <span>
          <div class="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center mr-2">
            <Icon class="text-lg text-primary" icon="pause" />
          </div>
        </span>
        <span>
          <div class="key-number font-bold">
            <Skeleton v-if="slashingStatus === 'loading'" class="h-6 w-16" />
            <template v-else>{{ slashingStatus === 'ready' ? format.percent(slashing.slash_fraction_downtime) : '-' }}</template>
          </div>
          <div class="text-xs text-muted">{{ $t('staking.downtime_slashing') }}</div>
        </span>
      </div>
    </div>

    <div>
      <div class="flex items-center justify-between py-1">
        <div class="tabs tabs-boxed bg-transparent">
          <button type="button" class="tab" :class="{ 'tab-active': tab === 'featured' }" :aria-pressed="tab === 'featured'" @click="tab = 'featured'">{{
            $t('staking.popular')
          }}</button>
          <button type="button" class="tab" :class="{ 'tab-active': tab === 'active' }" :aria-pressed="tab === 'active'" @click="tab = 'active'">{{
            $t('staking.active')
          }}</button>
          <button type="button" class="tab" :class="{ 'tab-active': tab === 'inactive' }" :aria-pressed="tab === 'inactive'" @click="tab = 'inactive'">{{
            $t('staking.inactive')
          }}</button>
        </div>

        <div class="font-mono text-lg font-semibold">{{ list.length }}/{{ staking.params.max_validators }}</div>
      </div>

      <div class="panel px-4 pt-3 pb-4">
        <div class="overflow-x-auto">
          <table class="table staking-table w-full">
            <thead class="bg-base-200">
              <tr>
                <th scope="col" class="uppercase" style="width: 3rem; position: relative">
                  {{ $t('staking.rank') }}
                </th>
                <th scope="col" class="uppercase">{{ $t('staking.validator') }}</th>
                <th scope="col" class="text-right uppercase">{{ $t('staking.voting_power') }}</th>
                <th scope="col" class="text-right uppercase">{{ $t('staking.24h_changes') }}</th>
                <th scope="col" class="text-right uppercase">{{ $t('staking.commission') }}</th>
                <th scope="col" class="text-center uppercase">{{ $t('staking.actions') }}</th>
              </tr>
            </thead>
            <tbody>
              <Skeleton v-if="listStatus === 'loading'" class="!h-8" :rows="10" :cols="6" />
              <tr v-else-if="list.length === 0">
                <td colspan="6"><DataState :status="listStatus" empty :retry="retryList" /></td>
              </tr>
              <tr
                v-for="({ v, rank, logo }, i) in list"
                :key="v.operator_address"
                class="hover:bg-hover"
              >
                <!-- 👉 rank -->
                <td>
                  <div class="font-mono text-xs truncate relative px-2 py-1 rounded-full w-fit" :class="`text-${rank}`">
                    <span class="inset-x-0 inset-y-0 opacity-10 absolute" :class="`bg-${rank}`"></span>
                    {{ i + 1 }}
                  </div>
                </td>
                <!-- 👉 Validator -->
                <td>
                  <div class="flex items-center overflow-hidden" style="max-width: 300px">
                    <div class="avatar mr-4 relative w-8 h-8 rounded-full">
                      <div class="w-8 h-8 rounded-full bg-active absolute"></div>
                      <div class="relative w-8 h-8 rounded-full">
                        <img
                          v-if="logo"
                          :src="logo"
                          class="object-contain"
                          @error="
                            (e) => {
                              const identity = v.description?.identity;
                              if (identity) loadAvatar(identity);
                            }
                          "
                        />
                        <Icon v-else class="text-[32px] p-1 text-muted" :icon="`question`" />
                      </div>
                    </div>

                    <div class="flex flex-col">
                      <span class="text-sm value-link whitespace-nowrap overflow-hidden">
                        <RouterLink
                          :to="{
                            name: 'chain-staking-validator',
                            params: {
                              validator: v.operator_address,
                            },
                          }"
                          class="font-weight-medium"
                        >
                          {{ v.description?.moniker }}
                        </RouterLink>
                      </span>
                      <span class="text-xs text-muted">{{ v.description?.website || v.description?.identity || '-' }}</span>
                    </div>
                  </div>
                </td>

                <!-- 👉 Voting Power -->
                <td class="text-right">
                  <div class="flex flex-col">
                    <h6 class="font-mono text-sm font-weight-medium whitespace-nowrap">
                      {{
                        format.formatToken(
                          {
                            amount: parseInt(v.tokens).toString(),
                            denom: staking.params.bond_denom,
                          },
                          true,
                          '0,0'
                        )
                      }}
                    </h6>
                    <span class="font-mono text-xs text-muted">{{ format.calculatePercent(v.delegator_shares, staking.totalPower) }}</span>
                  </div>
                </td>
                <!-- 👉 24h Changes -->
                <td class="font-mono text-right text-xs" :class="change24Color(v)">
                  {{ change24Text(v) }}
                </td>
                <!-- 👉 commission -->
                <td class="font-mono text-right text-xs">
                  {{ format.formatCommissionRate(v.commission?.commission_rates?.rate) }}
                </td>
                <!-- 👉 Action -->
                <td class="text-center">
                  <StatusBadge v-if="v.jailed" kind="error">
                    {{ $t('staking.jailed') }}
                  </StatusBadge>
                  <label
                    role="button"
                    tabindex="0"
                    v-else
                    for="delegate"
                    class="btn btn-xs btn-line capitalize"
                    @click="
                      dialog.open('delegate', {
                        validator_address: v.operator_address,
                      })
                    "
                    >{{ $t('account.btn_delegate') }}</label
                  >
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div class="divider"></div>
        <div class="flex flex-row items-center">
          <div class="text-xs truncate relative py-2 px-4 rounded-md w-fit text-error mr-2">
            <span class="inset-x-0 inset-y-0 opacity-10 absolute bg-error"></span>
            {{ $t('staking.top') }} 33%
          </div>
          <div class="text-xs truncate relative py-2 px-4 rounded-md w-fit text-warning">
            <span class="inset-x-0 inset-y-0 opacity-10 absolute bg-warning"></span>
            {{ $t('staking.top') }} 67%
          </div>
          <div class="text-xs hidden md:!block pl-2">
            {{ $t('staking.description') }}
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<route>
  {
    meta: {
      i18n: 'staking',
      order: 3
    }
  }
</route>

<style>
.staking-table.table :where(th, td) {
  padding: 8px 5px;
  background: transparent;
}
</style>
