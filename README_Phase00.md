# Commute English · Phase 00 驗證與第一週試用

教材與語音改由 Claude 在雲端製作，你的 Windows 電腦不需要安裝任何東西。這一包只剩 iPhone 端要做的事：

- 確認 iPhone 主畫面 App 能在**鎖屏＋飛航模式**下連續播放
- 鎖屏控制、耳機按鍵、來電中斷後續播
- 主動堂需要的**離線錄音**
- FSRS 複習排程能在 iPhone 上執行
- 匯入每週課程包、記錄當天學了幾分鐘

```
ce-phase00/
├─ iphone-pwa/           iPhone 驗證 App（放上 GitHub Pages）
├─ README.md             本說明
└─ Phase00_驗證紀錄表.md   結果回填表
```

---

## 第一部分：把 App 放上網（約 15 分鐘，一次性，只用瀏覽器）

iPhone 要「加入主畫面」，網頁必須是 https。最簡單的免費做法是 GitHub Pages：

1. 登入 GitHub，建立新的 repository，名稱例如 `ce-phase00`，設為 **Public**（這個 App 不含任何個人資料，學習紀錄只存在你的 iPhone）。
2. 在 repository 頁面按 **Add file → Upload files**，把 `iphone-pwa` **資料夾裡面的所有東西**（含 `.nojekyll`、`audio`、`icons`、`vendor`）拖進去，按 Commit。`audio/test-30min.mp3` 約 14 MB，要等一下。
3. 進 **Settings → Pages**，Source 選 `Deploy from a branch`，Branch 選 `main`、資料夾 `/ (root)`，按 Save。
4. 約 1～2 分鐘後，網址是 `https://你的帳號.github.io/ce-phase00/`。

> 也可以把 repository 名稱給 Claude，由 Claude 推上去。

---

## 第二部分：iPhone 測試（T0～T7）

1. 用 **Safari** 開網址 → 分享 → **加入主畫面**。之後一律從主畫面圖示開啟。第一次開啟後關掉再開一次，讓離線功能生效。
2. 依畫面上 T0～T7 測試，每項按「通過／部分／失敗」並寫備註。
3. 完成後按 **匯出結果（JSON）**，傳回給 Claude 分析。

| 編號 | 測什麼 | 通過標準 |
|---|---|---|
| T0 | 環境 | 主畫面模式「是」、離線殼層「已啟用」 |
| T1 | 飛航＋鎖屏連續播放 | 鎖屏 ≥ 10 分鐘（理想 30 分鐘），「鎖屏檢查」顯示**連續播放 ✔** |
| T2 | 鎖屏控制、耳機按鍵 | 鎖屏的播放／暫停可用；前後跳轉或上下段至少一組可用 |
| T3 | 中斷與續播 | 來電後一鍵可續播；App 被滑掉後續播位置誤差 ≤ 15 秒 |
| T4 | 匯入課程 | 課程包的 MP3 可一次匯入多堂，鎖屏可播完，「已聽幾分」有累計 |
| T5 | 離線錄音 | 飛航模式可錄、可回放，重開 App 後錄音仍在 |
| T6 | FSRS | 無錯誤，耗時 < 500 ms，可讀回 |
| T7 | 資料保存 | 3～7 天沒開 App 後，音檔與錄音仍在 |

T1 最重要，建議分別用有線／藍牙耳機、鎖屏 10 分鐘與 30 分鐘各測一次。

---

## 第三部分：第一週課程怎麼用

1. 下載 Claude 給你的課程包 ZIP，在 iPhone「檔案」App 點一下解壓縮。
2. 打開驗證 App → T4 → 選擇檔案 → 一次選取 10 個 MP3。
3. 通勤時在 T4 清單按「播放」，或在 T1 選單選該堂。可以一天上多堂；畫面上方顯示「今天已學幾分鐘」。
4. 課程包裡的 `講義.html` 可在 iPhone 上離線打開，有全文、翻譯、詞塊與測驗，供主動堂使用。
5. 一週後按「匯出結果（JSON）」，連同反思（哪些詞用得到、哪篇太難、下週想練什麼）傳給 Claude，製作下一週。

---

## 已知限制

- 驗證 App 是 Phase 00 工具，不是正式 App；FSRS 評分、測驗作答、Dashboard 會在 Phase 01 之後加入。
- 測試音檔是合成提示音（每 10 秒一聲短嗶、每分鐘三聲高音代表一個章節），用來測穩定度；真人語音請用課程 MP3 測。
- FSRS 使用開源套件 ts-fsrs（MIT 授權），授權檔在 `iphone-pwa/vendor/`。
