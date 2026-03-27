import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { useParams, useLocation, useSearch } from "wouter";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  X, ChevronLeft, ChevronRight, Play, Pause,
  Clock, CheckCircle2, Lightbulb, Tag, Globe, Loader2,
} from "lucide-react";

// ─── 型別 ───────────────────────────────────────────────────────────────────

interface StructuredSummary {
  headline: string;
  keyPoints: string[];
  decisions: string[];
  keywords: string[];
}

interface SegmentData {
  id: number;
  order: number;
  title: string;
  summary: string | null;
  summaryStructured: string | null;
  estimatedMinutes: number | null;
}

interface TranslatedData {
  title: string;
  summary: string;
  structured: string | null;
}

// ─── 動畫 Hook ───────────────────────────────────────────────────────────────

function useStaggeredReveal(items: string[], delay = 350) {
  const [visibleCount, setVisibleCount] = useState(0);
  const key = items.join("|");

  useEffect(() => {
    setVisibleCount(0);
    if (items.length === 0) return;
    const timers: ReturnType<typeof setTimeout>[] = [];
    items.forEach((_, i) => {
      timers.push(setTimeout(() => setVisibleCount(i + 1), delay * (i + 1)));
    });
    return () => timers.forEach(clearTimeout);
  }, [key, delay]);

  return visibleCount;
}

// ─── 單張卡片 ────────────────────────────────────────────────────────────────

