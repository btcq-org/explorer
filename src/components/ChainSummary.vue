<script lang="ts" setup>
import { useDashboard } from '@/stores';
import { computed } from 'vue';
import Icon from '@/components/AppIcon.vue';

const props = defineProps({
  name: {
    type: String,
    required: true,
  },
});

const dashboardStore = useDashboard();
const conf = computed(() => dashboardStore.chains[props.name] || {});

const addFavor = (e: Event) => {
  e.stopPropagation();
  e.preventDefault();
  dashboardStore.favoriteMap[props.name] = !dashboardStore?.favoriteMap?.[props.name];
  window.localStorage.setItem('favoriteMap', JSON.stringify(dashboardStore.favoriteMap));
};
</script>
<template>
  <RouterLink
    :to="`/${name}`"
    class="panel panel-link flex items-center px-3 py-3 cursor-pointer"
  >
    <div class="w-8 h-8 rounded-full overflow-hidden">
      <img :src="conf.logo" />
    </div>
    <div class="font-semibold ml-4 text-base flex-1 truncate capitalize">
      {{ conf?.displayName || conf?.prettyName || props.name }}
    </div>
    <button
      type="button"
      :aria-pressed="!!dashboardStore?.favoriteMap?.[props.name]"
      :aria-label="$t('module.favorite')"
      @click="addFavor"
      class="pl-4 text-xl"
      :class="{
        'text-warning': dashboardStore?.favoriteMap?.[props.name],
        'text-muted': !dashboardStore?.favoriteMap?.[props.name],
      }"
    >
      <Icon icon="star" />
    </button>
  </RouterLink>
</template>
