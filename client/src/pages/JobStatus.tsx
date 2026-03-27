import { useEffect } from "react";
import { useParams, useLocation } from "wouter";
import Layout from "@/components/Layout";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { ArrowRight, CheckCircle, XCircle, Loader2, FileText } from "lucide-react";
import { Link } from "wouter";

export default function JobStatus() {
  const params = useParams<{ id: string }>();
  const jobId = parseInt(params.id || "0");
  const [, navigate] = useLocation();

  const { data: job, refetch } = trpc.jobs.get.useQuery(
    { id: jobId },
    { enabled: !!jobId, refetchInterval: (query) => {
        const status = query.state.data?.status;
        if (status === "completed" || status === "failed") return false;
        return 2000;
      }
    }
  );

  // 完成後自動跳轉
  useEffect(() => {
    if (job?.status === "completed") {
      const timer = setTimeout(() => navigate(`/jobs/${jobId}/result`), 1500);
      return () => clearTimeout(timer);
    }
  }, [job?.status, jobId, navigate]);

  const statusConfig = {
    pending: { label: "等待處理", color: "text-muted-foreground", icon: <Loader2 className="w-5 h-5 animate-spin" /> },
    processing: { label: "處理中", color: "text-foreground", icon: <Loader2 className="w-5 h-5 animate-spin" /> },
    completed: { label: "處理完成", color: "text-foreground", icon: <CheckCircle className="w-5 h-5" /> },
    failed: { label: "處理失敗", color: "text-destructive", icon: <XCircle className="w-5 h-5 text-destructive" /> },
  };

  const config = job ? statusConfig[job.status] : statusConfig.pending;

  return (
    <Layout>
      <div className="container max-w-xl mx-auto py-16">
        {!job ? (
          <div className="text-center py-20">
            <Loader2 className="w-6 h-6 animate-spin mx-auto mb-4 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">載入中...</p>
          </div>
        ) : (
          <div className="space-y-8">
            {/* Header */}
            <div>
              <div className="flex items-center gap-2 mb-2">
                <span className={config.color}>{config.icon}</span>
                <h1 className="text-xl font-semibold">{config.label}</h1>
              </div>
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <FileText className="w-3.5 h-3.5" />
                <span className="truncate max-w-xs">{job.originalFilename}</span>
              </div>
            </div>

            {/* Progress */}
            {(job.status === "processing" || job.status === "pending") && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>{job.progressMessage || "正在準備..."}</span>
                  <span>{job.progress}%</span>
                </div>
                <Progress value={job.progress} className="h-1.5" />
              </div>
            )}

            {/* Completed */}
            {job.status === "completed" && (
              <div className="space-y-4">
                <div className="border border-border rounded-lg p-4 space-y-2">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">識別段落數</span>
                    <span className="font-medium">{job.segmentCount} 個主題</span>
                  </div>
                  {job.completedAt && (
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-muted-foreground">完成時間</span>
                      <span className="font-medium">{new Date(job.completedAt).toLocaleString()}</span>
                    </div>
                  )}
                </div>
                <p className="text-xs text-muted-foreground text-center">正在跳轉至結果頁面...</p>
                <Link href={`/jobs/${jobId}/result`}>
                  <Button className="w-full gap-2">
                    查看結果
                    <ArrowRight className="w-4 h-4" />
                  </Button>
                </Link>
              </div>
            )}

            {/* Failed */}
            {job.status === "failed" && (
              <div className="space-y-4">
                <div className="border border-destructive/20 bg-destructive/5 rounded-lg p-4">
                  <p className="text-sm text-destructive">{job.errorMessage || "處理過程中發生未知錯誤"}</p>
                </div>
                <Link href="/upload">
                  <Button variant="outline" className="w-full">重新上傳</Button>
                </Link>
              </div>
            )}

            {/* Processing hint */}
            {(job.status === "pending" || job.status === "processing") && (
              <div className="border border-border rounded-lg p-4">
                <p className="text-xs text-muted-foreground leading-relaxed">
                  處理過程可能需要數分鐘，您可以關閉此頁面，稍後在
                  <Link href="/history" className="underline underline-offset-2 mx-1">歷史記錄</Link>
                  中查看結果。
                </p>
              </div>
            )}
          </div>
        )}
      </div>
    </Layout>
  );
}
