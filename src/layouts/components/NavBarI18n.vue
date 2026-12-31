<script lang="ts" setup>
import { ref, watch } from 'vue';
import Icon from '@/components/AppIcon.vue';
import { useI18n } from 'vue-i18n';

const i18nLangs: Array<{ label: string; i18nLang: string }> = [
  {
    label: 'English',
    i18nLang: 'en',
  },
  {
    label: '中文',
    i18nLang: 'zh',
  },
  {
    label: 'Indonesian',
    i18nLang: 'id',
  },
  {
    label: '日本語',
    i18nLang: 'ja',
  },
  {
    label: '한국인',
    i18nLang: 'ko',
  },
  {
    label: 'Deutsch',
    i18nLang: 'de',
  },
  {
    label: 'Español',
    i18nLang: 'es',
  },
];

let locale = ref(useI18n({ useScope: 'global' }).locale);
watch(locale, (val) => {
  document.documentElement.setAttribute('lang', val as string);
});

let currentLang = ref(localStorage.getItem('lang') || 'en');

watch(currentLang, (val: string) => {
  document.documentElement.setAttribute('lang', val as string);
});

const handleLangChange = (lang: string) => {
  locale.value = lang;
  currentLang.value = lang;
  localStorage.setItem('lang', lang);
};
</script>

<template>
  <div class="dropdown" :class="currentLang === 'ar' ? 'dropdown-right' : 'dropdown-bottom dropdown-end'">
    <label tabindex="0" role="button" class="icon-btn mx-1 cursor-pointer" :aria-label="$t('a11y.change_language')">
      <Icon icon="translate" class="text-xl" />
    </label>
    <ul tabindex="0" class="dropdown-content menu p-2 bg-raised rounded-box w-40">
      <li v-for="lang in i18nLangs" :key="lang.i18nLang">
        <button
          type="button"
          class="hover:bg-hover"
          :class="{ 'text-primary': currentLang === lang.i18nLang }"
          @click="handleLangChange(lang.i18nLang)"
          >{{ lang.label }}</button
        >
      </li>
    </ul>
  </div>
</template>
