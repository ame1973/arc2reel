# 參與 ArcToReel 開發

[首頁](README.zh-TW.md) · [English](CONTRIBUTING.md) · **繁體中文**

## 建立環境與檢查修改

使用 Node.js 24 或更新版本，在專案根目錄執行：

```sh
npm ci
npm run validate
```

`validate` 會執行 [ESLint](eslint.config.mjs)、Node.js 測試，並用本機素材檢查三份範例行程，不會下載瀏覽器或渲染影片。可以單獨執行 `npm run lint` 或 `npm test` 來定位問題。`npm run check -- path/to/trip.json` 只檢查單份行程，不檢查程式碼風格。

每次推送或提出合併請求時，[GitHub Actions](.github/workflows/ci.yml) 都會在 Node.js 24 和 26 執行 `validate`。若也要在 Node.js 24 渲染及驗證兩個範例，請選擇 **Actions → CI → Run workflow**。手動工作只使用內附行程，不會發布 MP4。

修改鏡頭、文字或渲染流程時，請先按照[渲染環境說明](README.zh-TW.md)完成設定，再執行：

```sh
npm run preview
npm run render
npm run verify
```

請查看封面、每種交通方式至少一格、抵達畫面及最後一格。檢查文字是否被裁切、路線端點是否吻合、鏡頭是否意外跳動。請在合併請求中列出已檢查的畫格編號。

### 更新 README 預覽圖與影片

完成上方英文示範影片後，渲染中文版並產生兩套預覽。`preview:docs` 會將完整影片重新編碼成適合網頁播放的版本、驗證輸出，並擷取第 30、85、145、420 格。腳本也會使用 FFmpeg 的 `libwebp_anim` 編碼器產生動態預覽，供移除影片播放器的 Markdown 閱讀器使用。提交前請檢查六個 `docs/demo-preview*` 檔案。若時間分配有變，請更新 [demo-previews.mjs](scripts/demo-previews.mjs) 的選格設定。

```sh
npm run render -- examples/demo.zh-TW.json
npm run verify -- examples/demo.zh-TW.json
npm run preview:docs
```

## 發布版本

1. 準備好版本後，用 `npm version 0.1.0 --no-git-tag-version` 同步更新 `package.json` 與 `package-lock.json`（請換成實際版本）。執行 `npm run validate`，檢查並提交預定發布的修改。建議在儲存庫規則中限制誰可建立 `v*` 標籤。
2. 在已審查的提交上建立對應標籤，例如 `git tag -a v0.1.0 -m "ArcToReel v0.1.0"`。確認要公開後，才用 `git push <remote> v0.1.0` 推送該標籤，將 `<remote>` 換成 GitHub 遠端名稱。
3. 新標籤會觸發 [CI](.github/workflows/ci.yml)。版本核對、Node.js 24／26 驗證、英中影片渲染和驗收均通過後，才會建立 GitHub Release，自動產生發行說明，並附上原始碼 ZIP 和 `SHA256SUMS`。下載兩份檔案後，可用 `sha256sum -c SHA256SUMS` 驗證。

`v0.1.0-alpha.1`、`v0.1.0-beta.1`、`v0.1.0-rc.1` 等測試版會標記為預發行，不取代最新正式版。一般分支推送、合併請求和手動執行不發布版本。只有發版工作有寫入權限；此流程不會發布至 npm。

## 程式碼結構

| 檔案 | 職責 |
| --- | --- |
| [Studio](studio/)、[本機伺服器](scripts/studio.mjs)、[查詢](scripts/lookup.mjs) | 行程編輯、影片工作和逐次確認的選用線上查詢。測試必須模擬查詢，勿傳送真實行程。 |
| [plan.mjs](src/plan.mjs)、[測試](tests/) | 驗證輸入，計算各段起訖畫格、里程及次數。規劃邏輯不應依賴瀏覽器或檔案系統 API。 |
| [run.mjs](scripts/run.mjs)、[verify.mjs](scripts/verify.mjs) | 檢查素材、準備暫存輸入、渲染畫格、編碼與驗證影片。 |
| [trips.mjs](src/trips.mjs)、[Main.jsx](src/Main.jsx) | 讀取暫存 JSON 並註冊 Remotion 影片組合。暫存輸入由 `preview` 或 `render` 建立。 |
| [scene.jsx](src/scene.jsx)、[ground-path.jsx](src/ground-path.jsx) | 路徑插值、跟隨交通工具，以及以共同站點為錨點的鏡頭轉場。 |
| [Globe.jsx](src/Globe.jsx)、[Graphics.jsx](src/Graphics.jsx) | 繪製 WebGL 地球與 React/SVG 疊加圖形。 |
| [bake.cjs](scripts/bake.cjs) | 選用，用來重製全球貼圖。 |

## 程式碼與文件規範

- 使用 UTF-8、LF 換行、兩個空格縮排，檔案末尾保留換行。JavaScript 使用單引號，省略非必要分號。編輯器可讀取 [EditorConfig](.editorconfig) 和 [Prettier 設定](.prettierrc.json)。Prettier 為選用工具，不是已安裝的相依套件。
- 函式與變數採用 `camelCase`，React 元件採用 `PascalCase`。優先使用 `const` 和能說明用途的名稱。ES 模組用 `.mjs`，瀏覽器場景用 `.jsx`，CommonJS 腳本用 `.cjs`。
- 動畫由畫格編號和行程決定，不依賴系統時間，以便重現結果。座標維持 `[經度, 緯度]` 順序。時間變數名稱標明單位，幀率使用規劃模組匯出的 `fps`。
- 修正錯誤或處理邊界情況時請補上回歸測試，使用簡短的虛構路線。同步維護英文 `.md` 與繁中 `.zh-TW.md` 的連結、指令和範例。保留第三方授權原文。

## 提交前

每次修改聚焦一個問題，說明原因、預期行為和已執行的檢查。回報錯誤時附上作業系統、Node.js 與 FFmpeg 版本、指令、錯誤訊息和最小範例。先從日誌和截圖移除個人資訊。

提交前執行 `git status --short` 與 `git diff --cached`。請勿提交真實旅行紀錄、GPS 軌跡、私人影像、`.work/`、`out/` 或個人影片。只有 `docs/` 下兩支公開示範影片可以 MP4 格式提交。新增素材時，請在中英文[授權說明](NOTICE.zh-TW.md)中註明來源及散布條件，並視需要更新範例署名。
