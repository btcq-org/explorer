<script lang="ts" setup>
import { toBase64, toHex } from '@cosmjs/encoding';
import { computed } from '@vue/reactivity';
import { ref } from 'vue';
import Icon from '@/components/AppIcon.vue';

const props = defineProps(['value']);
const format = ref('base64');
const text = computed(() => {
  return format.value === 'hex' ? toHex(props.value) : toBase64(props.value);
});
function change() {
  format.value = format.value === 'hex' ? 'base64' : 'hex';
}
</script>
<template>
  <span class="font-mono text-xs">{{ text }} <button type="button" class="align-middle text-muted hover:text-main" :aria-label="format" @click="change()"><Icon icon="arrows-clockwise" /></button></span>
</template>
