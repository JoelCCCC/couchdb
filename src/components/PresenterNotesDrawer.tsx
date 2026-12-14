import { AnimatePresence, motion } from 'framer-motion';
import {
  BookOpen,
  CheckCircle2,
  HelpCircle,
  Lightbulb,
  MousePointerClick,
  X,
} from 'lucide-react';
import { useState } from 'react';
import type { ChapterMeta } from '../data/chapters';

export function PresenterNotesDrawer({
  open,
  onClose,
  chapter,
}: {
  open: boolean;
  onClose: () => void;
  chapter: ChapterMeta;
}) {
  const [checkedCues, setCheckedCues] = useState<Record<string, boolean>>({});
  const [openQaIdx, setOpenQaIdx] = useState<number | null>(0);

  const toggleCue = (key: string) => {
    setCheckedCues((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 z-40 bg-black/55 backdrop-blur-[2px]"
          />
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 28, stiffness: 280 }}
            className="fixed top-0 right-0 z-50 flex h-full w-full max-w-lg flex-col border-l border-slate-700/80 bg-slate-950/95 shadow-2xl shadow-black"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/20 text-amber-300 border border-amber-500/30">
                  <BookOpen className="h-4 w-4" />
                </div>
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-amber-300">
                    Presenter Notes · Ch {chapter.id}
                  </div>
                  <div className="text-sm font-bold text-slate-100">{chapter.title}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close presenter notes"
                className="cursor-pointer rounded-lg border border-slate-800 bg-slate-900 p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 space-y-5 overflow-y-auto p-5">
              {/* Section A: Beginner Analogy */}
              <section className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-300">
                  <Lightbulb className="h-4 w-4" />
                  Beginner Real-World Analogy
                </div>
                <h4 className="mt-2 text-sm font-bold text-slate-100">
                  {chapter.notes.analogyTitle}
                </h4>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-300">
                  {chapter.notes.analogyText}
                </p>
              </section>

              {/* Section B: Step-by-Step Live Demo Cues */}
              <section className="rounded-2xl border border-sky-500/30 bg-sky-500/5 p-4">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-sky-300">
                  <MousePointerClick className="h-4 w-4" />
                  What to Click & Point Out Live
                </div>
                <ul className="mt-3 space-y-2.5">
                  {chapter.notes.demoCues.map((cue, idx) => {
                    const key = `${chapter.id}-${idx}`;
                    const done = !!checkedCues[key];
                    return (
                      <li key={key}>
                        <button
                          type="button"
                          onClick={() => toggleCue(key)}
                          className={`flex w-full cursor-pointer items-start gap-2.5 rounded-xl border p-2.5 text-left text-xs leading-relaxed transition ${
                            done
                              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200 line-through decoration-emerald-400/60'
                              : 'border-slate-800 bg-slate-900/70 text-slate-200 hover:border-sky-500/40'
                          }`}
                        >
                          <CheckCircle2
                            className={`mt-0.5 h-4 w-4 shrink-0 ${
                              done ? 'text-emerald-400' : 'text-slate-500'
                            }`}
                          />
                          <span>
                            <strong className="mr-1 font-mono text-sky-300">{idx + 1}.</strong>
                            {cue}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>

              {/* Section C: Likely Professor / Student Q&A */}
              <section className="rounded-2xl border border-violet-500/30 bg-violet-500/5 p-4">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-violet-300">
                  <HelpCircle className="h-4 w-4" />
                  Likely Professor & Student Q&A
                </div>
                <div className="mt-3 space-y-2">
                  {chapter.notes.qa.map((item, idx) => {
                    const isOpen = openQaIdx === idx;
                    return (
                      <div
                        key={item.question}
                        className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900/80"
                      >
                        <button
                          type="button"
                          onClick={() => setOpenQaIdx(isOpen ? null : idx)}
                          className="flex w-full cursor-pointer items-center justify-between gap-2 px-3.5 py-2.5 text-left text-xs font-semibold text-slate-100 hover:bg-slate-800/60"
                        >
                          <span>{item.question}</span>
                          <span className="font-mono text-violet-300">{isOpen ? '−' : '+'}</span>
                        </button>
                        {isOpen && (
                          <div className="border-t border-slate-800 bg-slate-950/60 px-3.5 py-2.5 text-xs leading-relaxed text-slate-300">
                            {item.answer}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            </div>

            {/* Footer hint */}
            <div className="border-t border-slate-800 px-5 py-3 text-center text-[11px] text-slate-400">
              Press <kbd className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 font-mono text-slate-200">N</kbd> anytime to toggle Presenter Notes
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
