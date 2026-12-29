<p align="center"><img src="assets/logo.svg" width="86" height="86" alt="ArcToReel 地球與軌道標誌"></p>
<h1 align="center">ArcToReel</h1>
<p align="center">把旅行足跡畫在 3D 地球上，在自己的電腦製作旅程回顧影片。</p>

<p align="center">
  <a href="https://github.com/ame1973/arc2reel/actions/workflows/ci.yml"><img src="https://github.com/ame1973/arc2reel/actions/workflows/ci.yml/badge.svg" alt="CI 狀態"></a>
  <a href="https://nodejs.org/"><img src="https://img.shields.io/badge/Node.js-24%2B-08796b" alt="Node.js 24 或更新版本"></a>
  <a href="https://ffmpeg.org/"><img src="https://img.shields.io/badge/FFmpeg-H.264-08172d" alt="支援 H.264 的 FFmpeg"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/code-MIT-08796b" alt="程式碼採 MIT 授權"></a>
</p>

[English](README.md) · **繁體中文** · [快速開始](#快速開始) · [Studio](docs/studio.zh-TW.md) · [效果圖集](docs/gallery.zh-TW.md) · [版本下載](https://github.com/ame1973/arc2reel/releases)

## 預覽

![五趟旅行範例的影片畫面](docs/world-preview.zh-TW.jpg)

<p align="center">
  <img src="docs/world-preview.zh-TW.webp" width="324" alt="3D 地球動畫預覽">
</p>

[觀看 MP4](docs/world-preview.zh-TW.mp4) · [行程 JSON](examples/world.json)

[地球影像：NASA Earth Observatory](NOTICE.zh-TW.md)。Contains modified Copernicus Sentinel data 2025.

## 快速開始

下載並解壓縮[發行版原始碼 ZIP](https://github.com/ame1973/arc2reel/releases)，或複製儲存庫。安裝 **Node.js 24+**、npm、**FFmpeg** 和 **ffprobe**，在 `package.json` 所在目錄執行：

```sh
npm ci
npm run studio
```

保持終端機開啟，在同一台電腦前往 [Studio](http://127.0.0.1:4173/)。選「載入範例 → 搭機往返」，按「預覽影片」檢查七秒行程，再按「生成影片」輸出完整 MP4。

內附地圖不需要金鑰。行程在本機編輯與渲染，選用的[線上查詢](docs/itinerary.zh-TW.md#選用線上查詢)和[衛星影像下載](docs/itinerary.zh-TW.md#sentinel-2-衛星影像)會先請你確認。

## 使用指南

- [Studio 操作](docs/studio.zh-TW.md)：編輯地圖與時間軸、預覽路段、恢復草稿。
- [影片效果圖集](docs/gallery.zh-TW.md)：比較六種地球主題、鏡頭運動與旅行回顧。
- [命令列](docs/cli.zh-TW.md) · [行程 JSON 格式](docs/itinerary.zh-TW.md) · [疑難排解](docs/troubleshooting.zh-TW.md) · [參與開發](CONTRIBUTING.zh-TW.md)

原創程式碼和範例採 [MIT 授權](LICENSE)。分享影片前請檢查署名及[第三方授權](NOTICE.zh-TW.md)，包括 Remotion 的獨立授權。
