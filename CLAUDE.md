# 信用卡回饋指南維護規則

個人用的信用卡回饋網站，公開在 https://nctuwanglin.github.io/credit-card-guide/ 。用繁體中文溝通與寫內容。

## 最重要的三件事

1. **推送或合併到 `main` 就立刻上線，檢查沒過也不會擋。** 只有使用者在當次對話明確同意才可以推送或合併，先前的同意不延續到新的修改。雲端請在新分支開 PR，等 `Dashboard checks` 通過、使用者同意後再合併。
2. **不猜值。** 回饋率、上限、日期只採銀行或活動主辦的官方頁面。部落格、論壇、搜尋摘要只能當線索。官方還沒公告就不要延長 `end`；官網打不開就明說沒查到，不要用推測補上。
3. **repo 和整個資料夾都是公開的。** 不可寫入使用者持有哪些卡、卡號、帳單、資產、信箱、金鑰或密碼；commit 和 PR 說明也一樣。

## 內容原則

- 目標是「清晰明瞭、不複雜」：同一項資訊只出現一次，沒有幫助的不放，會影響實際回饋的條件要保留。
- 卡片說明用 `tips`：最多 3 條、每條 110 字內、只寫對刷卡有用的。不要再用 `note`、`alert`。
- 查證過程、來源疑點、改版紀錄寫在 `research/`，不要放上卡面。
- 用「哩程」，不把哩程換算成現金％。
- 只改介面時，不可更動查證日期。

## 資料在哪裡

- 所有卡片在 `index.html` 的 `const cards = [...]`（JSON，2 空格縮排）。優惠層在 `tiers` 或 `schemes[].tiers`，一張卡只能用其中一種。
- 商家搜尋的來源是 `research/search-{esun,plans,ubot-dbs,miles-ctbc}.json`，以 `cardId`＋`scheme`＋`label` 對應到優惠層。不要直接改 `index.html` 裡的 `search`，會被覆蓋。

## 修改優惠層

- **新增的層一律加在該卡清單的最後，不可插入中間或改變順序**：使用者的「已登錄」勾選以位置記錄，移動就會錯位。
- 改 `label`、新增或刪除層、改 `end` 時，同步修改對應的 search JSON，再執行 `npm run search:integrate`。search 的 `end` 不得晚於該層的 `end`。
- 主要欄位：
  - `rate`：現金寫總回饋率（如 `"6"`），哩程寫 `"10元/哩"`，權益寫 `"權益"`。基本與加碼的組成寫在 `sub`。
  - `cap`：上限與週期的文字；不知道就寫「上限待確認」。`capSpend` 是可刷金額，未知就不填，未知不等於無上限。
  - `capPeriod`：合法值見 `validate-data.cjs`。
  - `kind`：`regular` 或 `limited`；`audience`：`all` 或 `new`。
  - `condition`：登錄、資產、切換方案等必要條件。
  - `narrow`：只有特定情況才有的回饋，寫明範圍（如「限生日月」），避免被當成主要數字。
  - `source`、`checkedAt`、`verifiedFields`：官方連結、實際查證日、真正確認過的項目。
  - `suspendRanking: true`：有疑慮、暫不列入推薦的層。
- 續期前逐項核對回饋率、上限、門檻、登錄、通路與適用卡別，不可只改日期。
- 同時檢查卡片的 `valid`、`end`、`tags`、`tips` 是否需要跟著改。

## 改完必做

```bash
npm ci
npm test
npm run validate
TZ=America/New_York npm test
npx playwright install chromium webkit
npm run test:ui
```

- `validate` 必須 0 errors；warnings 要看過，不可為了消除警告而猜值。
- 新增或刪除優惠層後，測試裡的固定筆數（搜尋「項優惠中」與 `dataFreshness`）要依重新計算的結果更新。
- 版面測試不要寫死像素：CI 使用不同字型。
- 沒跑成的檢查要明說，不可當作通過。

## 發布

- 開工前先抓最新的 `main`。不要強制推送或改寫歷史，只提交這次改到的檔案。
- commit 使用 GitHub 的 noreply 信箱，不要用私人信箱。
- 上線後確認 `Dashboard checks` 與 Pages 部署都成功，並核對線上內容，再回報完成。Pages 沒更新時可以手動觸發重建。
- 回報時分開列出：改了什麼、官方尚未公告的、沒能驗證的。
