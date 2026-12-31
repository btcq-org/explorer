<script lang="ts" setup>
import Icon from '@/components/AppIcon.vue';
import { computed, ref } from 'vue';

// Components
import newFooter from '@/layouts/components/NavFooter.vue';
import NavbarSearch from '@/layouts/components/NavbarSearch.vue';
import ChainProfile from '@/layouts/components/ChainProfile.vue';
import Sponsors from '@/layouts/components/Sponsors.vue';

import { useDashboard } from '@/stores/useDashboard';
import { NetworkType } from '@/types/chaindata';
import { useBaseStore, useBlockchain } from '@/stores';

import NavBarI18n from './NavBarI18n.vue';
import NavBarWallet from './NavBarWallet.vue';
import type {
  NavGroup,
  NavLink,
  NavSectionTitle,
  VerticalNavItems,
} from '../types';
import { navHook } from '../sidebar';
import dayjs from 'dayjs';
import AdBanner from '@/components/ad/AdBanner.vue';

const dashboard = useDashboard();
dashboard.initial();
const blockchain = useBlockchain();
blockchain.randomSetupEndpoint();
const baseStore = useBaseStore();

const current = ref(''); // the current chain
const temp = ref('');
blockchain.$subscribe((m, s) => {
  if (current.value === s.chainName && temp.value != s.endpoint.address) {
    temp.value = s.endpoint.address;
    blockchain.initial();
  }
  if (current.value != s.chainName) {
    current.value = s.chainName;
    blockchain.randomSetupEndpoint();
  }
});

const sidebarShow = ref(false);
const sidebarOpen = ref(true);

const changeOpen = (index: Number) => {
  if (index === 0) {
    sidebarOpen.value = !sidebarOpen.value;
  }
};
const showDiscord = window.location.host.search('ping.pub') > -1;

function isNavGroup(nav: VerticalNavItems | any): nav is NavGroup {
  return (<NavGroup>nav).children !== undefined;
}
function isNavLink(nav: VerticalNavItems | any): nav is NavLink {
  return (<NavLink>nav).to !== undefined;
}
function isNavTitle(nav: VerticalNavItems | any): nav is NavSectionTitle {
  return (<NavSectionTitle>nav).heading !== undefined;
}
function selected(route: any, nav: NavLink) {
  const b =
    route.path === nav.to?.path || (route.path.startsWith(nav.to?.path) && nav.title.indexOf('dashboard') === -1);
  return b;
}
const blocktime = computed(() => {
  return dayjs(baseStore.latest?.block?.header?.time);
});

const behind = computed(() => {
  const current = dayjs().subtract(10, 'minute');
  return blocktime.value.isBefore(current);
});

dayjs();

const show_ad = computed(() => {
  return location.hostname.indexOf('ping.pub') > -1;
});
</script>

