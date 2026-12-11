import './i18n/ja.ts';
import './i18n/en.ts';
import { ANALYTICS, defaultLang, setLang } from '@engine/core/index.ts';
import { startPage } from './ui/page.ts';
import { startFieldSample } from './ui/fieldSample.ts';
import { startSoundPage } from './ui/soundPage.ts';

ANALYTICS.game = 'guild-of-lanterns'; // sent with every analytics event
setLang(defaultLang());
const params = new URLSearchParams(location.search);
if (params.has('sound')) startSoundPage();
else if (params.get('dev') === 'fields') startFieldSample();
else startPage();
