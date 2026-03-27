import { useAuth } from "@/_core/hooks/useAuth";
import { getLoginUrl } from "@/const";
import { Button } from "@/components/ui/button";
import { Link, useLocation } from "wouter";
import { Scissors, History, Upload, LogOut, LogIn } from "lucide-react";

interface LayoutProps {
  children: React.ReactNode;
}

export default function Layout({ children }: LayoutProps) {
  const { user, isAuthenticated, logout } = useAuth();
  const [location] = useLocation();

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      {/* Top Navigation */}
      <header className="border-b border-border sticky top-0 z-50 bg-background/95 backdrop-blur-sm">
        <div className="container flex items-center justify-between h-14">
          {/* Logo */}
          <Link href="/" className="flex items-center gap-2 group">
            <div className="w-7 h-7 bg-foreground rounded-md flex items-center justify-center">
              <Scissors className="w-4 h-4 text-background" />
            </div>
            <span className="font-semibold text-sm tracking-tight">逐字稿切割器</span>
          </Link>

          {/* Nav Links */}
          <nav className="hidden md:flex items-center gap-1">
            <Link href="/upload">
              <Button
                variant="ghost"
                size="sm"
                className={`text-sm font-normal gap-1.5 ${location === "/upload" ? "text-foreground" : "text-muted-foreground"}`}
              >
                <Upload className="w-3.5 h-3.5" />
                上傳
              </Button>
            </Link>
            {isAuthenticated && (
              <Link href="/history">
                <Button
                  variant="ghost"
                  size="sm"
                  className={`text-sm font-normal gap-1.5 ${location === "/history" ? "text-foreground" : "text-muted-foreground"}`}
                >
                  <History className="w-3.5 h-3.5" />
                  歷史記錄
                </Button>
              </Link>
            )}
          </nav>

          {/* Auth */}
          <div className="flex items-center gap-2">
            {isAuthenticated ? (
              <div className="flex items-center gap-3">
                <span className="text-xs text-muted-foreground hidden sm:block truncate max-w-[120px]">
                  {user?.name || user?.email}
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={logout}
                  className="text-muted-foreground hover:text-foreground gap-1.5"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden sm:block text-xs">登出</span>
                </Button>
              </div>
            ) : (
              <Button
                size="sm"
                className="text-xs gap-1.5"
                onClick={() => (window.location.href = getLoginUrl())}
              >
                <LogIn className="w-3.5 h-3.5" />
                登入
              </Button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1">
        {children}
      </main>

      {/* Footer */}
      <footer className="border-t border-border py-6">
        <div className="container flex items-center justify-between text-xs text-muted-foreground">
          <span>逐字稿智慧切割器</span>
          <span>AI 驅動的會議主題分析</span>
        </div>
      </footer>
    </div>
  );
}
