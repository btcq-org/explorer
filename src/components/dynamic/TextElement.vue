<script lang="ts" setup>
import { isBech32Address } from '@/libs/utils';
import { useBlockchain, useFormatter } from '@/stores';
import { sanitizeHtml } from '@/libs/sanitize';
import { computed, defineAsyncComponent, ref } from 'vue';
import Icon from '@/components/AppIcon.vue';
// The Markdown renderer (~44 KB gzipped) is only downloaded when Markdown is actually rendered.
const MdEditor = defineAsyncComponent(() => import('md-editor-v3'));

import { fromBase64, toHex } from '@cosmjs/encoding';

const chainStore = useBlockchain();
const props = defineProps(['value']);
const format = useFormatter();
function isMD() {
  if (props.value && (String(props.value).indexOf('\n') > -1 || String(props.value).indexOf('\\n') > -1)) {
    return true;
  }
  return false;
}

function isAddress() {
  return isBech32Address(props.value) && String(props.value).indexOf('valoper1') === -1;
}

const text = computed(() => {
  if (!props.value) return '';
  const v = String(props.value);
  switch (true) {
    case v.length === 28 && v.endsWith('='): {
      return format.validator(v) || v;
    }
    // 2023-06-12T03:09:38.253756368Z
    case v.search(/^[1-9]\d{3}-\d{1,2}-\d{1,2}T\d{1,2}:\d{2}:\d{2}[.\d]*Z$/g) > -1: {
      return new Date(v).toLocaleString(navigator.language);
    }
    case toHexOutput.value:
      return toHex(fromBase64(v)).toUpperCase();
  }
  return v;
});

// Hashes, addresses and keys read better in a fixed-width font.
const isCode = computed(() => /^(\d+|[\dA-Fa-f]{32,}|[\w+/]{27,}=*)$/.test(String(text.value)));

const toHexOutput = ref(false);
const isConvertable = computed(() => {
  return String(props.value).endsWith('=') && props.value.length !== 28;
});
</script>
<template>
  <MdEditor
    v-if="isMD()"
    :model-value="format.multiLine(value)"
    :sanitize="sanitizeHtml"
    previewOnly
    class="md-editor-recover"
  ></MdEditor>
  <span v-else-if="isAddress()" class="flex font-mono text-primary">
    <RouterLink :to="`/${chainStore.chainName}/account/${text}`">{{ text }}</RouterLink>
  </span>
  <span v-else class="flex"
    ><span class="max-w-5xl" :class="isCode ? 'font-mono break-all' : 'break-words'">{{ text }}</span>
    <button
      v-if="isConvertable"
      type="button"
      class="ml-2 text-muted hover:text-main"
      :aria-label="toHexOutput ? 'base64' : 'hex'"
      @click="toHexOutput = !toHexOutput"
    >
      <Icon icon="arrows-clockwise" class="w-4 h-4" />
    </button>
  </span>
</template>

<style lang="scss">
.md-editor-recover {
  .h1,
  h1 {
    font-size: 2rem;
  }
  .h2,
  h2 {
    font-size: 1.5rem;
  }
  .h1,
  .h2,
  .h3,
  .h4,
  .h5,
  .h6,
  h1,
  h2,
  h3,
  h4,
  h5,
  h6 {
    margin-top: 0;
    margin-bottom: 0.5rem;
    font-weight: 500;
    line-height: 1.2;
  }
  ul {
    display: block;
    list-style-type: disc;
    margin-block-start: 1em;
    margin-block-end: 1em;
    margin-inline-start: 0px;
    margin-inline-end: 0px;
    padding-inline-start: 40px;
  }
  dl,
  ol,
  ul {
    margin-top: 0;
  }
  address,
  dl,
  ol,
  ul {
    margin-bottom: 1rem;
  }
  p {
    margin-top: 0;
    margin-bottom: 1rem;
  }
  a {
    color: var(--color-accent) !important;
  }
  .h1 > a,
  .h2 > a,
  .h3 > a,
  .h4 > a,
  .h5 > a,
  .h6 > a,
  h1 > a,
  h2 > a,
  h3 > a,
  h4 > a,
  h5 > a,
  h6 > a {
    color: inherit !important;
  }
}
</style>
