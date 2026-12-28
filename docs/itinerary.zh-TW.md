# 行程格式參考

[首頁](../README.zh-TW.md) · [English](itinerary.md) · **繁體中文**

可以從[搭機往返](../examples/round-trip.json)或完整的[繁體中文](../examples/demo.zh-TW.json)與[英文](../examples/demo.json)範例開始。請用 UTF-8 儲存 JSON，不要加入註解或結尾逗號。修改後執行 `npm run check -- private/mytrip.json`。錯誤訊息中的 `trips[0].legs[2]` 表示第一趟的第三個路段。

## 地點和地區

**地點**是路線端點，可以是建築物、景點、碼頭或城鎮。`places` 的鍵是固定 ID，例如 `"station": {"name":"中央車站","flag":"fr","coordinates":[2.35,48.86]}`。變更顯示名稱不會改變 ID。`trip.from` 和 `leg.to` 都填 ID，不填顯示名稱。

- 座標採用**［經度，緯度］**，單位為度，範圍分別為 −180 至 180、−90 至 90。選填的 `pin` 可改變相鄰路段的動畫端點，包含航線；里程仍以 `coordinates` 計算。
- 在 Studio 按名稱和旗幟選擇國家／地區。JSON 使用兩個小寫英文字母，在 `node_modules/flag-icons/flags/4x3/` 中須有對應的 SVG。
- **地區**用於統計旅程次數。每趟首次抵達時，依目的地的旗幟計入一次。跨國旅程可用 `trip.region` 指定途中其他目的地的旗幟，不含出發站。畫面最多容納三個不同地區，不必另建地區清單。

## 旅程與路段

`trips` 是依播放順序排列的非空陣列。每趟需要 `title`、`dates`（建議 `MM.DD – MM.DD`）、`color`（例如 `#51eac8`）以及至少一個 `legs` 路段。每趟都用 `from` 指定自己的出發地 ID，兩趟之間不會自動補上路段。下一段從上一站啟程。若要往返，請將出發地 ID 填入最後一站的 `to`。相鄰站點不可相同。

| 路段欄位 | 說明 |
| --- | --- |
| `to`、`mode` | 目的地 ID，交通方式為 `flight`、`train`、`car`、`ferry`、`bicycle` 其中一種。 |
| `moveSeconds`、`holdSeconds` | 必填的移動和停留時間，分別至少為 0.1 秒和 0 秒。 |
| `title`、`note` | 選填。取代旅程標題或加上簡短備註。 |
| `arc` | 飛行弧高係數，不可為負，預設 `0.15`。航線在本機沿大圓計算。 |
| `line` | 非飛機路段必填。使用 GeoJSON `LineString` 幾何物件，不是 Feature。依行進順序填入至少兩個不同座標，兩端與對應 `pin` 或 `coordinates` 的距離須小於 20 公尺。 |
| `layer` | 選填。對應 `maps.layers` 中的近景圖層。 |

**汽車 → 渡輪 → 汽車**要建立三個獨立路段，請先把兩座碼頭加入地點。以下簡例可替換任一示範行程裡長崎到熊本的三段路線。直線只示範格式，不能用於導航。

```json
[
  {
    "to": "ShimabaraPort", "mode": "car", "moveSeconds": 1.0, "holdSeconds": 0.2,
    "line": { "type": "LineString", "coordinates": [[129.8737, 32.7503], [130.375, 32.744]] }
  },
  {
    "to": "KumamotoPort", "mode": "ferry", "moveSeconds": 1.0, "holdSeconds": 0.2,
    "line": { "type": "LineString", "coordinates": [[130.375, 32.744], [130.586, 32.761]] }
  },
  {
    "to": "Kumamoto", "mode": "car", "moveSeconds": 0.7, "holdSeconds": 0.5,
    "line": { "type": "LineString", "coordinates": [[130.586, 32.761], [130.7079, 32.8031]] }
  }
]
```

## 選用線上查詢

