import { AnimatePresence, motion } from 'framer-motion';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Minimize2,
} from 'lucide-react';
import { type ReactNode, useEffect, useState } from 'react';
import { CHAPTERS } from '../data/chapters';
import { PresenterNotesDrawer } from './PresenterNotesDrawer';

function CouchMarkSvg() {
  return (
    <svg viewBox="0 0 36 36" className="h-8 w-8 shrink-0" aria-hidden="true">
      <defs>
        <linearGradient id="couchGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#f43f5e" />
          <stop offset="100%" stopColor="#f97316" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="32" height="32" rx="9" fill="url(#couchGrad)" opacity="0.18" stroke="url(#couchGrad)" strokeWidth="1.5" />
      {/* Stylized minimalist Couch silhouette */}
      <rect x="8" y="13" width="20" height="8" rx="3" fill="url(#couchGrad)" />
      <rect x="6" y="17" width="4.5" height="8" rx="2" fill="#fb7185" />
      <rect x="25.5" y="17" width="4.5" height="8" rx="2" fill="#fb7185" />
      <rect x="9.5" y="21" width="17" height="4" rx="1.5" fill="#fda4af" />
      <line x1="10" y1="25.5" x2="10" y2="28" stroke="#f43f5e" strokeWidth="2" strokeLinecap="round" />
      <line x1="26" y1="25.5" x2="26" y2="28" stroke="#f43f5e" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function PresentationShell({
  activeChapter,
  onSelectChapter,
  children,
}: {
  activeChapter: number;
  onSelectChapter: (chapterId: number) => void;
  children: ReactNode;
}) {
  const [notesOpen, setNotesOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const chapterMeta = CHAPTERS[activeChapter - 1] ?? CHAPTERS[0];

  // Track browser fullscreen state
  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Keyboard shortcuts: Left/Right, 1-9, N (ignored when typing in inputs)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (activeChapter < CHAPTERS.length) onSelectChapter(activeChapter + 1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (activeChapter > 1) onSelectChapter(activeChapter - 1);
      } else if (e.key >= '1' && e.key <= '9') {
        const num = Number.parseInt(e.key, 10);
        if (num >= 1 && num <= CHAPTERS.length) {
          e.preventDefault();
          onSelectChapter(num);
        }
      } else if (e.key === 'n' || e.key === 'N') {
        e.preventDefault();
        setNotesOpen((prev) => !prev);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeChapter, onSelectChapter]);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  return (
    <div className="flex min-h-screen flex-col">
      {/* Top Presentation Header */}
      <header className="sticky top-0 z-30 border-b border-slate-800/90 bg-slate-950/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-2.5 md:px-6">
          {/* Brand */}
          <button
            type="button"
            onClick={() => onSelectChapter(1)}
            className="flex cursor-pointer items-center gap-2.5 text-left"
          >
            <CouchMarkSvg />
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-extrabold tracking-tight text-white">
                  Apache CouchDB
                </span>
                <span className="hidden sm:inline-block rounded-md border border-rose-500/35 bg-rose-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-rose-300">
                  LIVE DEMO
                </span>
              </div>
              <div className="text-[11px] text-slate-400">
                Interactive Distributed Systems Guide
              </div>
            </div>
          </button>

          {/* Chapter Pills 1-9 */}
          <nav
            aria-label="Chapter navigation"
            className="flex items-center gap-1 overflow-x-auto rounded-xl border border-slate-800 bg-slate-900/80 p-1"
          >
            {CHAPTERS.map((ch) => {
              const isActive = ch.id === activeChapter;
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => onSelectChapter(ch.id)}
                  title={`Ch ${ch.id}: ${ch.title}`}
                  className={`relative flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold transition ${
                    isActive
                      ? 'bg-gradient-to-r from-rose-600 to-orange-500 text-white shadow-md shadow-rose-950/50'
                      : 'text-slate-400 hover:bg-slate-800 hover:text-slate-100'
                  }`}
                >
                  <span className="font-mono">{ch.id}</span>
                  {isActive && (
                    <span className="hidden lg:inline whitespace-nowrap">
                      {ch.shortTitle}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right controls: Presenter Notes + Fullscreen */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setNotesOpen((prev) => !prev)}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                notesOpen
                  ? 'border-amber-400/60 bg-amber-500/20 text-amber-200'
                  : 'border-slate-700 bg-slate-900 text-slate-200 hover:border-amber-500/40 hover:text-amber-200'
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Notes</span>
              <kbd className="rounded bg-slate-800 px-1 py-0.5 font-mono text-[10px] text-slate-300">
                N
              </kbd>
            </button>

            <button
              type="button"
              onClick={toggleFullscreen}
              title="Toggle Fullscreen"
              className="inline-flex cursor-pointer items-center justify-center rounded-xl border border-slate-700 bg-slate-900 p-2 text-slate-300 transition hover:border-slate-600 hover:bg-slate-800 hover:text-white"
            >
              {isFullscreen ? (
                <Minimize2 className="h-4 w-4" />
              ) : (
                <Maximize2 className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Stage */}
      <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col px-4 py-5 md:px-6 md:py-6">
        {/* Chapter Heading Banner */}
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded-full border border-rose-500/35 bg-rose-500/15 px-2.5 py-0.5 font-mono text-[11px] font-bold text-rose-300">
                CHAPTER {chapterMeta.id} / {CHAPTERS.length}
              </span>
              <span className="rounded-full border border-slate-700 bg-slate-900 px-2.5 py-0.5 text-[11px] font-semibold text-slate-300">
                {chapterMeta.tag}
              </span>
            </div>
            <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-white md:text-3xl">
              {chapterMeta.title}
            </h1>
            <p className="mt-1 max-w-3xl text-sm text-slate-300 md:text-base">
              {chapterMeta.subtitle}
            </p>
          </div>
        </div>

        {/* Animated Scene Container */}
        <AnimatePresence mode="wait">
          <motion.div
            key={activeChapter}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
            className="flex-1"
          >
            {children}
          </motion.div>
        </AnimatePresence>
      </main>

      {/* Bottom Prev / Next Presentation Footer */}
      <footer className="sticky bottom-0 z-20 border-t border-slate-800/90 bg-slate-950/92 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-2.5 md:px-6">
          <button
            type="button"
            disabled={activeChapter <= 1}
            onClick={() => onSelectChapter(activeChapter - 1)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-200 transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-35"
          >
            <ChevronLeft className="h-4 w-4" />
            <span>Prev</span>
          </button>

          <div className="hidden md:flex items-center gap-4 text-[11px] text-slate-400">
            <span>
              <kbd className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 font-mono text-slate-200">
                ←
              </kbd>{' '}
              <kbd className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 font-mono text-slate-200">
                →
              </kbd>{' '}
              Navigate
            </span>
            <span>
              <kbd className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 font-mono text-slate-200">
                1
              </kbd>
              –
              <kbd className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 font-mono text-slate-200">
                9
              </kbd>{' '}
              Jump
            </span>
            <span>
              <kbd className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 font-mono text-slate-200">
                N
              </kbd>{' '}
              Presenter Notes
            </span>
          </div>

          <button
            type="button"
            disabled={activeChapter >= CHAPTERS.length}
            onClick={() => onSelectChapter(activeChapter + 1)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-rose-500/40 bg-gradient-to-r from-rose-600 to-orange-500 px-4 py-2 text-xs font-bold text-white shadow-md shadow-rose-950/40 transition hover:from-rose-500 hover:to-orange-400 disabled:cursor-not-allowed disabled:opacity-35"
          >
            <span>
              {activeChapter < CHAPTERS.length
                ? `Next: ${CHAPTERS[activeChapter].shortTitle}`
                : 'End of Deck'}
            </span>
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </footer>

      <PresenterNotesDrawer
        open={notesOpen}
        onClose={() => setNotesOpen(false)}
        chapter={chapterMeta}
      />
    </div>
  );
}
