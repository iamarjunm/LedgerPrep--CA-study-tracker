'use client';

import React, { useRef, useState } from 'react';
import { ArrowUp, X, Sparkles, ChevronRight } from 'lucide-react';
import type {
  AppTab,
  OverallMetrics,
  StudySettings,
  TimetableSlot,
} from '@/types/study';
import {
  QUICK_GUIDE_PROMPTS,
  buildGuideAnswer,
  type GuideAnswer,
  type GuideCard,
} from '@/lib/guide';

export interface MisoGuidePanelProps {
  open: boolean;
  overall: OverallMetrics;
  settings: StudySettings;
  timetable: TimetableSlot[];
  todayStr: string;
  onClose: () => void;
  onOpenTopic: (topicId: string) => void;
  onStudyTopic: (topicId: string) => void;
  onOpenPaper: (paperId: string) => void;
  onNavigate: (tab: AppTab) => void;
}

const TONE_VALUE_CLASS: Record<NonNullable<GuideCard['tone']>, string> = {
  brand: 'text-brand bg-brand-soft',
  amber: 'text-amber bg-amber-soft',
  rust: 'text-rust bg-rust-soft',
  neutral: 'text-ink-secondary bg-surface-subtle',
};

export function MisoGuidePanel({
  open,
  overall,
  settings,
  timetable,
  todayStr,
  onClose,
  onOpenTopic,
  onStudyTopic,
  onOpenPaper,
  onNavigate,
}: MisoGuidePanelProps) {
  const [input, setInput] = useState('');
  const [answers, setAnswers] = useState<GuideAnswer[]>(() => [
    buildGuideAnswer('What next?', overall, settings, timetable, todayStr),
  ]);
  const endRef = useRef<HTMLDivElement | null>(null);

  if (!open) return null;

  const ask = (query: string) => {
    const clean = query.trim();
    if (!clean) return;
    const ans = buildGuideAnswer(clean, overall, settings, timetable, todayStr);
    setAnswers((prev) => [...prev.slice(-4), ans]);
    setInput('');
    window.setTimeout(() => {
      endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }, 30);
  };

  const handleAction = (action: NonNullable<GuideCard['action']>) => {
    if (action.kind === 'open_topic') {
      onOpenTopic(action.target);
    } else if (action.kind === 'study_topic') {
      onStudyTopic(action.target);
    } else if (action.kind === 'open_paper') {
      onOpenPaper(action.target);
    } else if (action.kind === 'navigate') {
      onNavigate(action.target as AppTab);
    }
  };

  return (
    <div className="fixed bottom-32 lg:bottom-5 right-3 sm:right-5 lg:right-[252px] z-40 w-[calc(100vw-24px)] max-w-[330px] card-surface rounded-2xl overflow-hidden flex flex-col max-h-[420px] animate-pop-in shadow-[var(--shadow-pop)]">
      {/* Header */}
      <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-border bg-surface-subtle/60">
        <div className="flex items-center gap-2">
          <Sparkles className="h-3.5 w-3.5 text-brand" strokeWidth={1.85} />
          <span className="text-xs font-semibold tracking-tight">Ask Miso</span>
          <span className="text-[10px] font-mono text-ink-muted">Live Guide</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded-md text-ink-muted hover:text-ink hover:bg-surface-hover transition-colors"
          title="Close guide"
        >
          <X className="h-3.5 w-3.5" strokeWidth={1.75} />
        </button>
      </div>

      {/* Quick Prompt Chips */}
      <div className="flex items-center gap-1.5 px-3 py-2 border-b border-border overflow-x-auto no-scrollbar">
        {QUICK_GUIDE_PROMPTS.map((chip) => (
          <button
            key={chip.id}
            type="button"
            onClick={() => ask(chip.query)}
            className="shrink-0 px-2.5 py-1 rounded-full text-[11px] font-medium bg-surface-subtle border border-border text-ink-secondary hover:border-brand/40 hover:text-brand transition-colors"
          >
            {chip.label}
          </button>
        ))}
      </div>

      {/* Visual Answer Feed */}
      <div className="flex-1 overflow-y-auto px-3 py-3 space-y-3">
        {answers.map((ans) => (
          <div key={ans.id} className="space-y-1.5">
            <div className="text-[11px] font-mono text-ink-muted truncate">
              → {ans.query}
            </div>
            <div className="text-xs font-semibold text-ink leading-snug">
              {ans.headline}
            </div>
            <div className="space-y-1.5">
              {ans.cards.map((card, i) => (
                <div
                  key={`${ans.id}-${i}`}
                  className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-bg border border-border"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-ink truncate">
                      {card.label}
                    </div>
                    {card.sublabel ? (
                      <div className="text-[10px] font-mono text-ink-muted truncate mt-0.5">
                        {card.sublabel}
                      </div>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      className={`font-mono text-[11px] font-semibold tabular-nums px-1.5 py-0.5 rounded ${
                        TONE_VALUE_CLASS[card.tone ?? 'neutral']
                      }`}
                    >
                      {card.value}
                    </span>
                    {card.action ? (
                      <button
                        type="button"
                        onClick={() => handleAction(card.action!)}
                        className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-brand hover:underline"
                      >
                        {card.action.label}
                        <ChevronRight className="h-3 w-3" />
                      </button>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
        <div ref={endRef} />
      </div>

      {/* Input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          ask(input);
        }}
        className="flex items-center gap-1.5 p-2 border-t border-border bg-surface"
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about P3, weak spots, plan…"
          className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-bg border border-border text-xs text-ink placeholder:text-ink-muted focus:outline-none focus:border-brand"
        />
        <button
          type="submit"
          className="h-7 w-7 shrink-0 rounded-lg bg-brand text-brand-fg flex items-center justify-center hover:bg-brand-hover transition-colors"
          title="Ask"
        >
          <ArrowUp className="h-3.5 w-3.5" strokeWidth={2} />
        </button>
      </form>
    </div>
  );
}
