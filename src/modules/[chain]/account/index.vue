<script lang="ts" setup>
import { computed, ref } from '@vue/reactivity';
import { useBaseStore, useBlockchain, useFormatter } from '@/stores';
import { PageRequest, type AuthAccount, type Pagination } from '@/types';
import { onMounted } from 'vue';
import DataState from '@/components/DataState.vue';
import Skeleton from '@/components/Skeleton.vue';
import { useLoadState } from '@/libs/load-state';
import PaginationBar from '@/components/PaginationBar.vue';
const props = defineProps(['chain']);

const chainStore = useBlockchain();

const accounts = ref([] as AuthAccount[]);
const pageRequest = ref(new PageRequest());
const pageResponse = ref({} as Pagination);

const { status, track, retry } = useLoadState();

onMounted(() => {
  pageload(1);
});

function pageload(p: number) {
  pageRequest.value.setPage(p);
  track(() =>
    chainStore.rpc.getAuthAccounts(pageRequest.value).then((x) => {
      accounts.value = x.accounts;
      pageResponse.value = x.pagination;
    })
  );
}

function showType(v: string) {
  return v.replace('/cosmos.auth.v1beta1.', '');
}
function findField(v: any, field: string) {
  if (!v || Array.isArray(v) || typeof v === 'string') return null;
  const fields = Object.keys(v);
  if (fields.includes(field)) {
    return v[field];
  }
  for (let i = 0; i < fields.length; i++) {
    const re: any = findField(v[fields[i]], field);
    if (re) return re;
  }
}
function showAddress(v: any) {
  return findField(v, 'address');
}
function showAccountNumber(v: any) {
  return findField(v, 'account_number');
}
function showSequence(v: any) {
  return findField(v, 'sequence');
}
function showPubkey(v: any) {
  return findField(v, 'pub_key');
}
</script>
<template>
  <div class="panel overflow-x-auto">
    <table class="table table-compact">
      <thead>
        <tr>
          <td>{{ $t('account.type') }}</td>
          <td>{{ $t('account.address') }}</td>
          <td>{{ $t('account.acc_num') }}</td>
          <td>{{ $t('account.sequence') }}</td>
          <td>{{ $t('account.pub_key') }}</td>
        </tr>
      </thead>
      <tbody>
      <Skeleton v-if="status === 'loading'" :rows="10" :cols="5" />
      <tr v-else-if="accounts.length === 0">
        <td colspan="5"><DataState :status="status" empty :retry="retry" /></td>
      </tr>
      <tr v-for="acc in accounts">
        <td>{{ showType(acc['@type']) }}</td>
        <td>
          <RouterLink class="font-mono text-primary" :to="`/${chain}/account/${showAddress(acc)}`">{{ showAddress(acc) }}</RouterLink>
        </td>
        <td class="font-mono">{{ showAccountNumber(acc) }}</td>
        <td class="font-mono">{{ showSequence(acc) }}</td>
        <td class="font-mono text-xs text-muted">{{ showPubkey(acc) }}</td>
      </tr>
      </tbody>
    </table>
    <PaginationBar :limit="pageRequest.limit" :total="pageResponse.total" :callback="pageload" />
  </div>
</template>
