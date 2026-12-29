# 命令列

[首頁](../README.zh-TW.md) · [English](cli.md) · **繁體中文** · [行程格式](itinerary.zh-TW.md) · [疑難排解](troubleshooting.zh-TW.md)

依照[快速開始](../README.zh-TW.md#快速開始)安裝工具及套件，從含有 `package.json` 的專案根目錄執行指令。不必啟動 Studio。若從 Studio 匯出，請使用「儲存 JSON」產生的完整行程，不要用未完成的草稿。

首次渲染可能下載 Chrome Headless Shell。Linux 另需安裝 [Chromium 系統相依套件](https://www.remotion.dev/docs/miscellaneous/linux-dependencies)。請確認終端機可執行 `ffmpeg` 和 `ffprobe`，並[檢查編碼與濾鏡支援](troubleshooting.zh-TW.md#編碼與驗證)。

## 渲染範例

命令列將渲染與驗證分成兩步，兩次請指定同一份行程。若要輸出繁體中文，請將行程的 `language` 設為 `zh-TW`。

```sh
npm run render -- examples/world.json
npm run verify -- examples/world.json
```

省略檔名即可使用預設行程：

```sh
npm run check
npm run preview
npm run render
npm run verify
```

| 指令 | 結果 |
| --- | --- |
| `check` | 檢查 JSON 與素材，不渲染影片。預期為 **2 趟、7 個地點、9 個路段、600 格**。 |
| `preview` | 與 Studio 的影片預覽不同，命令列會輸出 `out/demo/frame-*.png` 靜態截圖。 |
| `render` | 寫入 `out/demo/demo.mp4` 和 `credits.txt`，MP4 註解也會包含署名。 |
| `verify` | 檢查編碼、尺寸、幀率、格數、時長、靜音軌和近乎全黑的畫格。排版和路線正確性仍需自行確認。 |

若要使用繁體中文行程，請執行：

```sh
npm run preview -- examples/demo.zh-TW.json 30 85 145 420 599
npm run render -- examples/demo.zh-TW.json
npm run verify -- examples/demo.zh-TW.json
```

## 製作自己的行程

把[搭機往返](../examples/round-trip.json)或[多語範例](../examples/demo.json)複製成 `private/mytrip.json`。修改 `places`、`overview` 和 `trips`。座標順序為**［經度，緯度］**。每趟以 `from` 指定出發地，不強制返回。請按素材來源更新 `credits`。

```sh
npm run check -- private/mytrip.json
npm run preview -- private/mytrip.json 15 75 100
npm run render -- private/mytrip.json
npm run verify -- private/mytrip.json
```

畫格編號從 0 開始，省略編號時會自動抽取代表畫面。影片若已移至其他位置，可執行 `npm run verify -- private/mytrip.json path/to/movie.mp4`。請使用不重複且不含空格的檔名，無論輸入檔在哪個目錄，結果都寫入 `out/mytrip/`，同名檔案會被覆寫。

若使用自備底圖或 Sentinel-2 影像，請確認[素材所在目錄](itinerary.zh-TW.md#地圖)。分享影片前請檢查中繼資料，並附上 `credits.txt` 中的相關署名。
