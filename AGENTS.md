# 臺科新生懶人包 — 專案規則

專案最高行為準則，AI 協作與人工開發皆須遵守。

## 語言

- UI、內容、文件一律繁體中文；例外為程式碼識別字、網址、無慣用譯名的專有名詞（NTUST、GPA、Moodle）
- 標點全形，數字與英文半形，CJK 與數字或英文交界加半形空白
- 程式碼註解一律英文、斷言句，只寫非顯而易見的限制與順序相依，不重述程式碼
- UI、內容、commit 訊息都不用 emoji

## Git

- 遵循 [Conventional Commits](https://www.conventionalcommits.org/)，格式 `type(Scope): description`，細節補在下方 bullet
- type：feat、fix、refactor、docs、test、chore、perf、ci。Scope 首字大寫為本專案慣例
- 訊息純英文，一個功能一個 commit，不加 Co-Authored-By 等 trailer
- PR 一律 target `dev`；開 PR 前先跑本機 code review，流程見 `.claude/skills/rookie`
- 全庫格式重排的 commit，hash 要補進 `.git-blame-ignore-revs`

## 設計

- 僅 white mode，桌面優先（≥1280px），320px 起不得溢出
- 圓角為核心語彙，tokens 見 `src/styles/tokens.css`
- 品牌色臺科深紅；分類色取北捷路線色（選課綠、生活藍、資訊橘、其他棕）
- 首頁不顯示 header 與 footer（`Base.astro` 的 `chrome`）
- 圖示一律 `public/icons/` 的 SVG 以 CSS mask 上色；描邊圖示取 svgrepo stroke-width 2、24×24，來源存 `docs/svg2/`
- 第三方素材授權記在 `NOTICE`

## 內容

- 文章 `src/content/articles/*.md`，檔名與 frontmatter 的 `slug` 一致
- 自訂語法規格 `docs/spec/SPEC.md`，serializer `src/plugins/remark-custom.mjs`，不自行擴充
- `docs/dump/` 只供比對主題，內容自己重寫
- 涵蓋狀態與源資料問題見 `docs/README.md`；待辦記於 `TODO.md`，補齊即刪
- 圖片自託管於 `public/images/<slug>/`，不熱鏈

## 系別選擇器

- 清單 `src/lib/depts.mjs`，`all` 永遠第一；新增系別只改這個檔，顯隱規則由 `Base.astro` 依 `DEPTS` 產生
- 選擇存 `localStorage.dept`；`<html data-dept>` 由 head 內 inline script 於繪製前設定
- `:::dept{for="csie"}` 渲染為 `data-dept-only`

## 行事曆

- 管線見 `.claude/skills/calendar-sync`，規則真相源為 `scripts/parse_ics.py` 的 docstring
- 正本 `docs/calendar/parsed/{學年}.json`，`Calendar.astro` 直接讀取最新三個學年，不另存副本
- 用語（正本、事件身分、自動複製事件、人工新增事件）見 `GLOSSARY.md`
- 須顯示 `meta.parsedAt`

## 銘謝頁（`/thanks/`）

- 貢獻者名單由 `src/lib/contributors.mjs` 於 build 時取得，不寫進 repo，只快取在 `node_modules/.astro/`；fetch 只能放這裡，不得寫回頁面 frontmatter
- API 失敗時先用快取，沒有快取才退化為說明文字，build 不中斷
- 頭像直連 `https://avatars.githubusercontent.com/<login>?s=160`，為自託管原則的唯一例外
- 原始團隊名單在 `src/data/credits.json`，信箱只列 `docs/dump/about.md` 已載明的那幾位；含 `mailto:` 的區塊必須包在 `<!--email_off-->` 內

## 測試

- `npm run check`：astro check
- `npm run lint`：ESLint、Stylelint、Prettier；`npm run format` 以 Prettier 重排。Markdown、`docs/`、`public/` 不經 Prettier，維持手排
- `uv run --locked ruff check .` 與 `uv run --locked ruff format --check .`：Python 的 lint 與格式，不含在 `npm run lint` 內
- `npm test`：Vitest，`src/plugins`、`src/lib` 覆蓋率不得低於 90%
- `uv run --locked pytest`：`scripts/parse_ics.py`、行事曆資料契約與 `.claude/skills/rookie/pr.py`；覆蓋率只量 `parse_ics`，不得低於 90%
- `npm run check:dist`：檢查 `dist` 的 CSP hash、站內連結與錨點，並跑 html-validate；先 `npm run build`
- `npm run test:e2e`：Playwright 對 `dist` 跑 axe 與互動測試；先 `npm run build`，第一次跑前先 `npx playwright install`（Linux 加 `--with-deps`）
- 視覺基準圖只在 CI 用的 Linux 容器產生：本機跑 `npm run test:visual:update`（需 Docker），或手動觸發 CI 並勾選 `update-visual`，再下載 artifact
- 首頁暫不在 Lighthouse 範圍內，交通頁的效能分數只警告不擋，原因見 `TODO.md`
- 外部連結不在 PR 的 CI 內：`.github/workflows/links.yml` 每週檢查文章並開 issue，略過的網域記在 `lychee.toml`

## 工作流程

- 執行期依賴先討論再加，優先原生平台能力
- 版本相關決策先以 context7 驗證
- 改 `astro.config.mjs`、`src/plugins/` 或 `src/content.config.ts` 後：停 dev server → `rm -rf .astro node_modules/.astro node_modules/.vite` → 重啟
- client script 的初始化一律掛 `astro:page-load`；跨頁共用的放 `src/scripts/*.ts`，由 `Base.astro` 匯入
- persist 元素用 `dataset.bound` 防重複綁定
- document 層級監聽器在模組頂層註冊一次，handler 內以 id 取當前元素
- `transition:persist` 的元素不得再加 `transition:name`，其 `view-transition-name` 寫在 CSS class 上
- `scroll-behavior` 不掛在 `html` 上，只在同頁錨點點擊時短暫掛 `.scroll-smooth`
