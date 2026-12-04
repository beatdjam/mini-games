import { expect, test } from 'vitest';
import '../../src/i18n/ja.ts';
import {
  PLAY_LOG_RADIO_LINES,
  logAllyLoss,
  logInfantryLoss,
  logKill,
  logMechDamage,
  logRadioDropped,
  logReserve,
  logReserveEmpty,
  logRadioQueued,
  logRadioShown,
  logRetry,
  logSectorFront,
  logSectorSecured,
  logSectorStable,
  newPlayLog,
  playLogText,
} from '../../src/logic/playLog.ts';

test('the text carries the sectors, the killers, the losses, the retries and the radio', () => {
  const log = newPlayLog(true);
  logSectorFront(log, 'beach', 0);
  logSectorSecured(log, 'beach', 80);
  logSectorStable(log, 'beach', 95);
  logSectorFront(log, 'line1', 80);
  logKill(log, 'mech-main');
  logKill(log, 'mech-main');
  logKill(log, 'ally');
  logMechDamage(log, 12);
  logInfantryLoss(log, 3);
  logReserve(log, 0);
  logReserveEmpty(log, 95);
  logAllyLoss(log, 'cover-b2', 161);
  const cleared = logRadioQueued(log, 'm1.sector-cleared', 80);
  logRadioShown(log, cleared, 81);
  const secured = logRadioQueued(log, 'm1.sector-secured', 82);
  logRadioShown(log, secured, 84);
  const manDown = logRadioQueued(log, 'm1.man-down', 85);
  logRadioDropped(log, manDown, 90, 'age');
  const counter = logRadioQueued(log, 'm1.sector-secured-counter', 86);
  logRadioDropped(log, counter, 87, 'front');
  logRadioDropped(log, logRadioQueued(log, 'm1.line2-cheer', 88), 88, 'overflow');
  logRetry(log, 200, 'cp1');

  const text = playLogText(log, { version: null, mission: 'M1', outcome: 'cleared', time: 210, retries: 1 });
  expect(text).toContain('# STORMBREACHER プレイの記録');
  expect(text).toContain('版 なし / M1 / クリア / 3:30 / リトライ 1');
  expect(text).toContain('| 区画 | 前線 | 確保 | 安定 | 秒 | 倒した数 | 自機の傷 |');
  expect(text).toContain('| 浜 | 0:00 | 1:20 | 1:35 | 95 | 0 | 0 |');
  expect(text).toContain('| 第1線 | 1:20 | — | — | 130 | 3 | 12 |');
  expect(text).toContain('| 自機の主砲 | 自機の副武器 | 拳 | 味方機 | 歩兵 | 台本 | 爆破 | ほか |');
  expect(text).toContain('| 2 | 0 | 0 | 1 | 0 | 0 | 0 | 0 |');
  expect(text).toContain('## 失ったもの');
  expect(text).toContain('歩兵 3 / 味方機 cover-b2 2:41（第1線）');
  // SB-2320: the reserve's end count and when it first ran out
  expect(text).toContain('予備兵力 0（1:35 に尽きた）');
  expect(text).toContain('## やり直し');
  expect(text).toContain('- 3:20 チェックポイント cp1');
  expect(text).toContain('| 1:20 | 1:21 | 1.0s | m1.sector-cleared |');
  expect(text).toContain('| 1:22 | 1:24 | 2.0s | m1.sector-secured |');
  expect(text).toContain('| 1:25 | 捨てた（古さ） | 5.0s | m1.man-down |');
  expect(text).toContain('| 1:26 | 捨てた（前線が先へ） | 1.0s | m1.sector-secured-counter |');
  expect(text).toContain('| 1:28 | 捨てた（あふれ） | 0.0s | m1.line2-cheer |');
  expect(text).toContain('捨てた無線 3');
});

test('the radio stops at 80 rows and counts the rest', () => {
  const log = newPlayLog(true);
  for (let i = 0; i < PLAY_LOG_RADIO_LINES + 5; i++) {
    const key = logRadioQueued(log, `line-${i}`, i);
    logRadioShown(log, key, i + 1);
  }
  const text = playLogText(log, { version: null, mission: 'M1', outcome: 'downed', time: 90, retries: 0 });
  expect(text).toContain('| 1:19 | 1:20 | 1.0s | line-79 |');
  expect(text).not.toContain('line-80');
  expect(text).toContain('ほか 5 行（省略）');
  expect(log.radio).toHaveLength(PLAY_LOG_RADIO_LINES);
  expect(log.radioOmitted).toBe(5);
});
