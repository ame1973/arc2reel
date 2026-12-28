# 參與 ArcToReel 開發

[首頁](README.zh-TW.md) · [English](CONTRIBUTING.md) · **繁體中文**

## 提出 Issue

先搜尋[現有的 Issue](https://github.com/ame1973/arc2reel/issues)。如果已有人回報相同問題，請直接在該討論中補充資訊。否則，請[建立新 Issue](https://github.com/ame1973/arc2reel/issues/new)，用標題簡述問題或建議。

- **回報錯誤**：列出在 Studio 的操作步驟或執行的指令，說明預期結果與實際結果。請附上錯誤訊息、作業系統，以及相關的瀏覽器、Node.js 或 FFmpeg 版本。如果能用[範例行程](examples/demo.zh-TW.json)重現問題，請註明修改了哪些設定。
- **建議新功能**：說明想完成的事、目前遇到的困難，以及你會如何使用這項功能。
- **改善文件**：附上說明不清楚的段落連結，並提供修改建議或範例。

Issue 和 Pull Request 都是公開的。請使用虛構行程，並在分享前移除檔案、日誌和截圖中的個人資料、私人座標與憑證。

## 提交 Pull Request（PR）

1. Fork 儲存庫，從 `dev` 建立新分支。如果修改範圍較大，建議先在 Issue 討論做法。
2. 每個 PR 聚焦一項修改。修正錯誤時請補上回歸測試；修改文件時請同步更新英文與繁體中文版。
3. 使用 Node.js 24 或更新版本，在專案根目錄執行以下檢查：

   ```sh
   npm ci
   npm run validate
   ```

4. 將分支推送到自己的 Fork，然後[建立 PR](https://github.com/ame1973/arc2reel/compare)，將目標分支設為 `dev`。請連結相關 Issue，說明修改內容與已執行的檢查。若修改會影響畫面，請附上截圖或標明範例影片中受影響的時間點。