function SegmentCard({
  seg,
  index,
  total,
  isActive,
  translated,
}: {
  seg: SegmentData;
  index: number;
  total: number;
  isActive: boolean;
  translated?: TranslatedData | null;
}) {
  const [entered, setEntered] = useState(false);

  useEffect(() => {
    if (!isActive) { setEntered(false); return; }
    const t = setTimeout(() => setEntered(true), 60);
    return () => clearTimeout(t);
  }, [isActive]);

  const displayTitle = translated?.title || seg.title;

  // Parse structured summary
  let structured: StructuredSummary | null = null;
  const structuredSource = translated?.structured || seg.summaryStructured;
  if (structuredSource) {
    try { structured = JSON.parse(structuredSource); } catch { /* ignore */ }
  }

  // Fallback: parse from plain summary
  const displaySummary = translated?.summary || seg.summary;
  if (!structured && displaySummary) {
    const lines = displaySummary.split("\n").filter(Boolean);
    structured = {
      headline: lines[0] || displayTitle,
      keyPoints: lines.filter(l => l.startsWith("・")).map(l => l.slice(1).trim()),
      decisions: lines.filter(l => l.startsWith("✓")).map(l => l.slice(1).trim()),
      keywords: [],
    };
  }

  const allKeyPoints = structured?.keyPoints || [];
  const allDecisions = structured?.decisions || [];
  const allKeywords = structured?.keywords || [];

  const keyPointsVisible = useStaggeredReveal(allKeyPoints, 320);
  const decisionsVisible = useStaggeredReveal(allDecisions, 280);
  const keywordsVisible = useStaggeredReveal(allKeywords, 200);

  return (
    <div
      className="absolute inset-0 flex flex-col"
      style={{
        opacity: isActive ? 1 : 0,
        pointerEvents: isActive ? "auto" : "none",
        transition: "opacity 0.5s ease",
      }}
    >
      {/* Progress bar */}
      <div className="absolute top-0 left-0 right-0 h-0.5 bg-border">
        <div
          className="h-full bg-foreground transition-all duration-700"
          style={{ width: `${((index + 1) / total) * 100}%` }}
        />
      </div>

      {/* Content */}
      <div className="flex-1 flex flex-col items-center justify-center px-8 md:px-16 lg:px-24 py-16">
        <div className="w-full max-w-3xl mx-auto space-y-10">

          {/* Segment counter */}
          <div
            className="flex items-center gap-3"
            style={{
              opacity: entered ? 1 : 0,
              transform: entered ? "translateY(0)" : "translateY(12px)",
              transition: "opacity 0.4s ease, transform 0.4s ease",
            }}
          >
            <span className="text-xs font-mono text-muted-foreground tracking-widest uppercase">
              {String(index + 1).padStart(2, "0")} / {String(total).padStart(2, "0")}
            </span>
            {seg.estimatedMinutes != null && (
              <span className="flex items-center gap-1 text-xs text-muted-foreground">
                <Clock className="w-3 h-3" />
                {seg.estimatedMinutes} 分鐘
              </span>
            )}
          </div>

          {/* Title */}
          <div
            style={{
              opacity: entered ? 1 : 0,
              transform: entered ? "translateY(0)" : "translateY(16px)",
              transition: "opacity 0.5s ease 0.1s, transform 0.5s ease 0.1s",
            }}
          >
            <h1 className="text-3xl md:text-4xl lg:text-5xl font-semibold tracking-tight leading-tight text-balance">
              {displayTitle}
            </h1>
          </div>

          {/* Headline */}
          {structured?.headline && (
            <div
              style={{
                opacity: entered ? 1 : 0,
                transform: entered ? "translateY(0)" : "translateY(12px)",
                transition: "opacity 0.5s ease 0.25s, transform 0.5s ease 0.25s",
              }}
            >
              <p className="text-base md:text-lg text-muted-foreground leading-relaxed border-l-2 border-foreground pl-4">
                {structured.headline}
              </p>
            </div>
          )}

          {/* Key Points */}
          {allKeyPoints.length > 0 && (
            <div className="space-y-3">
              <div
                className="flex items-center gap-2"
                style={{
                  opacity: entered ? 1 : 0,
                  transition: "opacity 0.4s ease 0.4s",
                }}
              >
                <Lightbulb className="w-3.5 h-3.5 text-muted-foreground" />
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">重點</span>
              </div>
              <div className="space-y-2.5">
                {allKeyPoints.map((point, i) => (
                  <div
                    key={i}
                    className="flex items-start gap-3"
                    style={{
                      opacity: i < keyPointsVisible ? 1 : 0,
                      transform: i < keyPointsVisible ? "translateX(0)" : "translateX(-16px)",
                      transition: "opacity 0.4s ease, transform 0.4s ease",
                    }}
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-foreground mt-2 shrink-0" />
                    <p className="text-sm md:text-base leading-relaxed">{point}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Decisions */}
          {allDecisions.length > 0 && (
            <div className="space-y-3">
              <div
                className="flex items-center gap-2"
                style={{
                  opacity: entered ? 1 : 0,
                  transition: "opacity 0.4s ease 0.5s",
                }}
              >
                <CheckCircle2 className="w-3.5 h-3.5 text-muted-foreground" />
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">決議 / 行動</span>
              </div>
              <div className="space-y-2">
                {allDecisions.map((dec, i) => (
                  <div
                    key={i}
                    className="flex items-start gap-3"
                    style={{
                      opacity: i < decisionsVisible ? 1 : 0,
                      transform: i < decisionsVisible ? "translateX(0)" : "translateX(-16px)",
                      transition: "opacity 0.4s ease, transform 0.4s ease",
                    }}
                  >
                    <CheckCircle2 className="w-4 h-4 text-foreground mt-0.5 shrink-0" />
                    <p className="text-sm md:text-base leading-relaxed font-medium">{dec}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Keywords */}
          {allKeywords.length > 0 && (
            <div className="space-y-3">
              <div
                className="flex items-center gap-2"
                style={{
                  opacity: entered ? 1 : 0,
                  transition: "opacity 0.4s ease 0.6s",
                }}
              >
                <Tag className="w-3.5 h-3.5 text-muted-foreground" />
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">關鍵詞</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {allKeywords.map((kw, i) => (
                  <span
                    key={i}
                    className="inline-flex items-center px-3 py-1 rounded-full border border-foreground text-sm font-medium"
                    style={{
                      opacity: i < keywordsVisible ? 1 : 0,
                      transform: i < keywordsVisible ? "scale(1)" : "scale(0.85)",
                      transition: "opacity 0.35s ease, transform 0.35s ease",
                    }}
                  >
                    {kw}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── 主頁面 ──────────────────────────────────────────────────────────────────

export default function SummaryPresentation() {
  const params = useParams<{ id: string }>();
  const jobId = parseInt(params.id || "0");
  const [, navigate] = useLocation();
  const searchStr = useSearch();
  const searchParams = useMemo(() => new URLSearchParams(searchStr), [searchStr]);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [autoPlaySeconds, setAutoPlaySeconds] = useState(12);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // 語言狀態
  const initialLang = searchParams.get("lang") || "original";
  const [targetLang, setTargetLang] = useState(initialLang);
  const [translating, setTranslating] = useState(false);
  const [translations, setTranslations] = useState<Record<number, TranslatedData>>({});

  const { data: job } = trpc.jobs.get.useQuery({ id: jobId }, { enabled: !!jobId });
  const { data: segments, isLoading } = trpc.jobs.segments.useQuery(
    { jobId },
    { enabled: !!jobId }
  );
  const { data: languages } = trpc.translation.languages.useQuery();

  const translateSegmentMutation = trpc.translation.translateSegment.useMutation();

  const total = segments?.length || 0;

  const goNext = useCallback(() => {
    setCurrentIndex(i => {
      if (i < total - 1) return i + 1;
      setIsPlaying(false);
      return i;
    });
  }, [total]);

  const goPrev = useCallback(() => {
    setCurrentIndex(i => Math.max(0, i - 1));
  }, []);

  // 自動播放
  useEffect(() => {
    if (!isPlaying) {
      if (timerRef.current) clearTimeout(timerRef.current);
      return;
    }
    timerRef.current = setTimeout(() => {
      if (currentIndex < total - 1) {
        setCurrentIndex(i => i + 1);
      } else {
        setIsPlaying(false);
      }
    }, autoPlaySeconds * 1000);
    return () => { if (timerRef.current) clearTimeout(timerRef.current); };
  }, [isPlaying, currentIndex, autoPlaySeconds, total]);

  // 鍵盤導航
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" || e.key === "ArrowDown") { e.preventDefault(); goNext(); }
      if (e.key === "ArrowLeft" || e.key === "ArrowUp") { e.preventDefault(); goPrev(); }
      if (e.key === " ") { e.preventDefault(); setIsPlaying(p => !p); }
      if (e.key === "Escape") navigate(`/jobs/${jobId}/result`);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [goNext, goPrev, jobId, navigate]);

  // 語言切換時自動翻譯所有段落
  useEffect(() => {
    if (targetLang === "original" || !segments || segments.length === 0) return;

    const translateAll = async () => {
      setTranslating(true);
      try {
        for (const seg of segments) {
          if (translations[seg.id]) continue;
          try {
            const result = await translateSegmentMutation.mutateAsync({
              segmentId: seg.id,
              targetLang,
            });
            setTranslations(prev => ({
              ...prev,
              [seg.id]: {
                title: result.translatedTitle,
                summary: result.translatedSummary,
                structured: result.translatedSummaryStructured,
              },
            }));
          } catch {
            // Skip failed segments
          }
        }
      } finally {
        setTranslating(false);
      }
    };

    translateAll();
  }, [targetLang, segments?.length]);

  // 切換語言時清除快取
  const handleLanguageChange = (lang: string) => {
    setTargetLang(lang);
    setTranslations({});
  };

  if (isLoading) {
    return (
      <div className="fixed inset-0 bg-background flex items-center justify-center">
        <div className="text-center space-y-3">
          <div className="w-8 h-8 border-2 border-foreground border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm text-muted-foreground">載入摘要中...</p>
        </div>
      </div>
    );
  }

  if (!segments || segments.length === 0) {
    return (
      <div className="fixed inset-0 bg-background flex items-center justify-center">
        <div className="text-center space-y-4">
          <p className="text-sm text-muted-foreground">尚無摘要資料</p>
          <Button variant="outline" onClick={() => navigate(`/jobs/${jobId}/result`)}>返回結果</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 bg-background overflow-hidden select-none">
      {/* Cards container */}
      <div className="absolute inset-0">
        {segments.map((seg, i) => (
          <SegmentCard
            key={seg.id}
            seg={seg as SegmentData}
            index={i}
            total={total}
            isActive={i === currentIndex}
            translated={translations[seg.id] || null}
          />
        ))}
      </div>

      {/* Top bar */}
      <div className="absolute top-0 left-0 right-0 z-20 flex items-center justify-between px-6 py-4 pt-6">
        <div className="text-xs text-muted-foreground truncate max-w-xs">
          {job?.originalFilename}
        </div>
        <div className="flex items-center gap-2">
          {/* Language selector */}
          <div className="flex items-center gap-1.5 bg-background/80 backdrop-blur-sm rounded-md border border-border px-2 py-1">
            <Globe className="w-3 h-3 text-muted-foreground" />
            <Select value={targetLang} onValueChange={handleLanguageChange}>
              <SelectTrigger className="w-[120px] h-6 text-xs border-none shadow-none p-0 focus:ring-0">
                <SelectValue placeholder="語言" />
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
            {translating && <Loader2 className="w-3 h-3 animate-spin text-muted-foreground" />}
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="h-8 w-8 p-0 text-muted-foreground hover:text-foreground"
            onClick={() => navigate(`/jobs/${jobId}/result`)}
          >
            <X className="w-4 h-4" />
          </Button>
        </div>
      </div>

      {/* Bottom controls */}
      <div className="absolute bottom-0 left-0 right-0 z-20 flex items-center justify-between px-6 py-5">
        {/* Left: prev */}
        <Button
          variant="ghost"
          size="sm"
          className="h-9 w-9 p-0 text-muted-foreground hover:text-foreground disabled:opacity-20"
          onClick={goPrev}
          disabled={currentIndex === 0}
        >
          <ChevronLeft className="w-5 h-5" />
        </Button>

        {/* Center: play controls */}
        <div className="flex items-center gap-4">
          {/* Dot indicators */}
          <div className="flex items-center gap-1.5">
            {segments.map((_, i) => (
              <button
                key={i}
                onClick={() => setCurrentIndex(i)}
                className="transition-all duration-300"
                style={{
                  width: i === currentIndex ? "20px" : "6px",
                  height: "6px",
                  borderRadius: "3px",
                  background: i === currentIndex ? "var(--foreground)" : "var(--muted-foreground)",
                  opacity: i === currentIndex ? 1 : 0.35,
                }}
              />
            ))}
          </div>

          {/* Play/Pause */}
          <Button
            variant="ghost"
            size="sm"
            className="h-9 w-9 p-0 text-muted-foreground hover:text-foreground"
            onClick={() => setIsPlaying(p => !p)}
          >
            {isPlaying
              ? <Pause className="w-4 h-4" />
              : <Play className="w-4 h-4" />
            }
          </Button>

          {/* Auto-play speed selector */}
          {isPlaying && (
            <select
              value={autoPlaySeconds}
              onChange={e => setAutoPlaySeconds(Number(e.target.value))}
              className="text-xs text-muted-foreground bg-transparent border-none outline-none cursor-pointer"
            >
              <option value={8}>8s</option>
              <option value={12}>12s</option>
              <option value={20}>20s</option>
              <option value={30}>30s</option>
            </select>
          )}
        </div>

        {/* Right: next */}
        <Button
          variant="ghost"
          size="sm"
          className="h-9 w-9 p-0 text-muted-foreground hover:text-foreground disabled:opacity-20"
          onClick={goNext}
          disabled={currentIndex === total - 1}
        >
          <ChevronRight className="w-5 h-5" />
        </Button>
      </div>

      {/* Keyboard hint */}
      <div className="absolute bottom-5 left-1/2 -translate-x-1/2 z-10 pointer-events-none">
        <p className="text-[10px] text-muted-foreground/40 tracking-widest">
          ← → 切換　空白鍵 播放/暫停　ESC 返回
        </p>
      </div>
    </div>
  );
}
