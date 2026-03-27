import { useState, useRef, useCallback } from "react";
import { useAuth } from "@/_core/hooks/useAuth";
import { getLoginUrl } from "@/const";
import Layout from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { useLocation } from "wouter";
import { Upload as UploadIcon, FileText, X, ArrowRight, Loader2 } from "lucide-react";

const ACCEPTED_TYPES = [".txt", ".docx", ".pdf"];
const MAX_SIZE_MB = 200;

export default function Upload() {
  const { isAuthenticated } = useAuth();
  const [, navigate] = useLocation();
  const [file, setFile] = useState<File | null>(null);
  const [userTopics, setUserTopics] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFile = (f: File) => {
    if (f.size > MAX_SIZE_MB * 1024 * 1024) {
      toast.error(`文件大小超過 ${MAX_SIZE_MB}MB 限制`);
      return;
    }
    const ext = f.name.split(".").pop()?.toLowerCase();
    if (!["txt", "docx", "pdf"].includes(ext || "")) {
      toast.error("僅支援 .txt、.docx、.pdf 格式");
      return;
    }
    setFile(f);
  };

  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const f = e.dataTransfer.files[0];
    if (f) handleFile(f);
  }, []);

  const onDragOver = (e: React.DragEvent) => { e.preventDefault(); setIsDragging(true); };
  const onDragLeave = () => setIsDragging(false);

  const handleSubmit = async () => {
    if (!file) { toast.error("請先選擇文件"); return; }
    setIsUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      if (userTopics.trim()) formData.append("userTopics", userTopics.trim());

      const res = await fetch("/api/upload", {
        method: "POST",
        body: formData,
        credentials: "include",
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "上傳失敗");
      }

      const { jobId } = await res.json();
      toast.success("文件已上傳，開始處理中");
      navigate(`/jobs/${jobId}/status`);
    } catch (err: any) {
      toast.error(err.message || "上傳失敗，請稍後再試");
    } finally {
      setIsUploading(false);
    }
  };

  if (!isAuthenticated) {
    return (
      <Layout>
        <div className="container max-w-lg mx-auto py-24 text-center">
          <h2 className="text-xl font-semibold mb-3">請先登入</h2>
          <p className="text-sm text-muted-foreground mb-6">登入後即可上傳逐字稿並開始分析</p>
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
      <div className="container max-w-2xl mx-auto py-16">
        <div className="mb-10">
          <h1 className="text-2xl font-semibold tracking-tight mb-2">上傳逐字稿</h1>
          <p className="text-sm text-muted-foreground">支援 .txt、.docx、.pdf，最大 {MAX_SIZE_MB}MB</p>
        </div>

        <div className="space-y-6">
          {/* Drop Zone */}
          <div
            className={`border-2 border-dashed rounded-lg p-10 text-center cursor-pointer transition-colors ${
              isDragging
                ? "border-foreground bg-muted/50"
                : file
                ? "border-foreground bg-muted/20"
                : "border-border hover:border-muted-foreground"
            }`}
            onDrop={onDrop}
            onDragOver={onDragOver}
            onDragLeave={onDragLeave}
            onClick={() => !file && fileInputRef.current?.click()}
          >
            {file ? (
              <div className="flex items-center justify-center gap-3">
                <FileText className="w-5 h-5 text-foreground shrink-0" />
                <div className="text-left">
                  <p className="text-sm font-medium truncate max-w-xs">{file.name}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {(file.size / 1024 / 1024).toFixed(2)} MB
                  </p>
                </div>
                <button
                  className="ml-2 text-muted-foreground hover:text-foreground transition-colors"
                  onClick={(e) => { e.stopPropagation(); setFile(null); }}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                <UploadIcon className="w-8 h-8 text-muted-foreground mx-auto" />
                <p className="text-sm text-muted-foreground">
                  拖曳文件至此，或{" "}
                  <span className="text-foreground underline underline-offset-2">點擊選擇</span>
                </p>
                <p className="text-xs text-muted-foreground">{ACCEPTED_TYPES.join("、")} · 最大 {MAX_SIZE_MB}MB</p>
              </div>
            )}
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".txt,.docx,.pdf"
            className="hidden"
            onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f); }}
          />

          {/* Topics Input */}
          <div className="space-y-2">
            <Label className="text-sm font-medium">
              會議主題 / 議程
              <span className="ml-1.5 text-xs font-normal text-muted-foreground">（選填）</span>
            </Label>
            <Textarea
              placeholder={"例如：\n1. 產品路線圖討論\n2. Q2 行銷策略\n3. 人力資源規劃\n\n若未填寫，AI 將自動分析主題"}
              value={userTopics}
              onChange={(e) => setUserTopics(e.target.value)}
              className="min-h-[120px] text-sm resize-none font-mono"
            />
            <p className="text-xs text-muted-foreground">
              指定議程可提升主題識別精準度。每行一個主題。
            </p>
          </div>

          {/* Submit */}
          <Button
            onClick={handleSubmit}
            disabled={!file || isUploading}
            className="w-full gap-2"
            size="lg"
          >
            {isUploading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                上傳中...
              </>
            ) : (
              <>
                開始分析
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </Button>
        </div>
      </div>
    </Layout>
  );
}
