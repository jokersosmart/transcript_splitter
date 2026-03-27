import { useState } from "react";
import Layout from "@/components/Layout";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { getLoginUrl } from "@/const";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { toast } from "sonner";
import { Link } from "wouter";
import {
  Loader2,
  FileText,
  CheckCircle,
  XCircle,
  Clock,
  ArrowRight,
  Trash2,
  Upload,
  RefreshCw,
} from "lucide-react";

const STATUS_CONFIG = {
  pending: { label: "等待中", icon: <Clock className="w-3.5 h-3.5" />, variant: "secondary" as const },
  processing: { label: "處理中", icon: <Loader2 className="w-3.5 h-3.5 animate-spin" />, variant: "secondary" as const },
  completed: { label: "完成", icon: <CheckCircle className="w-3.5 h-3.5" />, variant: "outline" as const },
  failed: { label: "失敗", icon: <XCircle className="w-3.5 h-3.5" />, variant: "destructive" as const },
};

export default function History() {
  const { isAuthenticated } = useAuth();
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const utils = trpc.useUtils();

  const { data: jobs, isLoading, refetch } = trpc.jobs.list.useQuery(undefined, {
    enabled: isAuthenticated,
    refetchInterval: (query) => {
      const hasActive = query.state.data?.some(
        (j) => j.status === "pending" || j.status === "processing"
      );
      return hasActive ? 3000 : false;
    },
  });

  const deleteMutation = trpc.jobs.delete.useMutation({
    onSuccess: () => {
      toast.success("任務已刪除");
      utils.jobs.list.invalidate();
      setDeleteId(null);
    },
    onError: (err) => toast.error(err.message),
  });

  if (!isAuthenticated) {
    return (
      <Layout>
        <div className="container max-w-lg mx-auto py-24 text-center">
          <h2 className="text-xl font-semibold mb-3">請先登入</h2>
          <p className="text-sm text-muted-foreground mb-6">登入後即可查看歷史記錄</p>
          <Button onClick={() => (window.location.href = getLoginUrl())} className="gap-2">
            登入
            <ArrowRight className="w-4 h-4" />
          </Button>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="container max-w-3xl mx-auto py-12">
        {/* Header */}
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-xl font-semibold tracking-tight mb-1">歷史記錄</h1>
            <p className="text-sm text-muted-foreground">所有逐字稿處理任務</p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => refetch()}
              className="text-muted-foreground gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span className="hidden sm:block text-xs">重新整理</span>
            </Button>
            <Link href="/upload">
              <Button size="sm" className="gap-1.5">
                <Upload className="w-3.5 h-3.5" />
                新增
              </Button>
            </Link>
          </div>
        </div>

        {/* Content */}
        {isLoading ? (
          <div className="text-center py-20">
            <Loader2 className="w-6 h-6 animate-spin mx-auto mb-4 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">載入中...</p>
          </div>
        ) : !jobs || jobs.length === 0 ? (
          <div className="text-center py-20 border border-dashed border-border rounded-lg">
            <FileText className="w-8 h-8 text-muted-foreground mx-auto mb-3" />
            <p className="text-sm font-medium mb-1">尚無處理記錄</p>
            <p className="text-xs text-muted-foreground mb-4">上傳第一份逐字稿開始使用</p>
            <Link href="/upload">
              <Button size="sm" variant="outline" className="gap-1.5">
                <Upload className="w-3.5 h-3.5" />
                上傳逐字稿
              </Button>
            </Link>
          </div>
        ) : (
          <div className="space-y-1">
            {jobs.map((job) => {
              const config = STATUS_CONFIG[job.status];
              return (
                <div
                  key={job.id}
                  className="flex items-center gap-3 px-4 py-3.5 rounded-lg hover:bg-muted/40 transition-colors group"
                >
                  {/* File icon */}
                  <div className="w-8 h-8 bg-muted rounded-md flex items-center justify-center shrink-0">
                    <FileText className="w-4 h-4 text-muted-foreground" />
                  </div>

                  {/* Info */}
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{job.originalFilename}</p>
                    <div className="flex items-center gap-2 mt-0.5">
                      <span className="text-xs text-muted-foreground">
                        {new Date(job.createdAt).toLocaleString()}
                      </span>
                      {job.status === "completed" && job.segmentCount != null && job.segmentCount > 0 && (
                        <span className="text-xs text-muted-foreground">· {job.segmentCount} 個段落</span>
                      )}
                    </div>
                  </div>

                  {/* Status badge */}
                  <Badge variant={config.variant} className="gap-1 text-xs font-normal shrink-0">
                    {config.icon}
                    {config.label}
                  </Badge>

                  {/* Actions */}
                  <div className="flex items-center gap-1 shrink-0">
                    {job.status === "completed" && (
                      <Link href={`/jobs/${job.id}/result`}>
                        <Button variant="ghost" size="sm" className="text-xs gap-1 h-7 px-2">
                          查看
                          <ArrowRight className="w-3 h-3" />
                        </Button>
                      </Link>
                    )}
                    {(job.status === "pending" || job.status === "processing") && (
                      <Link href={`/jobs/${job.id}/status`}>
                        <Button variant="ghost" size="sm" className="text-xs gap-1 h-7 px-2">
                          進度
                          <ArrowRight className="w-3 h-3" />
                        </Button>
                      </Link>
                    )}
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 w-7 p-0 text-muted-foreground hover:text-destructive opacity-0 group-hover:opacity-100 transition-opacity"
                      onClick={() => setDeleteId(job.id)}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Delete Dialog */}
      <AlertDialog open={deleteId !== null} onOpenChange={() => setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>確認刪除</AlertDialogTitle>
            <AlertDialogDescription>
              此操作將永久刪除此任務及所有相關段落資料，無法復原。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deleteId && deleteMutation.mutate({ id: deleteId })}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleteMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : "刪除"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Layout>
  );
}
