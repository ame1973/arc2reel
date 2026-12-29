# 疑難排解

[首頁](../README.zh-TW.md) · [English](troubleshooting.md) · **繁體中文**

請在專案根目錄執行指令。先以 `npm run check` 檢查範例，再用 `npm run check -- private/mytrip.json` 檢查自己的檔案。若只有後者失敗，請對照[行程格式參考](itinerary.zh-TW.md)。

## Studio

若 4173 已被占用，請改用其他連接埠，例如在 POSIX shell 執行 `PORT=4175 npm run studio`，再開啟終端機顯示的網址。請使用 `127.0.0.1`，不要改成 `localhost`。更新專案後請重啟伺服器並重新整理網頁，確保編輯器與渲染 API 的版本一致。

**播放器沒有顯示剛才的修改**：編輯行程後，請按「預覽影片」重新生成預覽。如需自動更新靜態畫面，選擇「單幀預覽」並勾選「自動更新」。請用「儲存 JSON」備份行程。

## 輸入與素材

| 症狀 | 檢查方法 |
| --- | --- |
| JSON 解析錯誤 | 使用雙引號，移除結尾逗號和註解。秒數請填數字，不要加引號。 |
| `Invalid mode` 或 `Unknown destination` | 使用 `flight`、`train`、`car`、`ferry` 或 `bicycle`。`to` 填 `places` 中的 ID，不是顯示名稱。 |
| `Line must match station pins` | 檢查是否經度在前、行進方向正確、兩端座標吻合。若有 `pin` 請以它為準。原路返回時須反轉頂點順序。 |
| `moveSeconds` 或 `holdSeconds` | 每段都要設定兩者，以 0.1 秒為單位，移動至少 0.1 秒，停留可填 0。 |
| 匯入 JSON 後找不到地圖 | JSON 只記錄檔名，不含圖片。請檢查檔名拼字、大小寫，以及 [Studio 或命令列使用的地圖目錄](itinerary.zh-TW.md#地圖)。 |
| 找不到 Sentinel-2 衛星圖 | 將對應的 PNG 複製到 `private/sentinel-2/`，或在 Studio 重新下載影像或移除圖層。 |
| 找不到旗幟 | 在 Studio 選擇國家／地區，或檢查 JSON 的 `flag` 是否填入正確的兩個小寫英文字母。 |
| `Invalid frame selection` (CLI) | 輸入介於 0 和總格數減一之間的整數。範例最後一格的編號為 599。 |
| 查無路線 | 確認端點位於道路、車站或碼頭附近。渡輪需要直達航線。可稍後再試、手動輸入或選「使用直線示意」。 |

## 預覽與渲染

- **瀏覽器下載或啟動失敗：**首次執行時確認網路連線，Linux 使用者請確認已安裝[系統相依套件](https://www.remotion.dev/docs/miscellaneous/linux-dependencies)。先用 `npm run preview -- examples/demo.json 75` 試跑一格，再渲染整部影片。
- **`WebGL lost context`：**關閉耗用大量記憶體的應用程式，改用內附貼圖測試，或降低自訂圖層的尺寸和數量。
- **`Renderer busy`：**等待現有預覽或渲染完成。若先前異常中斷，務必確認沒有工作正在執行後，才能移除殘留的 `.work/arctoreel/` 目錄。裡面可能包含行程副本。
- **文字被裁切或目的地不在畫面內：**縮短標籤、調整 `overview`，再預覽指定畫格。確認投影方式與範圍符合地圖影像。

## 編碼與驗證

在同一個終端機執行 `ffmpeg -version` 和 `ffprobe -version`。用 `ffmpeg -encoders` 確認有 `libx264` 和 `aac`，用 `ffmpeg -filters` 確認有 `anullsrc` 和 `blackframe`，再用 `ffmpeg -devices` 確認有 `lavfi`。

`render` 成功後，請在剪輯或上傳前以同一份 JSON 執行 `verify`。如果驗證失敗，先檢查 MP4 是否正確，以及不同的行程是否用了同一個檔名。音軌靜音是預期行為。若偵測到黑格，請用 `preview` 檢查相關場景和地圖素材。

回報問題時請提供版本、失敗的指令和能重現問題的最小虛構行程。先移除私人路徑、座標和可識別身分的資訊。詳見[貢獻指南](../CONTRIBUTING.zh-TW.md)。
