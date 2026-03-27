import { useState } from "react";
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
import { Loader2, ChevronDown, ChevronRight, Download, FileText, ArrowLeft, Presentation } from "lucide-react";
import { Link } from "wouter";

export default function JobResult() {
  const params = useParams<{ id: string }>();
  const jobId = parseInt(params.id || "0");
  const [openSegments, setOpenSegments] = useState<Set<number>>(new Set([1]));

  const { data: job, isLoading: jobLoading } = trpc.jobs.get.useQuery({ id: jobId }, { enabled: !!jobId });
  const { data: segments, isLoading: segsLoading } = trpc.jobs.segments.useQuery({ jobId }, { enabled: !!jobId });

  const toggleSegment = (order: number) => {
    setOpenSegments(prev => {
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
    if (seg.contentInline) {
      const blob = new Blob([seg.contentInline], { type: "text/plain" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `segment-${seg.order}-${seg.title.replace(/[^\w\u4e00-\u9fff]/g, "_")}.txt`;
      a.click();
      URL.revokeObjectURL(url);
    } else if (seg.contentUrl) {
      window.open(seg.contentUrl, "_blank");
    }
  };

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
          <Link href="/history"><Button variant="outline">返回歷史記錄</Button></Link>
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
          <div className="flex items-start justify-between gap-4">
            <div>
              <h1 className="text-xl font-semibold tracking-tight mb-1 flex items-center gap-2">
                <FileText className="w-5 h-5 text-muted-foreground" />
                {job.originalFilename}
              </h1>
              <div className="flex items-center gap-3 text-xs text-muted-foreground">
                <span>{segments?.length || 0} 個主題段落</span>
                {job.completedAt && (
                  <span>{new Date(job.completedAt).toLocaleString()}</span>
                )}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Link href={`/jobs/${jobId}/presentation`}>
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

        <Separator className="mb-6" />

        {/* Segments */}
        <div className="space-y-2">
          {segments?.map((seg) => (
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
                    <p className="text-sm font-medium truncate">{seg.title}</p>
                    {!openSegments.has(seg.order) && seg.summary && (
                      <p className="text-xs text-muted-foreground truncate mt-0.5">{seg.summary}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {seg.charCount && (
                      <Badge variant="secondary" className="text-xs font-normal hidden sm:flex">
                        {seg.charCount.toLocaleString()} 字
                      </Badge>
                    )}
                    {openSegments.has(seg.order)
                      ? <ChevronDown className="w-4 h-4 text-muted-foreground" />
                      : <ChevronRight className="w-4 h-4 text-muted-foreground" />
                    }
                  </div>
                </div>
              </CollapsibleTrigger>

              <CollapsibleContent>
                <div className="mx-4 mb-3 border border-border rounded-lg overflow-hidden">
                  {/* Summary */}
                  {seg.summary && (
                    <div className="px-4 py-3 bg-muted/30 border-b border-border">
                      <p className="text-xs font-medium text-muted-foreground mb-1">摘要</p>
                      <p className="text-sm leading-relaxed">{seg.summary}</p>
                    </div>
                  )}

                  {/* Content */}
                  {seg.contentInline ? (
                    <div className="px-4 py-3">
                      <div className="flex items-center justify-between mb-2">
                        <p className="text-xs font-medium text-muted-foreground">原文內容</p>
                        <button
                          onClick={() => handleSegmentDownload(seg)}
                          className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1 transition-colors"
                        >
                          <Download className="w-3 h-3" />
                          下載此段
                        </button>
                      </div>
                      <pre className="text-xs text-muted-foreground leading-relaxed whitespace-pre-wrap font-mono max-h-64 overflow-y-auto">
                        {seg.contentInline}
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
                        第 {seg.startLine.toLocaleString()} — {seg.endLine.toLocaleString()} 行
                      </p>
                    </div>
                  )}
                </div>
              </CollapsibleContent>
            </Collapsible>
          ))}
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
