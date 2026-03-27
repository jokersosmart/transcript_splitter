import { readFileSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));

// 載入環境變數
const envPath = resolve(__dirname, "../.env");
try {
  const envContent = readFileSync(envPath, "utf-8");
  for (const line of envContent.split("\n")) {
    const [key, ...vals] = line.split("=");
    if (key && vals.length) process.env[key.trim()] = vals.join("=").trim();
  }
} catch { /* .env 可能不存在 */ }

// 讀取測試檔案
const filePath = "/home/ubuntu/upload/try.txt";
const content = readFileSync(filePath, "utf-8");

console.log(`\n📄 檔案讀取完成`);
console.log(`   行數: ${content.split("\n").length}`);
console.log(`   字數: ${content.length}`);

// 動態載入 AI 處理器
const { analyzeAndSegment, estimateMinutes } = await import("../server/aiProcessor.ts");

const estimatedTotal = estimateMinutes(content);
console.log(`\n⏱️  估算總說話時長: ${estimatedTotal.toFixed(1)} 分鐘`);
console.log(`\n🤖 開始 AI 主題分析與切割...\n`);

const startTime = Date.now();

const segments = await analyzeAndSegment(content, null, (progress, message) => {
  process.stdout.write(`\r   [${progress}%] ${message}                    `);
});

const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
console.log(`\n\n✅ 處理完成！耗時 ${elapsed} 秒`);
console.log(`\n📊 切割結果：共 ${segments.length} 段\n`);
console.log("=".repeat(60));

for (const seg of segments) {
  console.log(`\n【第 ${seg.order} 段】${seg.title}`);
  console.log(`   估算時長: ${seg.estimatedMinutes?.toFixed(1) ?? "N/A"} 分鐘`);
  console.log(`   字數: ${seg.charCount}`);
  
  if (seg.summaryStructured) {
    try {
      const s = JSON.parse(seg.summaryStructured);
      console.log(`\n   📌 核心: ${s.headline}`);
      if (s.keyPoints?.length) {
        console.log(`   💡 重點:`);
        s.keyPoints.forEach(p => console.log(`      • ${p}`));
      }
      if (s.decisions?.length) {
        console.log(`   ✅ 決議:`);
        s.decisions.forEach(d => console.log(`      ✓ ${d}`));
      }
      if (s.keywords?.length) {
        console.log(`   🏷️  關鍵詞: ${s.keywords.join(" / ")}`);
      }
    } catch {
      console.log(`   摘要: ${seg.summary?.substring(0, 100)}...`);
    }
  } else if (seg.summary) {
    console.log(`   摘要: ${seg.summary.substring(0, 150)}...`);
  }
  console.log("-".repeat(60));
}
