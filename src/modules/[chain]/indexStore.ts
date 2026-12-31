import {
  useBlockchain,
  useCoingecko,
  useBaseStore,
  useBankStore,
  useFormatter,
  useGovStore,
  useDistributionStore,
  useMintStore,
  useStakingStore,
} from '@/stores';
import type { Coin, Tally } from '@/types';
import { actionStatus, combineStatus, type LoadStatus } from '@/libs/load-state';
import numeral from 'numeral';
import { defineStore } from 'pinia';

export function colorMap(color: string) {
  switch (color) {
    case 'yellow':
      return 'warning';
    case 'green':
      return 'success';
    default:
      return 'secondary';
  }
}

// Incremented by every loadDashboard(); only the latest load may update the Community Pool card.
let dashboardLoad = 0;

const CODEMAP: Record<string, string[]> = {
  'binance.com': ['ref', 'CPA_004JZGRX6A'],
  'gate.com': ['ref', 'U1gVBl9a'],
  bybit: ['affiliate_id', 'JKRRZX9'],
};

export const useIndexModule = defineStore('module-index', {
  state: () => {
    return {
      days: 14,
      tickerIndex: 0,
      coinInfo: {
        name: '',
        symbol: '',
        description: {
          en: '',
        },
        categories: [] as string[],
        market_cap_rank: 0,
        links: {
          twitter_screen_name: '',
          homepage: [] as string[],
          repos_url: {
            github: [],
          },
          telegram_channel_identifier: '',
        },
        market_data: {
          price_change_percentage_24h: 0,
        },
        tickers: [] as {
          market: {
            name: string;
            identifier: string;
          };
          coin_id: string;
          target_coin_id: string;
          trust_score: string;
          trade_url: string;
          converted_last: {
            btc: number;
            eth: number;
            usd: number;
          };
          base: string;
          target: string;
        }[],
      },
      marketData: {
        market_caps: [],
        prices: [] as number[],
        total_volumes: [] as number[],
      },
      communityPool: [] as { amount: string; denom: string }[],
      communityPoolError: false,
      tally: {} as Record<string, Tally>,
    };
  },
  getters: {
    blockchain() {
      const chain = useBlockchain();
      return chain.current;
    },
    coingecko() {
      return useCoingecko();
    },
    bankStore() {
      return useBankStore();
    },
    twitter(): string {
      if (!this.coinInfo?.links?.twitter_screen_name) return '';
      return `https://twitter.com/${this.coinInfo?.links.twitter_screen_name}`;
    },
    homepage(): string {
      if (!this.coinInfo?.links?.homepage) return '';
      const [page1, page2, page3] = this.coinInfo?.links?.homepage;
      return page1 || page2 || page3;
    },
    github(): string {
      if (!this.coinInfo?.links?.repos_url) return '';
      const [page1, page2, page3] = this.coinInfo?.links?.repos_url?.github;
      return page1 || page2 || page3;
    },
    telegram(): string {
      if (!this.coinInfo?.links?.homepage) return '';
      return `https://t.me/${this.coinInfo?.links.telegram_channel_identifier}`;
    },

    priceChange(): string {
      if (!this.coinInfo?.market_data?.price_change_percentage_24h) return '';
      const change = this.coinInfo?.market_data?.price_change_percentage_24h || 0;
      return numeral(change).format('+0.[00]');
    },

    priceColor(): string {
      if (!this.coinInfo?.market_data?.price_change_percentage_24h) return '';
      const change = this.coinInfo?.market_data?.price_change_percentage_24h || 0;
      switch (true) {
        case change > 0:
          return 'text-success';
        case change < 0:
          return 'text-error';
        default:
          return '';
      }
    },
    trustColor(): string {
      if (!this.coinInfo?.tickers) return '';
      const change = this.coinInfo?.tickers[this.tickerIndex]?.trust_score;
      return change;
    },

    pool() {
      const staking = useStakingStore();
      return staking.pool;
    },

    proposals() {
      const gov = useGovStore();
      return gov.proposals['2'];
    },

    stats() {
      const base = useBaseStore();
      const bank = useBankStore();
      const staking = useStakingStore();
      const mintStore = useMintStore();
      const formatter = useFormatter();
      // fetchLatest() handles its own failure: it then finishes without a block.
      const latest: LoadStatus = base?.latest?.block
        ? 'ready'
        : actionStatus('baseStore/fetchLatest') === 'ready'
        ? 'error'
        : 'loading';
      const denom = staking.params.bond_denom;
      const supplyStatus = denom ? actionStatus(`bankstore/fetchSupply/${denom}`) : 'loading';
      const params = actionStatus('stakingStore/fetchParams');

      return [
        {
          title: 'Height',
          color: 'primary',
          icon: 'hash',
          stats: String(base?.latest?.block?.header?.height || 0),
          change: 0,
          status: latest,
        },
        {
          title: 'Validators',
          color: 'primary',
          icon: 'users-three',
          stats: String(base?.latest?.block?.last_commit?.signatures.length || 0),
          change: 0,
          status: latest,
        },
        {
          title: 'Supply',
          color: 'primary',
          icon: 'currency-dollar',
          stats: formatter.formatTokenAmount(bank.supply),
          change: 0,
          status: combineStatus(params, bank.supply?.amount ? 'ready' : supplyStatus),
        },
        {
          title: 'Bonded Tokens',
          color: 'primary',
          icon: 'lock-simple',
          stats: formatter.formatTokenAmount({
            // @ts-ignore
            amount: this.pool.bonded_tokens,
            denom: staking.params.bond_denom,
          }),
          change: 0,
          status: combineStatus(params, actionStatus('stakingStore/fetchPool')),
        },
        {
          title: 'Inflation',
          color: 'primary',
          icon: 'chart-bar',
          stats: formatter.formatDecimalToPercent(mintStore.inflation),
          change: 0,
          status: actionStatus('mintStore/fetchInflation'),
        },
        {
          title: 'Community Pool',
          color: 'primary',
          icon: 'bank',
          // @ts-ignore -- `this` in this getter isn't typed with the state (see communityPool below)
          stats: this.communityPoolError
            ? 'Unavailable'
            : formatter.formatTokens(
                // @ts-ignore
                this.communityPool?.filter((x: Coin) => x.denom === staking.params.bond_denom)
              ),
          change: 0,
          // @ts-ignore
          status: this.communityPoolError
            ? 'ready' // the card says "Unavailable"
            : combineStatus(params, actionStatus('distributionStore/fetchCommunityPool')),
        },
      ];
    },

    coingeckoId() {
      this.tickerIndex = 0;
      // @ts-ignore
      const [firstAsset] = this.blockchain?.assets || [];
      return firstAsset.coingecko_id;
    },
  },
  actions: {
    async loadDashboard() {
      const load = ++dashboardLoad;
      this.$reset();
      this.initCoingecko();
      // Inflation is already loaded by useBlockchain().initial() (useMintStore().initial()).
      useDistributionStore()
        .fetchCommunityPool()
        .then((x) => {
          if (load !== dashboardLoad) return; // a newer load owns the card
          this.communityPool = x?.pool
            ?.filter((t) => t.denom.length < 10)
            ?.map((t) => ({
              amount: String(parseInt(t.amount)),
              denom: t.denom,
            }));
        })
        .catch((e) => {
          // Without this the failure surfaces as an unhandled promise rejection.
          // The other dashboard cards are loaded independently and keep rendering.
          if (load !== dashboardLoad) return; // stale: don't hide a newer result
          this.communityPoolError = true;
          console.warn('Community pool unavailable:', e?.message || e);
        });
      // const gov = useGovStore();
      // gov.fetchProposals('2').then((x) => {
      //   this.proposals = x;
      // });
    },
    tickerColor(color: string) {
      return colorMap(color);
    },
    initCoingecko() {
      this.tickerIndex = 0;
      const [firstAsset] = this.blockchain?.assets || [];
      if (firstAsset && firstAsset.coingecko_id) {
        this.coingecko.getCoinInfo(firstAsset.coingecko_id).then((x) => {
          this.coinInfo = x;
          // this.coinInfo.tickers.sort((a, b) => a.converted_last.usd - b.converted_last.usd)
        });
        this.coingecko.getMarketChart(this.days, firstAsset.coingecko_id).then((x) => {
          this.marketData = x;
        });
      }
    },
    selectTicker(i: number) {
      this.tickerIndex = i;
    },
  },
});

/**
 * Adds or replaces a query parameter in the provided URL.
 * @param url - The base URL.
 * @param param - The name of the parameter to add or replace.
 * @param value - The value to set for the parameter.
 * @returns The new URL with the parameter added or replaced.
 */
export function addOrReplaceUrlParam(url: string, param: string, value: string): string {
  // Parse the URL
  const urlObj = new URL(url, window.location.origin);

  // Set (add or replace) the query parameter
  urlObj.searchParams.set(param, value);

  // Return the string representation of the new URL
  return urlObj.toString();
}

export function tickerUrl(url: string) {
  for (const domain of Object.keys(CODEMAP)) {
    if (url.indexOf(domain) > -1) {
      const v = CODEMAP[domain];
      return addOrReplaceUrlParam(url, v[0], v[1]);
    }
  }
  return url;
}
