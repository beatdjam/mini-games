import './i18n/ja.ts';
import './i18n/en.ts';
import { ANALYTICS, defaultLang, setLang } from '@engine/core/index.ts';
import { startPage } from './ui/page.ts';
import { startFieldSample } from './ui/fieldSample.ts';

ANALYTICS.game = 'guild-of-lanterns'; // sent with every analytics event
setLang(defaultLang());
if (new URLSearchParams(location.search).get('dev') === 'fields') startFieldSample();
else startPage();
