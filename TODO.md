# TODO

- [ ] en-us：全站英文版
- [ ] dark mode：目前僅 white mode
- [ ] 更多系別：現有 `all`、`csie`，其餘系所英文代號待補（清單在 `src/lib/depts.mjs`）
- [ ] contribute 頁面：貢獻流程與聯絡方式待補完
- [ ] 首頁效能：進場動畫都從 `opacity: 0` 開始，Chrome 量不到 FCP；改成可見後，日曆初始化隱藏月份又造成 CLS 0.38。兩項修好後把 `http://localhost/` 加回 `lighthouserc.json`
- [ ] 交通頁效能：CI 的模擬手機上 LCP 3.6～6.1 秒、TBT 約 550ms。內文進場動畫延後了第一次繪製，mermaid 又在主執行緒渲染。修好後把 `lighthouserc.json` 裡這頁的 performance 從 `warn` 改回 `error`
- [ ] 程式碼反白行配色：目前對比不足，`tests/e2e/pages.spec.ts` 的 axe 檢查暫時排除 `.highlighted`，配色定案後移除
- [ ] 文章圖片尺寸：`src/plugins/rehype-post.mjs` 只讀得出 webp 與 png 的寬高，其他格式不會標 `width`、`height`，載入時版面會跳動
- [ ] 行事曆範圍：各學年的 `meta.calendarEnd` 寫法不一，110、114、115 是隔月 1 號，111、113 是 7 月 31 日，112 是 8 月 30 日；由 `scripts/parse_ics.py` 統一成隔月 1 號後，`Calendar.astro` 的 `monthAfterEnd` 就能拿掉
