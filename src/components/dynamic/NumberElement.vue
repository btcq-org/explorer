<script lang="ts" setup>
const props = defineProps(['value']);
</script>
<template>
  <span class="font-mono">{{ Number(props.value) }}</span>
</template>
