// Entry point. The imports below load every module (the order matters little: each one only declares things and
// registers listeners); the start-up that needs everything loaded — language, volumes, the base screen, the
// systems and the loop — runs at the bottom, after all of them.
import { spawnTitan } from './actors/bosses/titan.ts';
import { setLang, defaultLang } from '@engine/core/index.ts';
import { ANALYTICS } from '@engine/core/index.ts';
import { FEEDBACK } from '@engine/core/index.ts';
import { applyLayout, initTouchLayout } from '@engine/ui/index.ts';
import { el } from '@engine/core/index.ts';
import { initRender } from '@engine/render/index.ts';
import { initInput } from '@engine/ui/index.ts';
import { save, syncVolumes, takeModeChosen } from './core/save.ts';
import { applyKeyBindings } from './ui/input.ts';
import { baseUI, showTab } from './screens/base.ts';
import './data/weapons.ts';
import './data/viewmodels.ts';
import './data/level.ts';
import './data/enemies.ts';
import './data/bosses.ts';
import './data/biomes.ts';
import { ARCADE_OPEN } from './data/progress.ts';
import './data/perks.ts';
import './data/controls.ts';
import './data/sfx.ts';
import './data/music.ts';
import './i18n/ja.ts';
import './i18n/en.ts';
import './i18n/text.ts';
import './core/save.ts';
import './core/rules.ts';
import './flow/music.ts';
import './world/render.ts';
import './world/level.ts';
import './world/entities.ts';
import './core/stages.ts';
import './actors/player.ts';
import './actors/weapons.ts';
import './actors/viewmodel.ts';
import './actors/firing.ts';
import './actors/combat.ts';
import { setArcadeClear, setSaveBeatenRoom, setTitanSpawner } from './actors/bosses/common.ts';
import './actors/bosses/watcher.ts';
import './actors/bosses/crusher.ts';
import './actors/bosses/core.ts';
import './actors/bosses/phantom.ts';
import './actors/bosses/trinity.ts';
import './actors/bosses/bastion.ts';
import './actors/bosses/hoist.ts';
import './actors/bosses/surgeon.ts';
import './ui/input.ts';
import './ui/hud.ts';
import { fsLabel, renderGuide } from './ui/settings.ts';
import './flow/state.ts';
import './flow/attract.ts';
import { endRun } from './flow/run.ts';
import { checkpoint } from './flow/suspend.ts';
import './screens/perk.ts';
import './screens/pause.ts';
import './screens/bag.ts';
import { setSaveBought } from './screens/levelup.ts';
import './screens/result.ts';
import './screens/base.ts';
import './screens/challenge.ts';
import './screens/data.ts';
import { openModeSelect } from './screens/mode.ts';
import './screens/keys.ts';
import './ui/share.ts';
import './ui/feedback.ts';
import './actors/enemies.ts';
import './actors/bullets.ts';
import './world/models/sparkLooks.ts';
import { boot } from './flow/update.ts';

ANALYTICS.game = 'sector-dive-ex'; // sent with every analytics event
FEEDBACK.game = 'sector-dive-ex'; // filled into the feedback form
setSaveBeatenRoom(checkpoint);
setSaveBought(checkpoint);
setTitanSpawner(spawnTitan);
setArcadeClear(() => endRun('clear'));
setLang(save.settings.lang || defaultLang());
syncVolumes();
fsLabel();
initRender(el<HTMLCanvasElement>('#gl'));
initInput({ touch: el('#touch'), fire: el('#btnFire'), fire2: el('#btnFire2') });
initTouchLayout();
applyLayout();
applyKeyBindings();
renderGuide();
showTab(baseUI.tab);
boot();
// the mode select: every start-up once ARCADE is open; the dev server only when asked (#modes), so its hooks still start
// straight into the game. Not on the reload a mode switch makes: that mode was just chosen
if ((import.meta.env.DEV ? location.hash.startsWith('#modes') : ARCADE_OPEN) && !takeModeChosen()) openModeSelect();
// everything is in place (the new layout's moves and pictures, the base drawn): show the page (index.html body.booting)
document.body.classList.remove('booting');
// checks and screenshot hooks (#view-…): only on the dev server, never in the built pages. The dev module sets up
// its hooks with timers, so loading it after boot() is fine
if (import.meta.env.DEV) import('./dev/dev.ts');
