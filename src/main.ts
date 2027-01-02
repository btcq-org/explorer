// import 'ping-widget';
import App from '@/App.vue';
import i18n from '@/plugins/i18n';
import '@fontsource-variable/geist';
import '@fontsource-variable/geist-mono';
import '@/style.css';
import '@/style-overrides.css';
import { createApp } from 'vue';
import { createPinia } from 'pinia';
import LazyLoad from 'lazy-load-vue3';
import { installPingWidgetLoader } from '@/libs/ping-widget';
// Must stay after the app's own CSS imports (see the header of that file).
import '@/assets/vendor/ping-widget-0.3.12.css';

import router from './router';
import { useBaseStore } from '@/stores';
import { startPolling } from '@/libs/poller';
import { trackStoreActions } from '@/libs/load-state';
import { installLabelButtons } from '@/libs/label-button';

// Create vue app
const app = createApp(App);
// Use plugins
app.use(i18n);
app.use(createPinia().use(trackStoreActions));
app.use(router);
app.use(LazyLoad, { component: true });
// Mount vue app
// Reveals the page once (src/style.css). The class is gone before any in-app
// navigation, so the animation doesn't replay.
document.documentElement.classList.add('first-load');
setTimeout(() => document.documentElement.classList.remove('first-load'), 1000);
app.mount('#app');
// Load the @ping-pub/widget web components only when one of their modals is opened
installPingWidgetLoader();
installLabelButtons();

const REFRESH_INTERVAL = import.meta.env.VITE_REFRESH_INTERVAL || 6000; // 6 seconds

// Fetch the latest block every 6s: one request at a time, paused while the tab is hidden.
const blockStore = useBaseStore();
// A request that stalls is aborted after a deadline, and polling carries on.
startPolling((signal) => blockStore.fetchLatest(signal), Number(REFRESH_INTERVAL));
