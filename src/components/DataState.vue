<!-- Shows a box's skeleton, error or empty message until its data is there. -->
<script lang="ts" setup>
import type { LoadStatus } from '@/libs/load-state';
import Icon from './AppIcon.vue';
import Skeleton from './Skeleton.vue';

defineProps<{
  status: LoadStatus;
  /** The request succeeded, but there is nothing to list. */
  empty?: boolean;
  /** Runs the failed request again. */
  retry?: () => void;
}>();
</script>

<template>
  <div v-if="status === 'loading'" role="status">
    <span class="sr-only">{{ $t('state.loading') }}</span>
    <slot name="loading"><Skeleton class="h-24 w-full" /></slot>
  </div>
  <div
    v-else-if="status !== 'ready' || empty"
    class="flex flex-col items-center gap-3 px-4 py-8 text-center text-sm text-muted"
    :role="status === 'error' ? 'alert' : undefined"
  >
    <template v-if="status === 'error'">
      <span class="inline-flex items-center gap-2"
        ><Icon icon="warning-circle" class="text-lg text-error" />{{
          $t('state.error')
        }}</span
      >
      <button
        v-if="retry"
        type="button"
        class="btn btn-sm btn-line"
        @click="retry()"
      >
        {{ $t('state.retry') }}
      </button>
    </template>
    <span
      v-else-if="status === 'unsupported'"
      class="inline-flex items-center gap-2"
      ><Icon icon="prohibit" class="text-lg" />{{
        $t('state.unsupported')
      }}</span
    >
    <slot v-else name="empty">{{ $t('state.empty') }}</slot>
  </div>
  <slot v-else></slot>
</template>
