import { useAuth } from "@/_core/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { getLoginUrl } from "@/const";
import Layout from "@/components/Layout";
import { Link } from "wouter";
import { ArrowRight, Scissors, Zap, FileText, History } from "lucide-react";

export default function Home() {
  const { isAuthenticated } = useAuth();

  return (
    <Layout>
      {/* Hero Section */}
      <section className="py-24 md:py-36">
        <div className="container max-w-3xl mx-auto text-center">
          <div className="inline-flex items-center gap-2 text-xs text-muted-foreground border border-border rounded-full px-3 py-1 mb-8">
            <Zap className="w-3 h-3" />
            <span>AI 驅動的智慧主題切割</span>
          </div>

          <h1 className="text-4xl md:text-6xl font-semibold tracking-tight leading-tight mb-6 text-balance">
            會議逐字稿
            <br />
            <span className="text-muted-foreground">智慧切割與摘要</span>
          </h1>

          <p className="text-base md:text-lg text-muted-foreground leading-relaxed mb-10 max-w-xl mx-auto">
            上傳任意格式的逐字稿，AI 自動識別主題邊界、切割段落並生成摘要。
            支援數百萬行的超大型文件。
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            {isAuthenticated ? (
              <Link href="/upload">
                <Button size="lg" className="gap-2 text-sm px-6">
                  開始上傳
                  <ArrowRight className="w-4 h-4" />
                </Button>
              </Link>
            ) : (
              <Button
                size="lg"
                className="gap-2 text-sm px-6"
                onClick={() => (window.location.href = getLoginUrl())}
              >
                登入開始使用
                <ArrowRight className="w-4 h-4" />
              </Button>
            )}
            {isAuthenticated && (
              <Link href="/history">
                <Button variant="outline" size="lg" className="gap-2 text-sm px-6">
                  <History className="w-4 h-4" />
                  查看歷史記錄
                </Button>
              </Link>
            )}
          </div>
        </div>
      </section>

      {/* Divider */}
      <div className="border-t border-border" />

      {/* Features */}
      <section className="py-20">
        <div className="container max-w-4xl mx-auto">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="space-y-3">
              <div className="w-9 h-9 bg-foreground rounded-lg flex items-center justify-center">
                <FileText className="w-4.5 h-4.5 text-background" />
              </div>
              <h3 className="font-semibold text-sm">多格式支援</h3>
              <p className="text-sm text-muted-foreground leading-relaxed">
                支援 .txt、.docx、.pdf 格式上傳，自動解析為純文本進行分析。
              </p>
            </div>

            <div className="space-y-3">
              <div className="w-9 h-9 bg-foreground rounded-lg flex items-center justify-center">
                <Scissors className="w-4.5 h-4.5 text-background" />
              </div>
              <h3 className="font-semibold text-sm">智慧主題切割</h3>
              <p className="text-sm text-muted-foreground leading-relaxed">
                AI 自動識別主題邊界，或依據您指定的議程進行精準切割。
              </p>
            </div>

            <div className="space-y-3">
              <div className="w-9 h-9 bg-foreground rounded-lg flex items-center justify-center">
                <Zap className="w-4.5 h-4.5 text-background" />
              </div>
              <h3 className="font-semibold text-sm">即時摘要生成</h3>
              <p className="text-sm text-muted-foreground leading-relaxed">
                每個切割段落自動生成重點摘要，快速掌握會議精華。
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Divider */}
      <div className="border-t border-border" />

      {/* How it works */}
      <section className="py-20">
        <div className="container max-w-3xl mx-auto">
          <h2 className="text-xl font-semibold mb-10 text-center">使用流程</h2>
          <div className="space-y-0">
            {[
              { step: "01", title: "上傳逐字稿", desc: "支援 .txt、.docx、.pdf，最大 200MB" },
              { step: "02", title: "設定主題（可選）", desc: "手動輸入議程，或讓 AI 自動分析" },
              { step: "03", title: "等待 AI 處理", desc: "非同步處理，10 分鐘內完成，可離開頁面" },
              { step: "04", title: "查看並下載結果", desc: "分段瀏覽摘要，支援 JSON / TXT 格式下載" },
            ].map((item, i) => (
              <div key={i} className="flex gap-6 py-6 border-b border-border last:border-0">
                <span className="text-xs font-mono text-muted-foreground w-6 shrink-0 pt-0.5">{item.step}</span>
                <div>
                  <h3 className="font-medium text-sm mb-1">{item.title}</h3>
                  <p className="text-sm text-muted-foreground">{item.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </Layout>
  );
}
