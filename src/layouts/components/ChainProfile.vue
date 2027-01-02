<script setup lang="ts">
import { useBlockchain, useBaseStore } from '@/stores';
import type { Endpoint } from '@/types/chaindata';
import { useRouter } from 'vue-router';
const chainStore = useBlockchain();

// An endpoint without a named provider is labelled with its host's domain,
// which for the chain's own endpoints is the chain name: show that as the chain is shown.
function providerName(endpoint: Endpoint) {
  return endpoint.provider === chainStore.chainName
    ? chainStore.dashboard.displayName(chainStore.chainName)
    : endpoint.provider;
}
const baseStore = useBaseStore();
chainStore.initial();
const router = useRouter();
function changeEndpoint(item: Endpoint) {
  chainStore.setRestEndpoint(item);
  if (chainStore.current) router.push(`/${chainStore.current.chainName}`);
}
</script>

<template>
  <div class="dropdown">
    <label tabindex="0" role="button" class="flex items-center">
      <div class="p-1 relative mr-3 cursor-pointer">
        <img v-lazy="chainStore.logo" class="w-9 h-9 rounded-full" />
        <div
          class="w-2 h-2 rounded-full absolute right-0 bottom-0"
          :class="{
            'bg-success': baseStore.connected,
            'bg-error': !baseStore.connected,
          }"
        ></div>
      </div>
      <div class="flex-1 w-0">
        <div
          :key="baseStore.latest?.block?.header?.height || chainStore.chainName || ''"
          class="capitalize whitespace-nowrap text-base font-semibold text-main hidden md:!block"
        >
          {{
            baseStore.latest?.block?.header?.height
              ? `#${baseStore.latest.block.header.height}`
              : chainStore.dashboard.displayName(chainStore.chainName)
          }}
          <span class="text-error">{{ baseStore.connected ? '' : 'disconnected' }}</span>
        </div>
        <div class="text-xs font-mono text-muted whitespace-nowrap hidden md:!block">
          {{ chainStore.connErr || chainStore.endpoint.address }}
        </div>
      </div>
    </label>
    <div tabindex="0" class="dropdown-content -left-6 w-80 menu bg-raised rounded-box overflow-auto">
      <!-- rest -->
      <div class="px-4 py-2 text-sm text-muted" v-if="chainStore.current?.endpoints?.rest">Rest Endpoint</div>
      <button
        type="button"
        v-for="(item, index) in chainStore.current?.endpoints?.rest"
        class="text-left px-4 py-2 w-full hover:bg-hover cursor-pointer"
        :key="index"
        @click="changeEndpoint(item)"
      >
        <div class="flex flex-col">
          <div class="flex items-center justify-between w-full">
            <div class="text-main capitalize">
              {{ providerName(item) }}
            </div>
            <span
              v-if="item.address === chainStore.endpoint?.address"
              class="bg-yes inline-block h-2 w-2 rounded-full"
            />
          </div>
          <div class="text-muted text-xs whitespace-nowrap">
            {{ item.address }}
          </div>
        </div>
      </button>

      <!-- rest -->
      <div class="px-4 py-2 text-sm text-muted">Information</div>
      <div class="w-full">
        <div class="py-2 px-4">
          Chain Id:
          {{
            baseStore.latest.block?.header.chain_id && baseStore.connected
              ? baseStore.latest.block.header.chain_id
              : 'N/A'
          }}
        </div>
        <div class="py-2 px-4">
          Height:
          {{
            baseStore.latest.block?.header.height && baseStore.connected ? baseStore.latest.block.header.height : '0'
          }}
        </div>
      </div>
      <!-- bottom-->
      <div class="px-4 py-2">&nbsp;</div>
    </div>
  </div>
</template>
