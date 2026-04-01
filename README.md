# 逐字稿智慧切割器

一個以 AI 驅動的全端 Web 應用，能將會議記錄、線上課程、商業談判等各類逐字稿，自動按主題智慧切割成段落，並生成結構化摘要與多語言翻譯。

---

## 功能特色

### 核心功能
- **支援多種格式上傳**：`.txt`、`.docx`（Word）、`.pdf`，單檔最大 200 MB
- **AI 主題智慧切割**：結合 TF-IDF 餘弦相似度、滑動窗口語義分析、Z-score 話題漂移偵測，自動找出主題邊界
- **結構標記識別**：自動偵測章節標題（`# 標題`、`Day N`、`第N章`…）作為強制切割點
- **段落長度控管**：每段說話時長不超過 30 分鐘（約 6,400 字），過短段落自動合併
- **AI 命名 & 摘要**：每段由 LLM 自動命名並生成結構化摘要（headline、keyPoints、decisions、keywords）

### 摘要動畫簡報
- 全螢幕卡片動畫展示各段摘要
- 關鍵詞逐一浮現（stagger effect）、重點條列逐行淡入、決議事項打勾動畫
- 支援鍵盤導航（`←` `→` 切換段落，`空白鍵` 播放 / 暫停）
- 自動播放模式（可設定每段停留時間）

### 多語言翻譯
支援 9 種語言，翻譯結果自動快取：

| 代碼 | 語言 |
|------|------|
| `zh-TW` | 繁體中文 |
| `en` | English |
| `ja` | 日本語 |
| `ko` | 한국어 |
| `es` | Español |
| `ms` | Bahasa Melayu |
| `vi` | Tiếng Việt |
| `id` | Bahasa Indonesia |
| `fr` | Français |

### 其他
- 使用者認證（登入 / 登出）
- 歷史記錄頁面（查看所有處理任務）
- 結果下載（`.txt` / `.json` 格式）
- 即時處理進度輪詢

---

## 技術架構

### 前端
- **框架**：React 19 + TypeScript
- **路由**：Wouter
- **UI**：Tailwind CSS v4 + Radix UI + shadcn/ui
- **動畫**：Framer Motion
- **狀態 / 資料**：TanStack Query + tRPC
- **建置**：Vite

### 後端
- **執行環境**：Node.js + Express
- **API**：tRPC（type-safe RPC）+ REST（檔案上傳 / 下載）
- **資料庫**：MySQL + Drizzle ORM
- **雲端儲存**：AWS S3
- **AI**：LLM API（透過內部 `invokeLLM` 介面）

### 資料庫 Schema
| 表名 | 說明 |
|------|------|
| `users` | 使用者帳號 |
| `jobs` | 逐字稿處理任務 |
| `job_segments` | 切割後的段落（含摘要、行號、字數、估算時長） |
| `segment_translations` | 翻譯快取（含結構化摘要翻譯） |

---

## 快速開始

### 環境需求
- Node.js 20+
- pnpm 10+
- MySQL 8+
- AWS S3 Bucket（或相容服務）

### 安裝

```bash
pnpm install
```

### 環境變數

請在專案根目錄建立 `.env` 檔案（參考各 `_core` 設定模組），至少需設定：

```env
DATABASE_URL=mysql://user:password@host:3306/dbname
AWS_ACCESS_KEY_ID=...
AWS_SECRET_ACCESS_KEY=...
AWS_REGION=...
S3_BUCKET_NAME=...
LLM_API_KEY=...       # 對應所使用的 LLM 服務
```

### 資料庫遷移

```bash
pnpm db:push
```

### 開發模式

```bash
pnpm dev
```

前端（Vite）與後端（Express + tsx watch）會同時啟動。

### 正式部署

```bash
pnpm build
pnpm start
```

### 型別檢查

```bash
pnpm check
```

### 測試

```bash
pnpm test
```

---

## 頁面說明

| 路徑 | 頁面 | 說明 |
|------|------|------|
| `/` | Home | 首頁 Landing Page |
| `/upload` | Upload | 上傳逐字稿（拖曳 / 選檔、可手動輸入議程主題） |
| `/jobs/:id` | JobStatus | 即時顯示處理進度 |
| `/jobs/:id/result` | JobResult | 切割結果：段落列表、摘要、翻譯、下載 |
| `/jobs/:id/presentation` | SummaryPresentation | 全螢幕動畫摘要簡報 |
| `/history` | History | 歷史任務列表 |

---

## AI 切割流程

```
上傳文件
   │
   ├─ 解析文件（.txt / .docx / .pdf → 純文本）
   │
   ├─ 1. 偵測結構標記（章節標題等） → 強制切割點
   │
   ├─ 2. 滑動窗口 TF-IDF 相似度計算 → 語義邊界偵測（Z-score）
   │
   ├─ 3. 合併結構標記 + 語義邊界 + 使用者主題關鍵詞
   │
   ├─ 4. 合併過短段落（< 5 分鐘）
   │
   ├─ 5. 切割過長段落（> 30 分鐘）
   │
   └─ 6. AI 命名 + 生成結構化摘要（headline / keyPoints / decisions / keywords）
```

---

## License

MIT
