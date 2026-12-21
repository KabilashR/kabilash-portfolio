import { lazy, Suspense, useEffect } from "react";
import { Route, Routes, useLocation } from "react-router-dom";
import { Navbar } from "./components/layout/Navbar";
import { BackgroundStage } from "./components/layout/BackgroundStage";
import { Footer } from "./components/layout/Footer";
import { ErrorBoundary } from "./components/ui/ErrorBoundary";

// Route-level code splitting: each page (and its heavy dependencies) loads on demand.
const HomePage = lazy(() => import("./pages/HomePage"));
const ResumePage = lazy(() => import("./pages/ResumePage"));
const ProjectDetailPage = lazy(() => import("./pages/ProjectDetailPage"));
const NotFoundPage = lazy(() => import("./pages/NotFoundPage"));

function ScrollManager() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (hash) {
      // Wait a frame so lazily rendered sections exist before scrolling to them.
      const id = decodeURIComponent(hash.slice(1));
      let tries = 0;
      const seek = () => {
        const el = document.getElementById(id);
        if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
        else if (tries++ < 20) setTimeout(seek, 100);
      };
      requestAnimationFrame(seek);
    } else {
      window.scrollTo({ top: 0 });
    }
  }, [pathname, hash]);
  return null;
}

function PageFallback() {
  return (
    <div className="flex min-h-[70vh] items-center justify-center" role="status" aria-live="polite">
      <div className="h-10 w-10 animate-spin rounded-full border-2 border-white/10 border-t-gold" />
      <span className="sr-only">Loading…</span>
    </div>
  );
}

export default function App() {
  return (
    <div className="relative min-h-screen overflow-x-clip">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-lg focus:bg-platinum focus:px-4 focus:py-2 focus:text-ink">
        Skip to content
      </a>
      <ScrollManager />
      <BackgroundStage />
      <Navbar />
      {/* main and footer suspend together, so the footer never jumps as the page chunk arrives. */}
      <ErrorBoundary>
        <Suspense
          fallback={
            <main id="main">
              <PageFallback />
            </main>
          }
        >
          <main id="main">
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/resume" element={<ResumePage />} />
              <Route path="/projects/:slug" element={<ProjectDetailPage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </main>
          <Footer />
        </Suspense>
      </ErrorBoundary>
    </div>
  );
}