Studio 每次查詢前都會要求確認。「查詢經緯度」會將地名和語言送至 [Nominatim](https://operations.osmfoundation.org/policies/nominatim/)，選定候選地址後才會套用座標和旗幟。若使用自訂服務，請在啟動前將 `NOMINATIM_URL` 設成搜尋端點。請勿傳送私人地址。

在路段的「細節 → 自動計算路線」中，汽車、自行車和火車會將兩端座標送至 [BRouter](https://brouter.de/)。渡輪透過 [Overpass](https://wiki.openstreetmap.org/wiki/Overpass_API) 搜尋起點附近的航線，再於本機比對終點。只支援已標記為單一路徑，且兩端碼頭分別距指定端點不超過 3 公里的航線。不提供班次或導航資訊。

計算成功才會取代原有路線，失敗時保留原值。請檢查結果，必要時手動修改座標陣列，或選「使用直線示意」離線繪製。套用查詢結果會將 OpenStreetMap 署名加入 `credits`，詳見[授權說明](../NOTICE.zh-TW.md)。

## 影片設定與時間

| 欄位 | 說明 |
| --- | --- |
| `language` | 單選 `en`（預設）、`zh-TW`、`zh-CN`、`ja`、`es`、`fr`，控制字幕、計數器和 MP4 標題。 |
| `year`、`overview` | 正整數年份與片頭片尾的鏡頭中心座標。結尾文字使用次年。 |
| `intro`、`outro` | 片頭至少 1.0 秒，片尾至少 1.3 秒。 |
| `fps`、`aspectRatio` | 30（預設）或 60；`9:16`（1080×1920，預設）、`4:5`（1080×1350）、`1:1`（1080×1080）、`16:9`（1920×1080）。 |
| `showPreviousRoute` | `true` 淡化顯示同一趟旅程的上一段路徑，預設 `false`。片頭片尾一律顯示全部路線。 |
| `maps`、`credits` | 本機地圖設定，以及不可空白的素材署名。 |

地點 `name`、旅程和路段 `title` 及路段 `note` 可填共用文字或翻譯物件，例如 `{"en":"Spring","zh-TW":"春日","ja":"春"}`。物件必須有 `en` 作為備用。Studio 會編輯物件中所選語言的文字，不會自動翻譯自訂內容。遇到缺字時請安裝本機備用字型，例如 Noto Sans CJK SC 或 JP。

秒數使用數字，以 0.1 秒為單位。**總長＝片頭＋每段移動＋每次停留＋片尾**。[round-trip.json](../examples/round-trip.json) 為 2 + 2 × (1 + 0.5) + 2 = 7 秒，30 fps 時共 210 格。不必另設總長，Studio 預覽影片固定為 20 fps，寬高均為原來的 40%，各段移動與停留時間不變。

[行程規劃程式](../src/plan.mjs)以 Haversine 公式計算地點之間的大圓距離，地球半徑採 6,371.0088 公里。繞路不增加里程，增加中途站則可能改變里程。地點數按目的地 ID 去重，返回該趟出發地不計入，但它仍可算作另一趟的目的地。

## 地圖

內附的 `earth.jpg` 是 4096 × 2048 全球圖，`korea.jpg` 是 1920 × 2160 區域裁切圖，三份範例都能直接使用。若行程位於 `private/mytrip.json`，只要 **`private/maps/` 存在，便完全取代 `assets/` 的地圖搜尋位置**。請將用到的所有地圖都放在這裡，包括仍需使用的內附地圖。字型與旗幟的位置不變。

使用北向上的經緯度等距圓柱投影。Web Mercator 或 UTM 影像請先重新投影。使用相對路徑，各層目錄和檔名只用英文字母、數字、`_` 或 `-`，副檔名為小寫 `.jpg`、`.png` 或 `.webp`。

- `base`：寬高比 2:1 的全球圖，最大 16384 × 8192。
- `detail`：含 `file` 和 `bounds` 的物件。範圍依**［西、南、東、北］**排列，西小於東、南小於北，不可跨越國際換日線。
- `layers`：選填。每個圖層名稱對應一至三個與 `detail` 格式相同的物件，由粗至細排列，可帶透明邊界。區域圖和近鏡圖的長邊最多 8192 像素。

路段若設定 `"layer": "seoul"`，可使用以下 `maps` 值（需自備符合指定範圍的 `seoul.png`）：

```json
{
  "base": "earth.jpg",
  "detail": { "file": "korea.jpg", "bounds": [124, 32, 132, 41] },
  "layers": {
    "seoul": [{ "file": "seoul.png", "bounds": [126.7, 37.4, 127.3, 37.8] }]
  }
}
```

### 選用：重製全球貼圖

將 [10 月全球原圖](../NOTICE.zh-TW.md)下載為 `october.jpg`。以下步驟需要較多記憶體，會在目前目錄輸出一張 16384 × 8192 JPEG，並不會修改內附地圖。請將成品移至所選的地圖目錄，再將 `base` 指向它。

```sh
npm run bake -- october.jpg earth.jpg
```

[製圖腳本](../scripts/bake.cjs)將亮度和飽和度各乘 0.88，以 20% 不透明度疊加 world-atlas 50m 白色國界，經度跳動超過 180° 時斷開線段。
