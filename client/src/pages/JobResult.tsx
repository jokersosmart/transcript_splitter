import { useState, useMemo } from "react";
import { useParams } from "wouter";
import Layout from "@/components/Layout";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Loader2,
  ChevronDown,
  ChevronRight,
  Download,
  FileText,
  ArrowLeft,
  Presentation,
  Languages,
  Globe,
} from "lucide-react";
import { Link } from "wouter";
import { toast } from "sonner";

export default function JobResult() {
  const params = useParams<{ id: string }>();
  const jobId = parseInt(params.id || "0");
  const [openSegments, setOpenSegments] = useState<Set<number>>(new Set([1]));
  const [targetLang, setTargetLang] = useState<string>("original");
  const [translatingSegments, setTranslatingSegments] = useState<Set<number>>(new Set());
  const [translatingAll, setTranslatingAll] = useState(false);
  const [translations, setTranslations] = useState<
    Record<number, { title: string; summary: string; structured: string | null; content: string }>
  >({});

  const { data: job, isLoading: jobLoading } = trpc.jobs.get.useQuery(
    { id: jobId },
    { enabled: !!jobId }
  );
  const { data: segments, isLoading: segsLoading } = trpc.jobs.segments.useQuery(
    { jobId },
    { enabled: !!jobId }
  );
  const { data: languages } = trpc.translation.languages.useQuery();

  const translateSegmentMutation = trpc.translation.translateSegment.useMutation();
  const translateJobMutation = trpc.translation.translateJob.useMutation();

  const toggleSegment = (order: number) => {
    setOpenSegments((prev) => {
      const next = new Set(prev);
      if (next.has(order)) next.delete(order);
      else next.add(order);
      return next;
    });
  };

  const handleDownload = (format: "json" | "txt") => {
    window.open(`/api/jobs/${jobId}/download?format=${format}`, "_blank");
  };

  const handleSegmentDownload = (seg: any) => {
    const content = getSegmentContent(seg);
    if (content) {
      const blob = new Blob([content], { type: "text/plain" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const langSuffix = targetLang !== "original" ? `-${targetLang}` : "";
      a.download = `segment-${seg.order}-${getSegmentTitle(seg).replace(/[^\w\u4e00-\u9fff]/g, "_")}${langSuffix}.txt`;
      a.click();
      URL.revokeObjectURL(url);
    } else if (seg.contentUrl) {
      window.open(seg.contentUrl, "_blank");
    }
  };

  /** 翻譯單個段落 */
  const handleTranslateSegment = async (segId: number) => {
    if (targetLang === "original") return;
    setTranslatingSegments((prev) => new Set(prev).add(segId));
    try {
      const result = await translateSegmentMutation.mutateAsync({
        segmentId: segId,
        targetLang,
      });
      setTranslations((prev) => ({
        ...prev,
        [segId]: {
          title: result.translatedTitle,
          summary: result.translatedSummary,
          structured: result.translatedSummaryStructured,
          content: result.translatedContent,
        },
      }));
      toast.success("翻譯完成");
    } catch (err: any) {
      toast.error(`翻譯失敗: ${err.message}`);
    } finally {
      setTranslatingSegments((prev) => {
        const next = new Set(prev);
        next.delete(segId);
        return next;
      });
    }
  };

  /** 翻譯全部段落 */
  const handleTranslateAll = async () => {
    if (targetLang === "original" || !segments) return;
    setTranslatingAll(true);
    try {
      // 逐個翻譯以獲取結果
      for (const seg of segments) {
        if (translations[seg.id]) continue; // 跳過已翻譯
        setTranslatingSegments((prev) => new Set(prev).add(seg.id));
        try {
          const result = await translateSegmentMutation.mutateAsync({
            segmentId: seg.id,
            targetLang,
          });
          setTranslations((prev) => ({
            ...prev,
            [seg.id]: {
              title: result.translatedTitle,
              summary: result.translatedSummary,
              structured: result.translatedSummaryStructured,
              content: result.translatedContent,
            },
          }));
        } finally {
          setTranslatingSegments((prev) => {
            const next = new Set(prev);
            next.delete(seg.id);
            return next;
          });
        }
      }
      toast.success("全部翻譯完成");
    } catch (err: any) {
      toast.error(`翻譯失敗: ${err.message}`);
    } finally {
      setTranslatingAll(false);
    }
  };

  /** 切換語言時清除翻譯快取 */
  const handleLanguageChange = (lang: string) => {
    setTargetLang(lang);
    setTranslations({});
  };

  /** 取得段落標題（原文或翻譯） */
  const getSegmentTitle = (seg: any) => {
    if (targetLang !== "original" && translations[seg.id]) {
      return translations[seg.id].title || seg.title;
    }
    return seg.title;
  };

  /** 取得段落摘要（原文或翻譯） */
  const getSegmentSummary = (seg: any) => {
    if (targetLang !== "original" && translations[seg.id]) {
      return translations[seg.id].summary || seg.summary;
    }
    return seg.summary;
  };

  /** 取得段落內容（原文或翻譯） */
  const getSegmentContent = (seg: any) => {
    if (targetLang !== "original" && translations[seg.id]) {
      return translations[seg.id].content || seg.contentInline;
    }
    return seg.contentInline;
  };

  const isTranslationMode = targetLang !== "original";

  if (jobLoading || segsLoading) {
    return (
      <Layout>
        <div className="container max-w-3xl mx-auto py-20 text-center">
          <Loader2 className="w-6 h-6 animate-spin mx-auto mb-4 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">載入結果中...</p>
        </div>
      </Layout>
    );
  }

  if (!job || job.status !== "completed") {
    return (
      <Layout>
        <div className="container max-w-xl mx-auto py-20 text-center">
          <p className="text-sm text-muted-foreground mb-4">結果尚未準備好</p>
          <Link href="/history">
            <Button variant="outline">返回歷史記錄</Button>
          </Link>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="container max-w-3xl mx-auto py-12">
        {/* Header */}
        <div className="mb-8">
          <Link href="/history">
            <button className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground mb-4 transition-colors">
              <ArrowLeft className="w-3.5 h-3.5" />
              歷史記錄
            </button>
          </Link>
          <div className="flex flex-col sm:flex-row items-start justify-between gap-4">
            <div className="min-w-0 w-full">
              <h1 className="text-xl font-semibold tracking-tight mb-1 flex items-center gap-2">
                <FileText className="w-5 h-5 text-muted-foreground shrink-0" />
                <span className="min-w-0 break-all">{job.originalFilename}</span>
              </h1>
              <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                <span>{segments?.length || 0} 個主題段落</span>
                {job.completedAt && (
                  <span>{new Date(job.completedAt).toLocaleString()}</span>
                )}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Link href={`/jobs/${jobId}/presentation${isTranslationMode ? `?lang=${targetLang}` : ""}`}>
                <Button size="sm" className="gap-1.5 shrink-0">
                  <Presentation className="w-3.5 h-3.5" />
                  播放摘要動畫
                </Button>
              </Link>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="sm" className="gap-1.5 shrink-0">
                    <Download className="w-3.5 h-3.5" />
                    下載
                    <ChevronDown className="w-3 h-3" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={() => handleDownload("json")}>
                    下載 JSON（完整資料）
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => handleDownload("txt")}>
                    下載 TXT（純文本）
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        </div>

        {/* Language Selector Bar */}
        <div className="flex items-center gap-3 mb-6 p-3 rounded-lg border border-border bg-muted/20">
          <Globe className="w-4 h-4 text-muted-foreground shrink-0" />
          <span className="text-xs text-muted-foreground shrink-0">翻譯語言</span>
          <Select value={targetLang} onValueChange={handleLanguageChange}>
            <SelectTrigger className="w-[180px] h-8 text-xs">
              <SelectValue placeholder="選擇語言" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="original">原文</SelectItem>
              {languages?.map((lang) => (
                <SelectItem key={lang.code} value={lang.code}>
                  {lang.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {isTranslationMode && (
            <Button
              size="sm"
              variant="outline"
              className="text-xs gap-1.5 h-8 ml-auto"
              onClick={handleTranslateAll}
              disabled={translatingAll}
            >
              {translatingAll ? (
                <>
                  <Loader2 className="w-3 h-3 animate-spin" />
                  翻譯中...
                </>
              ) : (
                <>
                  <Languages className="w-3 h-3" />
                  翻譯全部段落
                </>
              )}
            </Button>
          )}
        </div>

        <Separator className="mb-6" />

        {/* Segments */}
        <div className="space-y-2">
          {segments?.map((seg) => {
            const isSegTranslating = translatingSegments.has(seg.id);
            const hasTranslation = !!translations[seg.id];
            const title = getSegmentTitle(seg);
            const summary = getSegmentSummary(seg);
            const content = getSegmentContent(seg);

            return (
              <Collapsible
                key={seg.id}
                open={openSegments.has(seg.order)}
                onOpenChange={() => toggleSegment(seg.order)}
              >
                <CollapsibleTrigger className="w-full text-left">
                  <div className="flex items-center gap-3 py-3 px-4 rounded-lg hover:bg-muted/50 transition-colors group">
                    <span className="text-xs font-mono text-muted-foreground w-5 shrink-0">
                      {String(seg.order).padStart(2, "0")}
                    </span>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">{title}</p>
                      {!openSegments.has(seg.order) && summary && (
                        <p className="text-xs text-muted-foreground truncate mt-0.5">
                          {summary}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {isTranslationMode && hasTranslation && (
                        <Badge variant="secondary" className="text-xs font-normal bg-emerald-50 text-emerald-700 border-emerald-200">
                          已翻譯
                        </Badge>
                      )}
                      {seg.charCount && (
                        <Badge
                          variant="secondary"
                          className="text-xs font-normal hidden sm:flex"
                        >
                          {seg.charCount.toLocaleString()} 字
                        </Badge>
                      )}
                      {openSegments.has(seg.order) ? (
                        <ChevronDown className="w-4 h-4 text-muted-foreground" />
                      ) : (
                        <ChevronRight className="w-4 h-4 text-muted-foreground" />
                      )}
                    </div>
                  </div>
                </CollapsibleTrigger>

                <CollapsibleContent>
                  <div className="mx-4 mb-3 border border-border rounded-lg overflow-hidden">
                    {/* Summary */}
                    {summary && (
                      <div className="px-4 py-3 bg-muted/30 border-b border-border">
                        <div className="flex items-center justify-between mb-1">
                          <p className="text-xs font-medium text-muted-foreground">摘要</p>
                          {isTranslationMode && !hasTranslation && (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="text-xs gap-1 h-6 px-2"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleTranslateSegment(seg.id);
                              }}
                              disabled={isSegTranslating}
                            >
                              {isSegTranslating ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <Languages className="w-3 h-3" />
                              )}
                              {isSegTranslating ? "翻譯中..." : "翻譯此段"}
                            </Button>
                          )}
                        </div>
                        <p className="text-sm leading-relaxed whitespace-pre-wrap">{summary}</p>
                      </div>
                    )}

                    {/* Content */}
                    {content ? (
                      <div className="px-4 py-3">
                        <div className="flex items-center justify-between mb-2">
                          <p className="text-xs font-medium text-muted-foreground">
                            {isTranslationMode && hasTranslation ? "翻譯內容" : "原文內容"}
                          </p>
                          <button
                            onClick={() => handleSegmentDownload(seg)}
                            className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1 transition-colors"
                          >
                            <Download className="w-3 h-3" />
                            下載此段
                          </button>
                        </div>
                        <pre className="text-xs text-muted-foreground leading-relaxed whitespace-pre-wrap font-mono max-h-64 overflow-y-auto">
                          {content}
                        </pre>
                      </div>
                    ) : seg.contentUrl ? (
                      <div className="px-4 py-3 flex items-center justify-between">
                        <p className="text-xs text-muted-foreground">內容儲存於雲端</p>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-xs gap-1"
                          onClick={() => handleSegmentDownload(seg)}
                        >
                          <Download className="w-3 h-3" />
                          下載原文
                        </Button>
                      </div>
                    ) : null}

                    {/* Line info */}
                    {seg.startLine && seg.endLine && (
                      <div className="px-4 py-2 border-t border-border bg-muted/20">
                        <p className="text-xs text-muted-foreground">
                          第 {seg.startLine.toLocaleString()} —{" "}
                          {seg.endLine.toLocaleString()} 行
                        </p>
                      </div>
                    )}
                  </div>
                </CollapsibleContent>
              </Collapsible>
            );
          })}
        </div>

        {(!segments || segments.length === 0) && (
          <div className="text-center py-12 text-muted-foreground">
            <p className="text-sm">尚無段落資料</p>
          </div>
        )}
      </div>
    </Layout>
  );
}
