# 逐字稿智慧切割器 Transcript Splitter

> **AI 驅動的逐字稿主題分割、摘要生成與多語言翻譯平台**

上傳任意格式（`.txt` / `.docx` / `.pdf`）的會議記錄、線上課程或任何逐字稿，系統將自動識別主題邊界、切割段落、生成結構化摘要，並支援 9 種語言翻譯與全螢幕動畫簡報播放。

---

## 目錄

- [功能概覽](#功能概覽)
- [技術架構](#技術架構)
- [目錄結構](#目錄結構)
- [資料庫 Schema](#資料庫-schema)
- [核心功能詳解](#核心功能詳解)
  - [文件解析](#文件解析)
  - [AI 主題切割演算法](#ai-主題切割演算法)
  - [AI 摘要生成](#ai-摘要生成)
  - [多語言翻譯](#多語言翻譯)
  - [任務佇列處理](#任務佇列處理)
  - [雲端儲存策略](#雲端儲存策略)
- [前端頁面](#前端頁面)
- [API 說明](#api-說明)
- [環境變數](#環境變數)
- [安裝與啟動](#安裝與啟動)
- [測試](#測試)
- [程式碼改進建議](#程式碼改進建議)

---

## 功能概覽

| 功能 | 說明 |
|------|------|
| 📄 多格式支援 | `.txt`、`.docx`、`.pdf`，最大 200 MB |
| ✂️ 智慧主題切割 | TF-IDF 餘弦相似度 + 結構標記偵測，自動找出主題邊界 |
| 🤖 AI 段落命名 | LLM 為每個切割段落生成簡潔標題（15 字以內） |
| 📋 結構化摘要 | 每段生成 headline / keyPoints / decisions / keywords |
| ⏱️ 時長估算 | 依 150 字/分鐘計算，每段上限 30 分鐘 |
| 🌐 9 種語言翻譯 | 繁中、英、日、韓、西班牙、馬來、越南、印尼、法語，含快取 |
| 🎬 動畫簡報播放 | 全螢幕卡片動畫，支援自動播放與鍵盤導航 |
| ⬇️ 結果下載 | 支援 JSON / TXT 格式整批匯出 |
| 📜 歷史記錄 | 所有任務列表，即時顯示處理進度 |
| 🔐 使用者認證 | OAuth 登入 + JWT Cookie |

---

## 技術架構

```
┌─────────────────────────────────────────────┐
│              前端 (React 19 + Vite)          │
│  React Query · tRPC · shadcn/ui · Tailwind  │
│  Wouter · Framer Motion                     │
└────────────────────┬────────────────────────┘
                     │ tRPC / REST
┌────────────────────▼────────────────────────┐
│              後端 (Express + tRPC)           │
│  Multer 文件上傳 · 非同步任務佇列            │
│  Drizzle ORM (MySQL) · JWT 認證             │
└──────┬────────────────────┬─────────────────┘
       │ SQL                │ HTTP
┌──────▼──────┐    ┌───────▼─────────────────┐
│   MySQL     │    │  S3 相容雲端儲存         │
│  (Drizzle)  │    │  (Forge API Proxy)       │
└─────────────┘    └──────────────────────────┘
                     ↑
              ┌──────┴──────┐
              │  LLM API    │
              │ (invokeLLM) │
              └─────────────┘
```

### 主要套件

| 層級 | 套件 |
|------|------|
| 前端框架 | React 19, Vite 7 |
| 路由 | Wouter |
| API 通訊 | tRPC v11 + TanStack Query v5 |
| UI 元件 | shadcn/ui (Radix UI) + Tailwind CSS 4 |
| 動畫 | Framer Motion |
| 後端框架 | Express 4 |
| ORM | Drizzle ORM (mysql2) |
| 文件解析 | mammoth (docx), pdf-parse (pdf) |
| 驗證 | Zod |
| 唯一 ID | nanoid |

---

## 目錄結構

```
transcript_splitter/
├── client/                   # 前端 React 應用
│   └── src/
│       ├── pages/            # 頁面元件
│       │   ├── Home.tsx          - 首頁 Landing Page
│       │   ├── Upload.tsx        - 文件上傳頁
│       │   ├── JobStatus.tsx     - 處理進度頁
│       │   ├── JobResult.tsx     - 結果展示頁（含翻譯）
│       │   ├── History.tsx       - 歷史記錄頁
│       │   └── SummaryPresentation.tsx - 全螢幕動畫簡報
│       ├── components/       # 共用元件（shadcn/ui）
│       ├── contexts/         # ThemeContext
│       ├── hooks/            # 自定義 hooks
│       └── lib/              # tRPC client, utils
├── server/                   # 後端 Express + tRPC
│   ├── _core/                # 平台核心（LLM、OAuth、DB 連線等）
│   │   ├── index.ts          - 伺服器進入點
│   │   ├── trpc.ts           - tRPC 初始化 / 認證 middleware
│   │   ├── llm.ts            - LLM API 呼叫封裝
│   │   ├── env.ts            - 環境變數集中管理
│   │   ├── oauth.ts          - OAuth 處理
│   │   └── notification.ts   - 任務完成通知
│   ├── routers.ts            # tRPC 路由 + REST 路由（上傳/下載）
│   ├── aiProcessor.ts        # AI 主題切割核心演算法
│   ├── fileParser.ts         # 文件解析（txt/docx/pdf）
│   ├── jobProcessor.ts       # 非同步任務處理佇列
│   ├── translator.ts         # 多語言翻譯（含快取）
│   ├── storage.ts            # S3 雲端儲存工具
│   └── db.ts                 # Drizzle ORM CRUD 操作
├── shared/                   # 前後端共用
│   ├── types.ts              - 型別匯出
│   └── const.ts              - 常數（Cookie 名稱等）
├── drizzle/                  # 資料庫
│   ├── schema.ts             - 資料表定義
│   ├── relations.ts          - 資料表關聯
│   └── *.sql                 - 遷移 SQL 檔案
├── scripts/                  # 工具腳本
├── drizzle.config.ts         # Drizzle Kit 設定
├── vite.config.ts            # Vite 設定
├── vitest.config.ts          # Vitest 測試設定
└── package.json
```

---

## 資料庫 Schema

### `users` 使用者表
| 欄位 | 型別 | 說明 |
|------|------|------|
| id | int PK | 自增主鍵 |
| openId | varchar(64) UNIQUE | OAuth 唯一識別碼 |
| name | text | 使用者名稱 |
| email | varchar(320) | 電子郵件 |
| role | enum(user, admin) | 角色（OWNER_OPEN_ID 自動為 admin） |

### `jobs` 任務主表
| 欄位 | 型別 | 說明 |
|------|------|------|
| id | int PK | 自增主鍵 |
| userId | int | 所屬使用者 |
| originalFilename | varchar(512) | 原始文件名稱 |
| mimeType | varchar(128) | 文件 MIME 類型 |
| fileKey | varchar(1024) | S3 原始文件 key |
| status | enum | pending / processing / completed / failed |
| progress | int | 進度 0–100 |
| progressMessage | varchar(512) | 進度描述訊息 |
| userTopics | text | 使用者手動指定的主題（可選） |
| segmentCount | int | 切割後的段落數量 |
| errorMessage | text | 失敗時的錯誤訊息 |

### `job_segments` 切割結果表
| 欄位 | 型別 | 說明 |
|------|------|------|
| id | int PK | 自增主鍵 |
| jobId | int | 所屬任務 |
| order | int | 段落順序（從 1 開始） |
| title | varchar(512) | AI 生成的主題標題 |
| contentInline | text | 短段落文本直接存 DB（≤10,000 字） |
| contentUrl | text | 長段落 S3 URL（>10,000 字） |
| summary | text | AI 生成的摘要 |
| summaryStructured | text | 結構化摘要 JSON（headline/keyPoints/decisions/keywords） |
| charCount | int | 段落字數 |
| estimatedMinutes | int | 估算說話時長（分鐘） |
| startLine / endLine | int | 在原始文本中的行號範圍 |

### `segment_translations` 翻譯快取表
| 欄位 | 型別 | 說明 |
|------|------|------|
| segmentId | int | 對應 job_segments.id |
| targetLang | varchar(10) | 目標語言代碼（如 `en`, `ja`） |
| translatedTitle | varchar(512) | 翻譯後標題 |
| translatedSummary | text | 翻譯後摘要 |
| translatedSummaryStructured | text | 翻譯後結構化摘要 JSON |
| translatedContentInline | text | 翻譯後內容（短段落） |
| translatedContentUrl | text | 翻譯後內容 S3 URL（長段落） |

---

## 核心功能詳解

### 文件解析

位置：`server/fileParser.ts`

支援三種格式自動識別：
- **`.txt`**：直接以 UTF-8 讀取
- **`.docx`**：使用 `mammoth` 提取純文字
- **`.pdf`**：使用 `pdf-parse` 提取文字層
- **其他**：嘗試以 UTF-8 解析

大型文件可用 `chunkText()` 以換行為單位分成 80,000 字一塊，便於逐塊處理。

---

### AI 主題切割演算法

位置：`server/aiProcessor.ts`

這是系統最核心的部分，採用純本地計算（不依賴外部 Embedding API）的語義相似度演算法：

```
Step 1: 偵測結構標記（章節標題、Day N:、# 標題等）→ 強制切割點
Step 2: 滑動窗口 TF-IDF 計算（窗口 15–25 行，步長一半）
Step 3: 計算相鄰窗口的餘弦相似度
Step 4: Z-score 異常值偵測找出相似度驟降點（mean - 1.0*std）
Step 5: 合併結構標記 + 語義邊界 + 使用者指定主題關鍵詞
Step 6: 合併過短段落（< ~1071 字 / 5 分鐘）
Step 7: 切割超長段落（> ~6428 字 / 30 分鐘）
Step 8: LLM 為每段命名（最多取前 2000 字作為 prompt）
Step 9: LLM 生成結構化摘要（最多取前 8000 字）
```

**中文斷詞策略**：採用 2-gram + 3-gram 滑動窗口切割中文字，英文則以正規表達式提取單詞。

**速度估算**：中文說話速度以 150 字/分鐘、有效字率 70% 計算。

---

### AI 摘要生成

LLM 以 JSON Schema 強制輸出結構化摘要：

```json
{
  "headline": "一句話概括核心主題（20字以內）",
  "keyPoints": ["重點1", "重點2", "..."],
  "decisions": ["決議事項1", "..."],
  "keywords": ["關鍵詞1", "..."]
}
```

前端動畫簡報頁面會逐一浮現這些內容，製造視覺焦點。

---

### 多語言翻譯

位置：`server/translator.ts`

支援 9 種語言：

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

**翻譯策略**：
- 翻譯前先查詢 `segment_translations` 快取表，命中則直接回傳
- 段落內容超過 4,000 字時，以換行為單位分塊翻譯再合併
- 翻譯結果超過 50,000 字則存 S3，否則直接存 DB

**可翻譯的欄位**：標題（title）、摘要（summary）、結構化摘要（summaryStructured）、原文內容（content）

---

### 任務佇列處理

位置：`server/jobProcessor.ts`

採用**記憶體內 Set**（`processingJobs`）避免同一任務重複執行。整個流程非阻塞（fire-and-forget），前端透過輪詢 tRPC `jobs.get` API 取得即時進度。

**處理上限**：9 分鐘（避免雲端函數超時），超過則標記為 `failed`。

**完整流程**：
1. 解析文件 → 上傳原始文字到 S3
2. 呼叫 `analyzeAndSegment()` 進行 AI 分析
3. 短段落存 DB（≤10,000 字），長段落存 S3
4. 更新任務狀態為 `completed` 並記錄段落數
5. 呼叫 `notifyOwner()` 發送完成通知

---

### 雲端儲存策略

系統採用「**DB 優先、S3 備援**」的混合儲存策略，以減少 S3 請求次數：

| 內容長度 | 儲存位置 |
|----------|----------|
| 原始段落 ≤ 10,000 字 | MySQL `contentInline` 欄位 |
| 原始段落 > 10,000 字 | S3，URL 存於 `contentUrl` |
| 翻譯內容 ≤ 50,000 字 | MySQL `translatedContentInline` 欄位 |
| 翻譯內容 > 50,000 字 | S3，URL 存於 `translatedContentUrl` |

---

## 前端頁面

| 路由 | 頁面 | 說明 |
|------|------|------|
| `/` | Home | Landing Page，功能介紹與使用流程 |
| `/upload` | Upload | 文件上傳（拖曳/點擊），可選填議程主題 |
| `/jobs/:id/status` | JobStatus | 任務處理進度，每 2 秒輪詢一次 |
| `/jobs/:id/result` | JobResult | 結果瀏覽（段落列表、摘要、翻譯、下載） |
| `/jobs/:id/presentation` | SummaryPresentation | 全螢幕動畫簡報（← → 切換，空白鍵播放/暫停） |
| `/history` | History | 所有任務列表 |

### 動畫簡報（SummaryPresentation）功能
- 全螢幕深色背景，每段一張卡片
- 關鍵詞（keywords）逐一浮現（stagger effect）
- 重點條列（keyPoints）逐行淡入
- 決議事項（decisions）打勾動畫
- 鍵盤快捷鍵：`←` / `→` 切換段落，`Space` 播放/暫停，`Esc` 關閉
- 自動播放模式（可設定每段停留秒數）
- 支援切換翻譯語言播放

---

## API 說明

### tRPC 路由

```
auth.me                    → 取得目前使用者資訊
auth.logout                → 登出（清除 Cookie）

jobs.list                  → 取得目前使用者所有任務
jobs.get({ id })           → 取得單一任務（含進度）
jobs.segments({ jobId })   → 取得任務所有段落
jobs.delete({ id })        → 刪除任務

translation.languages                         → 取得支援語言列表
translation.translateSegment({ segmentId, targetLang })  → 翻譯單一段落
translation.translateJob({ jobId, targetLang })          → 翻譯整個任務
translation.getTranslation({ segmentId, targetLang })    → 查詢翻譯快取
```

### REST 端點

```
POST /api/upload
  - Content-Type: multipart/form-data
  - file: 逐字稿文件
  - userTopics: 主題/議程（選填）
  - 回應: { jobId, message }

GET /api/segment-content/:segmentId
  - 取得段落原文內容（inline 或重導向至 S3）

GET /api/jobs/:jobId/download?format=json|txt
  - 下載整個任務結果（JSON 完整資料或 TXT 純文本）
```

---

## 環境變數

在根目錄建立 `.env` 檔案：

```env
# 資料庫
DATABASE_URL=mysql://user:password@host:3306/dbname

# 認證
JWT_SECRET=your_jwt_secret_key
OAUTH_SERVER_URL=https://your-oauth-server.com

# 應用程式
VITE_APP_ID=your_app_id
OWNER_OPEN_ID=your_oauth_open_id   # 此帳號自動成為 admin

# 雲端儲存（Forge API Proxy）
BUILT_IN_FORGE_API_URL=https://your-forge-api.com
BUILT_IN_FORGE_API_KEY=your_api_key
```

---

## 安裝與啟動

```bash
# 安裝依賴
pnpm install

# 資料庫遷移
pnpm db:push

# 開發模式（前後端同時啟動）
pnpm dev

# 正式環境建置
pnpm build

# 啟動正式版本
pnpm start
```

---

## 測試

```bash
# 執行所有測試
pnpm test
```

測試範圍（Vitest）：
- `server/transcript.test.ts` — AI 切割演算法邏輯
- `server/translator.test.ts` — 翻譯功能（27 項）
- `server/presentation.test.ts` — 動畫簡報邏輯
- `server/auth.logout.test.ts` — 認證/登出流程

---

## 程式碼改進建議

以下是基於現有架構分析出的可改進方向，依優先度排列：

### 🔴 高優先度

#### 1. 任務佇列改為持久化佇列
**現況**：任務使用記憶體內 `Set`（`processingJobs`），伺服器重啟後進行中任務會遺失，狀態永遠卡在 `processing`。

**改進方式**：
- 改用 BullMQ（Redis 後端）或 pg-boss（PostgreSQL 後端）等持久化佇列
- 或在伺服器啟動時查詢 `status = 'processing'` 的任務並重置為 `pending`

#### 2. 段落內容存取缺少認證
**現況**：`GET /api/segment-content/:segmentId` 只檢查 Cookie 是否存在，但未驗證該段落是否屬於請求使用者。

**改進方式**：在讀取段落前，JOIN `jobs` 表確認 `userId` 是否符合目前登入使用者。

#### 3. 翻譯進度缺乏即時回饋
**現況**：「翻譯全部段落」是前端逐個串行呼叫 API，畫面只顯示 spinner，無法顯示「第 N/M 段翻譯中」。

**改進方式**：在 `translateJob` 後端函數中加入進度更新機制，或前端顯示目前翻譯的段落編號。

---

### 🟡 中優先度

#### 4. AI 切割閾值可調整化
**現況**：Z-score 閾值 `-1.0*std`、最小段落字數 `1071`、最大段落字數 `6428` 皆為硬編碼常數。

**改進方式**：允許使用者在上傳時設定「精細度」參數（如粗/中/細），後端根據參數調整閾值，不同場景（密集課程 vs 冗長會議）效果差異很大。

#### 5. 大型文件的 AI 並行處理
**現況**：`analyzeAndSegment()` 中，為每段命名和生成摘要是串行執行（一段接一段），段落多時速度慢。

**改進方式**：
```typescript
// 改為並行（注意 LLM API rate limit）
const results = await Promise.all(
  finalBoundaries.map((seg, i) => processSegment(seg, i))
);
// 或限制並行數：
import pLimit from 'p-limit';
const limit = pLimit(3); // 同時最多 3 個
```

#### 6. 翻譯快取查詢改用 tRPC `onSettled`
**現況**：翻譯結果只存在前端 `useState`，重新整理頁面後消失，需重新呼叫 API。

**改進方式**：使用 tRPC `translation.getTranslation` query（已有此端點）在段落展開時預載，或在結果頁面載入時批量查詢已快取的翻譯。

#### 7. 下載 API 缺少認證
**現況**：`GET /api/jobs/:jobId/download` 沒有驗證使用者身份，任何人只要知道 jobId 就能下載。

**改進方式**：加入 session 驗證並確認任務所有權，與上傳 API 的做法一致。

---

### 🟢 低優先度（體驗優化）

#### 8. TF-IDF 改為 BM25 以提升相似度精準度
**現況**：自製 TF（不含 IDF）的餘弦相似度，對高頻但無意義的詞（如「然後」「所以」）沒有降權。

**改進方式**：加入 IDF 計算（需全文 document frequency 統計）或使用 BM25 演算法，切割精準度可顯著提升。

#### 9. 支援更多文件格式
目前不支援 `.srt`（字幕檔）、`.vtt`（WebVTT）等逐字稿常見格式，可在 `fileParser.ts` 中新增解析器。

#### 10. 段落重新排序或手動合併
結果頁面目前只能瀏覽，無法讓使用者手動調整切割結果（如合併兩段、修改標題）。可新增編輯模式與對應的 tRPC mutation。

#### 11. WebSocket 取代輪詢
**現況**：前端每 2 秒輪詢一次任務進度（JobStatus.tsx）。

**改進方式**：使用 Server-Sent Events（SSE）或 WebSocket 推送進度，減少無效請求並讓進度更新更即時。

#### 12. 翻譯結構化摘要解析容錯
**現況**：`translateStructuredSummary()` 用 LLM 輸出 JSON，若解析失敗則回退到原始 JSON（非翻譯版本），使用者無感知。

**改進方式**：捕捉解析錯誤後顯示警告，或在前端加入重試按鈕。
