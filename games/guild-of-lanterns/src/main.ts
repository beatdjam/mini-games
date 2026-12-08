import './i18n/ja.ts';
import './i18n/en.ts';
import { ANALYTICS, defaultLang, setLang } from '@engine/core/index.ts';
import { startPage } from './ui/page.ts';

ANALYTICS.game = 'guild-of-lanterns'; // sent with every analytics event
setLang(defaultLang());
startPage();
