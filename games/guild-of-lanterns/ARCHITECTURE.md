# Guild of Lanterns のつくり

## テストの層

- 中身は unit と integration で、決めたシードの戦闘を回して確かめる。unit は `test/unit/`、integration は `test/integration/` に置く。
- 画面の側の `setNextSeedForTest` は、次に始まる戦闘1回のシードを決める。本番の流れでは使わない。
- e2e は `test/e2e/` に置き、画面に出るかだけを見る。中身の結果は unit・integration に任せる。
- e2e のファイルは画面ごとに分け、`test/fixtures.ts` の保存データ（始めたて、見習いリーグ制覇済み、全リーグ制覇済み、詠唱中の敵と牽制射撃がある書庫）を用意してからページを読み込み、ほかのテストの進み具合に頼らず1本ずつ独立して回す。