<template>
  <div class="bg-page">
    <!-- sidebar -->
    <div
      class="w-64 fixed z-50 left-0 top-0 bottom-0 overflow-auto bg-card border-r border-line"
      :class="{ block: sidebarShow, 'hidden xl:!block': !sidebarShow }"
    >
      <div class="flex justify-between mt-1 pl-4 py-4 mb-1">
        <RouterLink to="/" class="flex items-center" data-nav="brand">
          <img class="w-10 h-10" src="../../assets/logo.svg" />
          <h1 class="flex-1 ml-3 text-2xl font-semibold text-main">Ping.pub</h1>
        </RouterLink>
        <button
          type="button"
          class="icon-btn ml-auto mr-2 xl:!hidden"
          :aria-label="$t('a11y.close_menu')"
          @click="sidebarShow = false"
        >
          <Icon icon="x" class="text-xl" />
        </button>
      </div>
      <div
        v-for="(item, index) of blockchain.computedChainMenu"
        :key="index"
        class="px-2"
        :data-nav="navHook(item)"
      >
        <div
          v-if="isNavGroup(item)"
          :tabindex="index"
          class="collapse"
          :class="{
            'collapse-arrow': index > 0 && item?.children?.length > 0,
            'collapse-open': index === 0 && sidebarOpen,
            'collapse-close': index === 0 && !sidebarOpen,
          }"
        >
          <input v-if="index > 0" type="checkbox" class="cursor-pointer !h-10 block" @click="changeOpen(index)" />
          <div
            class="collapse-title !py-0 px-4 flex items-center cursor-pointer hover:bg-hover"
          >
            <Icon
              v-if="item?.icon?.icon"
              :icon="item?.icon?.icon"
              class="text-xl mr-2"
              :class="{
                'text-warning': item?.title === 'Favorite',
                'text-primary': item?.title !== 'Favorite',
              }"
            />
            <img v-if="item?.icon?.image" :src="item?.icon?.image" class="w-6 h-6 rounded-full mr-3" />
            <div class="text-base capitalize flex-1 text-main whitespace-nowrap">
              {{ item?.title }}
            </div>
            <div
              v-if="item?.badgeContent"
              class="mr-6 badge badge-sm text-primary-content border-none"
              :class="item?.badgeClass"
            >
              {{ item?.badgeContent }}
            </div>
          </div>
          <div class="collapse-content">
            <div v-for="(el, key) of item?.children" class="menu bg-card w-full !p-0">
              <RouterLink
                v-if="isNavLink(el)"
                @click="sidebarShow = false"
                class="hover:bg-hover rounded cursor-pointer px-3 py-2 flex items-center"
                :class="{
                  '!bg-active': selected($route, el),
                }"
                :aria-current="selected($route, el) ? 'page' : undefined"
                :to="el.to"
              >
                <Icon
                  v-if="!el?.icon?.image"
                  icon="caret-right"
                  class="mr-2 ml-3"
                  :class="selected($route, el) ? 'text-primary' : 'text-muted'"
                />
                <img
                  v-if="el?.icon?.image"
                  :src="el?.icon?.image"
                  class="w-6 h-6 rounded-full mr-3 ml-4"
                  :class="{
                    'border border-line': selected($route, el),
                  }"
                />
                <div
                  class="text-base capitalize text-muted"
                  :class="{
                    '!text-primary': selected($route, el),
                  }"
                >
                  {{ item?.title === 'Favorite' ? el?.title : $t(el?.title) }}
                </div>
              </RouterLink>
            </div>
            <div
              v-if="index === 0 && dashboard.networkType === NetworkType.Testnet"
              class="menu bg-card w-full !p-0"
            >
              <RouterLink
                class="hover:bg-hover rounded cursor-pointer px-3 py-2 flex items-center"
                :to="`/${blockchain.chainName}/faucet`"
              >
                <Icon icon="caret-right" class="mr-2 ml-3"></Icon>
                <div class="text-base capitalize text-muted">Faucet</div>
                <div class="badge badge-sm text-primary-content border-none badge-error ml-auto">New</div>
              </RouterLink>
            </div>
          </div>
        </div>

        <RouterLink
          v-if="isNavLink(item)"
          :to="item?.to"
          @click="sidebarShow = false"
          class="cursor-pointer rounded-lg px-4 flex items-center py-2 hover:bg-hover"
        >
          <Icon
            v-if="item?.icon?.icon"
            :icon="item?.icon?.icon"
            class="text-xl mr-2"
            :class="{
              'text-warning': item?.title === 'Favorite',
              'text-primary': item?.title !== 'Favorite',
            }"
          />
          <img
            v-if="item?.icon?.image"
            :src="item?.icon?.image"
            class="w-6 h-6 rounded-full mr-3 border border-line"
          />
          <div class="text-base capitalize flex-1 text-main whitespace-nowrap">
            {{ item?.title }}
          </div>
          <div
            v-if="item?.badgeContent"
            class="badge badge-sm text-primary-content border-none"
            :class="item?.badgeClass"
          >
            {{ item?.badgeContent }}
          </div>
        </RouterLink>
        <div
          v-if="isNavTitle(item)"
          class="px-4 text-sm text-muted pb-2 uppercase"
        >
          {{ item?.heading }}
        </div>
      </div>
      <div class="px-2" data-nav="tools-and-links">
        <div class="px-4 text-sm pt-2 text-muted pb-2 uppercase">Tools</div>
        <RouterLink
          to="/wallet/suggest"
          class="py-2 px-4 flex items-center cursor-pointer rounded-lg hover:bg-hover"
        >
          <Icon icon="question" class="text-xl mr-2" />
          <div class="text-base capitalize flex-1 text-main">Wallet Helper</div>
        </RouterLink>
        <div
          v-if="showDiscord"
          class="px-4 text-sm pt-2 text-muted pb-2 uppercase"
        >
          {{ $t('module.sponsors') }}
        </div>
        <Sponsors v-if="showDiscord" />
        <div class="px-4 text-sm pt-2 text-muted pb-2 uppercase">{{ $t('module.links') }}</div>
        <a
          href="https://twitter.com/ping_pub"
          target="_blank"
          class="py-2 px-4 flex items-center cursor-pointer rounded-lg hover:bg-hover"
        >
          <Icon icon="x-logo" class="text-xl mr-2" />
          <div class="text-base capitalize flex-1 text-main">Twitter</div>
        </a>
        <a
          v-if="showDiscord"
          href="https://discord.com/invite/CmjYVSr6GW"
          target="_blank"
          class="py-2 px-4 flex items-center rounded-lg cursor-pointer hover:bg-hover"
        >
          <Icon icon="discord-logo" class="text-xl mr-2" />
          <div class="text-base capitalize flex-1 text-main">Discord</div>
        </a>
        <a
          href="https://github.com/ping-pub/explorer/discussions"
          target="_blank"
          class="py-2 px-4 flex items-center rounded-lg cursor-pointer hover:bg-hover"
        >
          <Icon icon="question" class="text-xl mr-2" />
          <div class="text-base capitalize flex-1 text-main">FAQ</div>
        </a>
      </div>
    </div>
    <div class="xl:!ml-64 px-3 pt-4">
      <!-- header -->
      <div
        class="panel flex items-center py-3 mb-4 px-4 sticky top-0 z-10"
      >
        <button
          type="button"
          class="icon-btn -ml-2 mr-1 xl:!hidden"
          :aria-label="$t('a11y.open_menu')"
          @click="sidebarShow = true"
        >
          <Icon icon="list" class="text-2xl" />
        </button>

        <ChainProfile />

        <div class="flex-1 w-0"></div>

        <!-- <NavSearchBar />-->
        <NavBarI18n class="hidden md:!inline-block" />
        <NavbarSearch class="!inline-block" />
        <NavBarWallet />
      </div>

      <!-- 👉 Pages -->
      <div class="page-reveal" style="min-height: calc(100vh - 180px)">
        <div v-if="behind" class="alert alert-error mb-4">
          <div class="flex gap-2">
            <Icon icon="info" class="text-2xl" />
            <span
              >{{ $t('pages.out_of_sync') }} {{ blocktime.format() }} ({{
                blocktime.fromNow()
              }})</span
            >
          </div>
        </div>
        <RouterView v-slot="{ Component }">
          <Transition mode="out-in">
            <div>
              <AdBanner v-if="show_ad" />
              <Component :is="Component" />
            </div>
          </Transition>
        </RouterView>
      </div>

      <newFooter />
    </div>
  </div>
</template>
