import './i18n/ja.ts';
import './i18n/en.ts';
import { ANALYTICS, el, lang, setLang } from '@engine/core/index.ts';
import { boot } from './app/boot.ts';

ANALYTICS.game = 'seal-protocol'; // sent with every analytics event
boot().then(
  app => {
    // checks and screenshot hooks (#view-…): only on the dev server, never in the built pages
    if (import.meta.env.DEV) import('./dev/dev.ts').then(dev => dev.initDev(app));
  },
  error => {
    console.error(error);
    el('#loading').dataset.i18n = 'app.failed';
    setLang(lang);
  },
);
