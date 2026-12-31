<!-- Placeholder for content that is loading. Give it the size of the content
     with classes, or use `rows` and `cols` inside a <tbody>. -->
<script lang="ts" setup>
withDefaults(defineProps<{ rows?: number; cols?: number }>(), {
  rows: 0,
  cols: 1,
});
defineOptions({ inheritAttrs: false });
</script>

<template>
  <template v-if="rows">
    <tr v-for="row in rows" :key="row" aria-hidden="true">
      <td v-for="col in cols" :key="col">
        <span
          class="skeleton-block inline-block h-4 w-full max-w-[12rem] align-middle"
          v-bind="$attrs"
        ></span>
      </td>
    </tr>
  </template>
  <span
    v-else
    class="skeleton-block block"
    v-bind="$attrs"
    aria-hidden="true"
  ></span>
</template>
