# 逐字稿智慧切割器 · Transcript Splitter

> 一個支援多格式逐字稿上傳、AI 智慧主題切割、結構化摘要生成、非同步處理及歷史記錄儲存的線上工具。  
> An online tool supporting multi-format transcript upload, AI-powered topic segmentation, structured summary generation, async processing, and history storage.

---

## ✨ 功能特色 · Features

| 功能 | 說明 |
|------|------|
| 📄 **多格式上傳** | 支援 `.txt`、`.docx`、`.pdf`，最大 200MB |
| ✂️ **AI 智慧主題切割** | 滑動窗口 TF-IDF 餘弦相似度 + Z-score 話題漂移偵測，自動識別主題邊界 |
| 📋 **結構化摘要生成** | 每段自動產出 headline、重點條列、決議事項、關鍵詞 |
| ⚡ **非同步處理** | 背景佇列處理，前端輪詢進度，可離開頁面等待完成 |
| 📚 **歷史記錄** | 所有任務一覽，支援再次查閱與下載 |
| 🌏 **多語言翻譯** | 一鍵翻譯段落摘要，支援繁中、English、日本語、한국어、Español、Bahasa Melayu、Tiếng Việt、Bahasa Indonesia、Français |
| 🎬 **摘要動畫簡報** | 全螢幕卡片動畫，支援鍵盤導航與自動播放 |
| ⬇️ **結果下載** | 支援 `.json` 與 `.txt` 格式匯出 |

---

## 🛠 技術棧 · Tech Stack

### Frontend
- **React 19** + **TypeScript** — 前端框架
- **Vite 7** — 開發伺服器與打包工具
- **Tailwind CSS 4** + **shadcn/ui** — UI 元件庫
- **Framer Motion** — 動畫效果
- **tRPC** + **TanStack Query** — 型別安全的 API 通訊
- **Wouter** — 客戶端路由

### Backend
- **Node.js** + **Express** — HTTP 伺服器
- **tRPC** — 型別安全 RPC 層
- **Drizzle ORM** + **mysql2**（Node.js 驅動）— 資料庫存取
- **Multer** — 文件上傳
- **mammoth** — `.docx` 解析
- **pdf-parse** — `.pdf` 解析
- **AWS S3** — 原始文件與段落內容儲存
- **Manus AI (LLM)** — 主題命名、摘要生成、多語言翻譯

### 工具鏈
- **pnpm** — 套件管理
- **Vitest** — 單元測試
- **Drizzle Kit** — 資料庫 Schema 遷移
- **Prettier** — 程式碼格式化

---

## 🚀 快速開始 · Getting Started

### 系統需求

- Node.js ≥ 20
- pnpm ≥ 10
- MySQL 8.0+（本地或雲端）
- AWS S3 儲存桶（用於文件儲存）
- Manus AI API 金鑰

### 安裝依賴

```bash
pnpm install
```

### 環境變數

在根目錄建立 `.env` 檔案，填入以下設定：

```env
# 資料庫
DATABASE_URL=mysql://user:password@localhost:3306/transcript_splitter

# AWS S3
AWS_ACCESS_KEY_ID=your_access_key
AWS_SECRET_ACCESS_KEY=your_secret_key
AWS_REGION=ap-northeast-1
S3_BUCKET_NAME=your-bucket-name

# Manus AI
MANUS_API_KEY=your_manus_api_key
```

### 執行資料庫遷移

```bash
pnpm db:push
```

### 啟動開發伺服器

```bash
pnpm dev
```

開啟瀏覽器前往 [http://localhost:5173](http://localhost:5173)

### 建置與正式環境啟動

```bash
# 建置
pnpm build

# 啟動正式環境
pnpm start
```

---

## 📖 使用說明 · Usage Guide

### 1. 登入

使用 Manus OAuth 登入帳號。

### 2. 上傳逐字稿

前往「上傳」頁面，拖曳或選擇 `.txt`、`.docx`、`.pdf` 文件（最大 200MB）。

### 3. 設定主題（選填）

可手動輸入會議議程或主題關鍵詞（每行一個），有助提升 AI 切割精準度。若不填寫，AI 將全自動分析。

### 4. 等待 AI 處理

上傳後系統自動進入非同步處理佇列，頁面顯示即時進度。通常在 10 分鐘內完成，可離開頁面等待通知。

### 5. 查看結果

處理完成後，結果頁面顯示：
- 所有切割段落及對應主題標題
- 每段結構化摘要（headline、重點、決議、關鍵詞）
- 估算說話時長（以 150 字/分鐘為基準）

### 6. 多語言翻譯

在結果頁面選擇目標語言，點擊「翻譯全部」或對單段翻譯，支援 9 種語言，翻譯結果自動快取。

### 7. 摘要動畫簡報

點擊「播放摘要動畫」進入全螢幕卡片動畫模式：
- `←` / `→` 鍵切換段落
- `空白鍵` 播放 / 暫停自動播放
- 可設定每段停留時間

### 8. 下載結果

支援下載為 `.json`（含完整元數據）或 `.txt`（純文字摘要）格式。

---

## 🗂 檔案結構 · File Structure

```
transcript_splitter/
├── client/                   # 前端 React 應用
│   ├── src/
│   │   ├── pages/            # 頁面元件
│   │   │   ├── Home.tsx          # 首頁 Landing Page
│   │   │   ├── Upload.tsx        # 文件上傳頁面
│   │   │   ├── JobStatus.tsx     # 處理進度頁面
│   │   │   ├── JobResult.tsx     # 結果展示頁面
│   │   │   ├── History.tsx       # 歷史記錄頁面
│   │   │   └── SummaryPresentation.tsx  # 摘要動畫簡報
│   │   ├── components/       # 共用 UI 元件
│   │   └── lib/              # 工具函式
│   └── index.html
├── server/                   # 後端 Express + tRPC
│   ├── _core/                # Manus 平台核心模組
│   ├── aiProcessor.ts        # AI 主題切割與摘要生成
│   ├── fileParser.ts         # 多格式文件解析 (.txt/.docx/.pdf)
│   ├── jobProcessor.ts       # 非同步任務佇列
│   ├── translator.ts         # 多語言翻譯模組
│   ├── routers.ts            # tRPC 路由與 REST API
│   ├── storage.ts            # AWS S3 文件儲存
│   └── db.ts                 # 資料庫連線
├── shared/                   # 前後端共用型別
│   ├── types.ts
│   └── const.ts
├── drizzle/                  # 資料庫 Schema 與遷移腳本
│   ├── schema.ts             # 資料表定義 (users, jobs, job_segments, segment_translations)
│   └── migrations/
├── package.json
├── tsconfig.json
└── vite.config.ts
```

---

## 🧪 測試 · Testing

```bash
pnpm test
```

測試涵蓋：逐字稿切割邏輯、結構化摘要解析、多語言翻譯快取、動畫簡報元件等。

---

## 📄 授權 · License

MIT © [jokersosmart](https://github.com/jokersosmart)

---

> Built with [Manus](https://manus.im) 🤖
