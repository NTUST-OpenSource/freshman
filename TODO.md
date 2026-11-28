# TODO

- [ ] en-us：全站英文版
- [ ] dark mode：目前僅 white mode
- [ ] 更多系別：現有 `all`、`csie`，其餘系所英文代號待補（清單在 `src/lib/depts.mjs`）
- [ ] contribute 頁面：貢獻流程與聯絡方式待補完
- [ ] 首頁效能：進場動畫都從 `opacity: 0` 開始，Chrome 量不到 FCP；改成可見後，日曆初始化隱藏月份又造成 CLS 0.38。兩項修好後把 `http://localhost/` 加回 `lighthouserc.json`
- [ ] 交通頁效能：CI 的模擬手機上 LCP 3.6～6.1 秒、TBT 約 550ms。內文進場動畫延後了第一次繪製，mermaid 又在主執行緒渲染。修好後把 `lighthouserc.json` 裡這頁的 performance 從 `warn` 改回 `error`
