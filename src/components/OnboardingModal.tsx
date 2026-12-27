'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  ConfidenceScore,
  ExamLevel,
  GroupScope,
  StudySettings,
  Topic,
  TrackingMode,
} from '@/types/study';
import { ATTEMPT_LABELS, PAPERS, UPCOMING_ATTEMPTS } from '@/data';
import {
  computeEffectiveMastery,
  computeTopicMetrics,
  formatPct,
} from '@/lib/scoring';
import { formatChapterRef } from '@/lib/chapters';
import {
  AbcBadge,
  ConfidenceDots,
  DeltaBadge,
  ProgressRing,
  StudyCountStepper,
} from './ui/primitives';

export interface OnboardingModalProps {
  open: boolean;
  initialSettings: StudySettings;
  topicsByExam: Record<ExamLevel, Topic[]>;
  onClose: () => void;
  onComplete: (payload: {
    settings: StudySettings;
    calibratedTopics: Topic[];
    useSampleData?: boolean;
  }) => void;
}

type StepNumber = 1 | 2 | 3;

const SLOT_DURATIONS = [45, 60, 90, 120] as const;

const STEP_META: { step: StepNumber; label: string }[] = [
  { step: 1, label: 'Target' },
  { step: 2, label: 'Scoring' },
  { step: 3, label: 'Calibrate' },
];

const GROUP_OPTIONS: { id: GroupScope; label: string }[] = [
  { id: 'both', label: 'Both Groups' },
  { id: 'G1', label: 'Group I' },
  { id: 'G2', label: 'Group II' },
];

export function OnboardingModal({
  open,
  initialSettings,
  topicsByExam,
  onClose,
  onComplete,
}: OnboardingModalProps) {
  if (!open) return null;

  return (
    <OnboardingModalContent
      initialSettings={initialSettings}
      topicsByExam={topicsByExam}
      onClose={onClose}
      onComplete={onComplete}
    />
  );
}

function OnboardingModalContent({
  initialSettings,
  topicsByExam,
  onClose,
  onComplete,
}: Omit<OnboardingModalProps, 'open'>) {
  const [step, setStep] = useState<StepNumber>(1);
  const [draftSettings, setDraftSettings] = useState<StudySettings>(() => ({
    ...initialSettings,
  }));
  const [draftTopics, setDraftTopics] = useState<Record<ExamLevel, Topic[]>>(() => ({
    ca_inter: topicsByExam.ca_inter.map((t) => ({
      ...t,
      last10Marks: [...t.last10Marks],
    })),
    ca_final: topicsByExam.ca_final.map((t) => ({
      ...t,
      last10Marks: [...t.last10Marks],
    })),
  }));
  const [paperFilter, setPaperFilter] = useState<string>('A');

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  const scopedPapers = useMemo(
    () =>
      PAPERS[draftSettings.exam].filter(
        (p) =>
          draftSettings.groupScope === 'both' || p.group === draftSettings.groupScope
      ),
    [draftSettings.exam, draftSettings.groupScope]
  );

  const paperCodeMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of PAPERS[draftSettings.exam]) {
      map.set(p.id, p.code);
    }
    return map;
  }, [draftSettings.exam]);

  const effectiveFilter = useMemo(() => {
    if (paperFilter === 'A' || paperFilter === 'ALL') return paperFilter;
    return scopedPapers.some((p) => p.id === paperFilter) ? paperFilter : 'A';
  }, [paperFilter, scopedPapers]);

  const liveMetrics = useMemo(
    () => computeTopicMetrics(draftTopics[draftSettings.exam], draftSettings),
    [draftTopics, draftSettings]
  );

  const summary = useMemo(() => {
    const readinessPct = liveMetrics.reduce((acc, m) => acc + m.earnedScopePct, 0);
    const touchedCount = liveMetrics.filter((m) => m.topic.timesStudied >= 1).length;
    const tierAMetrics = liveMetrics.filter((m) => m.topic.abcTier === 'A');
    const tierADone = tierAMetrics.filter((m) => m.topic.timesStudied >= 1).length;
    return {
      readinessPct: Math.min(100, Math.max(0, readinessPct)),
      touchedCount,
      totalCount: liveMetrics.length,
      tierADone,
      tierATotal: tierAMetrics.length,
    };
  }, [liveMetrics]);

  const visibleMetrics = useMemo(() => {
    const list =
      effectiveFilter === 'A'
        ? liveMetrics.filter((m) => m.topic.abcTier === 'A')
        : effectiveFilter === 'ALL'
          ? liveMetrics
          : liveMetrics.filter((m) => m.topic.paperId === effectiveFilter);
    return [...list].sort((a, b) => b.topic.weightPct - a.topic.weightPct);
  }, [liveMetrics, effectiveFilter]);

  // Mode comparison preview values from actual scoring engine
  const confLowPct = Math.round(computeEffectiveMastery(1, 2, 'confidence') * 100);
  const confHighPct = Math.round(computeEffectiveMastery(1, 5, 'confidence') * 100);
  const compPass1Pct = Math.round(computeEffectiveMastery(1, null, 'completion') * 100);
  const compPass2Pct = Math.round(computeEffectiveMastery(2, null, 'completion') * 100);
  const compPass3Pct = Math.round(computeEffectiveMastery(3, null, 'completion') * 100);

  const updateExam = (exam: ExamLevel) => {
    const upcoming = UPCOMING_ATTEMPTS[exam][0];
    setDraftSettings((prev) => ({
      ...prev,
      exam,
      targetAttemptLabel: upcoming?.label ?? prev.targetAttemptLabel,
      examDate: upcoming?.examDate ?? prev.examDate,
      selectedPaperId: PAPERS[exam][0]?.id ?? prev.selectedPaperId,
    }));
    setPaperFilter('A');
  };

  const updateTopicField = (
    topicId: string,
    patch: { timesStudied?: number; confidence?: ConfidenceScore | null }
  ) => {
    const exam = draftSettings.exam;
    setDraftTopics((prev) => ({
      ...prev,
      [exam]: prev[exam].map((t) => (t.id === topicId ? { ...t, ...patch } : t)),
    }));
  };

  const handleBulkSetVisible = (count: number) => {
    const ids = new Set(visibleMetrics.map((m) => m.topic.id));
    const exam = draftSettings.exam;
    setDraftTopics((prev) => ({
      ...prev,
      [exam]: prev[exam].map((t) =>
        ids.has(t.id)
          ? {
              ...t,
              timesStudied: count,
              confidence: count === 0 ? null : t.confidence,
            }
          : t
      ),
    }));
  };

  const handleStartBlank = () => {
    const exam = draftSettings.exam;
    const blankTopics = draftTopics[exam].map((t) => ({
      ...t,
      timesStudied: 0,
      confidence: null,
      lastStudied: null,
    }));
    onComplete({
      settings: draftSettings,
      calibratedTopics: blankTopics,
      useSampleData: false,
    });
  };

  const handleUseDemo = () => {
    onComplete({
      settings: draftSettings,
      calibratedTopics: draftTopics[draftSettings.exam],
      useSampleData: true,
    });
  };

  const handleFinish = () => {
    onComplete({
      settings: draftSettings,
      calibratedTopics: draftTopics[draftSettings.exam],
      useSampleData: false,
    });
  };

  const attemptSpan = (exam: ExamLevel) => {
    const labels = ATTEMPT_LABELS[exam];
    return labels.length >= 2 ? `${labels[0]} – ${labels[labels.length - 1]}` : '';
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="LedgerPrep setup and calibration"
    >
      <div
        className="fixed inset-0 bg-ink/30 backdrop-blur-[2px] dark:bg-black/65"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="animate-pop-in relative z-10 flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-[var(--shadow-pop)]">
        {/* Top Hairline Step Progress */}
        <div className="h-[3px] w-full shrink-0 bg-surface-subtle">
          <div
            className="h-full bg-brand transition-[width] duration-300 ease-out"
            style={{ width: `${(step / 3) * 100}%` }}
          />
        </div>

        {/* Header */}
        <header className="flex shrink-0 items-center justify-between gap-4 border-b border-border px-5 py-3.5 sm:px-6">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-mono text-[10px] font-medium text-ink-muted tabular-nums">
                0{step} / 03
              </span>
              <div className="flex items-center gap-1">
                {STEP_META.map((item) => {
                  const active = step === item.step;
                  const done = step > item.step;
                  return (
                    <button
                      key={item.step}
                      type="button"
                      onClick={() => setStep(item.step)}
                      className={`cursor-pointer rounded px-1.5 py-0.5 text-[10px] font-medium transition-colors ${
                        active
                          ? 'bg-brand-soft text-brand'
                          : done
                            ? 'text-ink-secondary hover:bg-surface-hover'
                            : 'text-ink-muted hover:text-ink-secondary'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>
            <h2 className="mt-1 text-base font-semibold tracking-tight text-ink sm:text-lg">
              {step === 1
                ? 'Exam & Target'
                : step === 2
                  ? 'Scoring Mode'
                  : 'Quick Calibration'}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close setup"
            className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-md border border-border bg-surface text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink"
          >
            <X size={15} strokeWidth={1.75} />
          </button>
        </header>

        {/* Step Body */}
        <div
          className={`min-h-0 flex-1 ${
            step === 3 ? 'flex flex-col overflow-hidden' : 'overflow-y-auto px-5 py-5 sm:px-6'
          }`}
        >
          {step === 1 ? (
            <div className="space-y-5">
              {/* Exam Cards */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {(['ca_inter', 'ca_final'] as ExamLevel[]).map((exam) => {
                  const active = draftSettings.exam === exam;
                  const isInter = exam === 'ca_inter';
                  return (
                    <button
                      key={exam}
                      type="button"
                      onClick={() => updateExam(exam)}
                      className={`group flex cursor-pointer flex-col items-start rounded-xl border p-4 text-left transition-all ${
                        active
                          ? 'border-brand/45 bg-brand-soft/45'
                          : 'border-border bg-bg/50 hover:border-border-strong hover:bg-surface-subtle'
                      }`}
                    >
                      <div className="flex w-full items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold tracking-tight text-ink">
                            {isInter ? 'CA Inter' : 'CA Final'}
                          </span>
                          {isInter ? (
                            <span className="rounded border border-brand/25 bg-brand-soft px-1.5 py-[1px] font-mono text-[9px] font-semibold uppercase tracking-[0.06em] text-brand">
                              Focus
                            </span>
                          ) : null}
                        </div>
                        <span
                          className={`inline-flex h-4 w-4 items-center justify-center rounded-full border transition-colors ${
                            active
                              ? 'border-brand bg-brand text-brand-fg'
                              : 'border-border-strong bg-surface'
                          }`}
                        >
                          {active ? <Check size={10} strokeWidth={2.5} /> : null}
                        </span>
                      </div>
                      <div className="mt-2.5 flex items-center gap-2 font-mono text-[11px] text-ink-secondary tabular-nums">
                        <span>6 Papers</span>
                        <span className="text-border-strong">·</span>
                        <span>100m each</span>
                      </div>
                      <div className="mt-1 font-mono text-[10px] text-ink-muted tabular-nums">
                        {attemptSpan(exam)}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Group Scope */}
              <div className="space-y-2">
                <div className="text-[11px] font-medium uppercase tracking-[0.06em] text-ink-muted">
                  Group Scope
                </div>
                <div className="grid grid-cols-3 gap-1 rounded-lg border border-border bg-surface-subtle p-1">
                  {GROUP_OPTIONS.map((opt) => {
                    const active = draftSettings.groupScope === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          setDraftSettings((prev) => ({ ...prev, groupScope: opt.id }))
                        }
                        className={`cursor-pointer rounded-md py-1.5 text-xs font-medium transition-all ${
                          active
                            ? 'border border-border bg-surface text-ink shadow-xs'
                            : 'border border-transparent text-ink-muted hover:text-ink'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Upcoming Attempt + Date */}
              <div className="space-y-2">
                <div className="text-[11px] font-medium uppercase tracking-[0.06em] text-ink-muted">
                  Target Attempt
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {UPCOMING_ATTEMPTS[draftSettings.exam].map((attempt) => {
                    const active = draftSettings.targetAttemptLabel === attempt.label;
                    return (
                      <button
                        key={attempt.label}
                        type="button"
                        onClick={() =>
                          setDraftSettings((prev) => ({
                            ...prev,
                            targetAttemptLabel: attempt.label,
                            examDate: attempt.examDate,
                          }))
                        }
                        className={`cursor-pointer rounded-lg border px-3 py-1.5 font-mono text-xs font-medium tabular-nums transition-colors ${
                          active
                            ? 'border-brand/35 bg-brand-soft text-brand'
                            : 'border-border bg-surface text-ink-secondary hover:border-border-strong hover:text-ink'
                        }`}
                      >
                        {attempt.label}
                      </button>
                    );
                  })}

                  <input
                    type="date"
                    aria-label="Exam date"
                    value={draftSettings.examDate}
                    onChange={(e) =>
                      setDraftSettings((prev) => ({ ...prev, examDate: e.target.value }))
                    }
                    className="rounded-lg border border-border bg-bg px-2.5 py-1.5 font-mono text-xs text-ink outline-none tabular-nums transition-colors focus:border-border-strong focus:bg-surface sm:ml-auto"
                  />
                </div>
              </div>

              {/* Daily Hours & Slot Duration */}
              <div className="grid grid-cols-1 gap-4 rounded-xl border border-border bg-bg/60 p-4 sm:grid-cols-2">
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="onboarding-daily-hours"
                      className="text-[11px] font-medium uppercase tracking-[0.06em] text-ink-muted"
                    >
                      Daily Hours
                    </label>
                    <span className="font-mono text-sm font-semibold text-ink tabular-nums">
                      {draftSettings.dailyHours}h / day
                    </span>
                  </div>
                  <input
                    id="onboarding-daily-hours"
                    type="range"
                    min={2}
                    max={12}
                    step={0.5}
                    value={draftSettings.dailyHours}
                    onChange={(e) =>
                      setDraftSettings((prev) => ({
                        ...prev,
                        dailyHours: Number(e.target.value),
                      }))
                    }
                    className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-border accent-[var(--brand)]"
                  />
                  <div className="flex justify-between font-mono text-[10px] text-ink-muted tabular-nums">
                    <span>2h</span>
                    <span>7h</span>
                    <span>12h</span>
                  </div>
                </div>

                <div className="space-y-2.5">
                  <div className="text-[11px] font-medium uppercase tracking-[0.06em] text-ink-muted">
                    Slot Length
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {SLOT_DURATIONS.map((mins) => {
                      const active = draftSettings.slotMinutes === mins;
                      return (
                        <button
                          key={mins}
                          type="button"
                          onClick={() =>
                            setDraftSettings((prev) => ({ ...prev, slotMinutes: mins }))
                          }
                          className={`cursor-pointer rounded-md border py-2 font-mono text-xs font-medium tabular-nums transition-colors ${
                            active
                              ? 'border-brand/35 bg-brand-soft text-brand'
                              : 'border-border bg-surface text-ink-secondary hover:border-border-strong hover:text-ink'
                          }`}
                        >
                          {mins}m
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          ) : step === 2 ? (
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              {(
                [
                  {
                    id: 'confidence' as TrackingMode,
                    title: 'Confidence + PYQ',
                    badge: 'Recommended',
                    formula: 'PYQ × Passes × Confidence',
                  },
                  {
                    id: 'completion' as TrackingMode,
                    title: 'Pure PYQ %',
                    badge: null,
                    formula: 'PYQ × Passes',
                  },
                ] as const
              ).map((option) => {
                const active = draftSettings.trackingMode === option.id;
                const isConf = option.id === 'confidence';
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() =>
                      setDraftSettings((prev) => ({ ...prev, trackingMode: option.id }))
                    }
                    className={`flex cursor-pointer flex-col rounded-xl border p-4 text-left transition-all ${
                      active
                        ? 'border-brand/45 bg-brand-soft/40'
                        : 'border-border bg-bg/50 hover:border-border-strong hover:bg-surface-subtle'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold tracking-tight text-ink">
                          {option.title}
                        </span>
                        {option.badge ? (
                          <span className="rounded border border-brand/25 bg-brand-soft px-1.5 py-[1px] font-mono text-[9px] font-semibold uppercase tracking-[0.05em] text-brand">
                            {option.badge}
                          </span>
                        ) : null}
                      </div>
                      <span
                        className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition-colors ${
                          active
                            ? 'border-brand bg-brand text-brand-fg'
                            : 'border-border-strong bg-surface'
                        }`}
                      >
                        {active ? <Check size={10} strokeWidth={2.5} /> : null}
                      </span>
                    </div>

                    <div className="mt-3 inline-flex self-start rounded-md border border-border bg-surface px-2 py-1 font-mono text-[10px] font-medium text-ink-secondary">
                      {option.formula}
                    </div>

                    {/* Crisp Visual Preview */}
                    <div className="mt-4 w-full space-y-2.5 rounded-lg border border-border bg-surface p-3">
                      {isConf ? (
                        <>
                          <div className="space-y-1">
                            <div className="flex items-center justify-between font-mono text-[10px] tabular-nums">
                              <span className="text-ink-muted">1× · 2/5 conf</span>
                              <span className="font-semibold text-amber">
                                {confLowPct}%
                              </span>
                            </div>
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-subtle">
                              <div
                                className="h-full rounded-full bg-amber"
                                style={{ width: `${confLowPct}%` }}
                              />
                            </div>
                          </div>
                          <div className="space-y-1">
                            <div className="flex items-center justify-between font-mono text-[10px] tabular-nums">
                              <span className="text-ink-muted">1× · 5/5 conf</span>
                              <span className="font-semibold text-brand">
                                {confHighPct}%
                              </span>
                            </div>
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-subtle">
                              <div
                                className="h-full rounded-full bg-brand"
                                style={{ width: `${confHighPct}%` }}
                              />
                            </div>
                          </div>
                        </>
                      ) : (
                        <>
                          {[
                            { label: '1× pass', pct: compPass1Pct },
                            { label: '2× passes', pct: compPass2Pct },
                            { label: '3× passes', pct: compPass3Pct },
                          ].map((row) => (
                            <div key={row.label} className="flex items-center gap-2">
                              <span className="w-16 shrink-0 font-mono text-[10px] text-ink-muted">
                                {row.label}
                              </span>
                              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-subtle">
                                <div
                                  className="h-full rounded-full bg-brand"
                                  style={{ width: `${row.pct}%` }}
                                />
                              </div>
                              <span className="w-8 shrink-0 text-right font-mono text-[10px] font-semibold text-ink tabular-nums">
                                {row.pct}%
                              </span>
                            </div>
                          ))}
                        </>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <>
              {/* Live Ring Header */}
              <div className="shrink-0 space-y-3 border-b border-border bg-bg/60 px-5 py-3.5 sm:px-6">
                <div className="flex items-center gap-3.5">
                  <ProgressRing
                    value={summary.readinessPct}
                    size={58}
                    strokeWidth={5}
                    label={`${Math.round(summary.readinessPct)}%`}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-lg font-semibold tracking-tight text-ink tabular-nums">
                        {formatPct(summary.readinessPct)}
                      </span>
                      <span className="rounded border border-border bg-surface px-1.5 py-[1px] font-mono text-[9px] font-medium uppercase tracking-[0.05em] text-ink-secondary">
                        {draftSettings.trackingMode === 'confidence'
                          ? 'Conf + PYQ'
                          : 'Pure PYQ'}
                      </span>
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2 font-mono text-[11px] text-ink-muted tabular-nums">
                      <span>
                        {summary.touchedCount}/{summary.totalCount} studied
                      </span>
                      <span className="text-border-strong">·</span>
                      <span>
                        {summary.tierADone}/{summary.tierATotal} A-tier
                      </span>
                    </div>
                  </div>
                </div>

                {/* Paper Filter Chips */}
                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                  <button
                    type="button"
                    onClick={() => setPaperFilter('A')}
                    className={`shrink-0 cursor-pointer rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      effectiveFilter === 'A'
                        ? 'border-rust/30 bg-rust-soft text-rust'
                        : 'border-border bg-surface text-ink-secondary hover:border-border-strong hover:text-ink'
                    }`}
                  >
                    All A-Tier
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaperFilter('ALL')}
                    className={`shrink-0 cursor-pointer rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      effectiveFilter === 'ALL'
                        ? 'border-border-strong bg-surface-hover text-ink'
                        : 'border-border bg-surface text-ink-secondary hover:border-border-strong hover:text-ink'
                    }`}
                  >
                    All ({summary.totalCount})
                  </button>
                  {scopedPapers.map((p) => {
                    const active = effectiveFilter === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setPaperFilter(p.id)}
                        className={`shrink-0 cursor-pointer rounded-md border px-2.5 py-1 font-mono text-[11px] transition-colors ${
                          active
                            ? 'border-brand/35 bg-brand-soft font-medium text-brand'
                            : 'border-border bg-surface text-ink-secondary hover:border-border-strong hover:text-ink'
                        }`}
                      >
                        {p.code}
                      </button>
                    );
                  })}
                </div>

                {/* Bulk Quick Action Row */}
                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <span className="font-mono text-[10px] text-ink-muted tabular-nums">
                    {visibleMetrics.length} topics
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleBulkSetVisible(0)}
                      className="cursor-pointer rounded border border-border bg-surface px-2 py-0.5 font-mono text-[10px] text-ink-secondary transition-colors hover:border-border-strong hover:text-ink"
                    >
                      Set visible 0×
                    </button>
                    <button
                      type="button"
                      onClick={() => handleBulkSetVisible(1)}
                      className="cursor-pointer rounded border border-border bg-surface px-2 py-0.5 font-mono text-[10px] text-ink-secondary transition-colors hover:border-border-strong hover:text-ink"
                    >
                      Set visible 1×
                    </button>
                  </div>
                </div>
              </div>

              {/* Scrollable Calibration Rows */}
              <div className="flex-1 divide-y divide-border overflow-y-auto px-5 sm:px-6">
                {visibleMetrics.map((m) => {
                  const pCode = paperCodeMap.get(m.topic.paperId) ?? '';
                  const showPaperCode = effectiveFilter === 'A' || effectiveFilter === 'ALL';
                  return (
                    <div
                      key={m.topic.id}
                      className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 py-2.5"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-2">
                        <AbcBadge tier={m.topic.abcTier} />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            {showPaperCode ? (
                              <span className="shrink-0 font-mono text-[10px] text-ink-muted">
                                {pCode}
                              </span>
                            ) : null}
                            {formatChapterRef(m.topic) ? (
                              <span className="shrink-0 font-mono text-[10px] text-ink-muted tabular-nums">
                                {formatChapterRef(m.topic)}
                              </span>
                            ) : null}
                            <span className="truncate text-xs font-medium text-ink">
                              {m.topic.shortName}
                            </span>
                          </div>
                          <div className="mt-0.5 flex items-center gap-1.5">
                            <span className="font-mono text-[10px] text-ink-muted tabular-nums">
                              {m.topic.weightPct.toFixed(1)}%
                            </span>
                            {m.nextPassDeltaPct > 0.05 ? (
                              <DeltaBadge delta={m.nextPassDeltaPct} subtle />
                            ) : null}
                          </div>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2.5">
                        {draftSettings.trackingMode === 'confidence' ? (
                          <ConfidenceDots
                            value={m.topic.confidence}
                            size="sm"
                            onChange={(confidence) =>
                              updateTopicField(m.topic.id, { confidence })
                            }
                          />
                        ) : null}
                        <StudyCountStepper
                          count={m.topic.timesStudied}
                          target={m.topic.targetPasses}
                          size="sm"
                          onChange={(timesStudied) =>
                            updateTopicField(m.topic.id, { timesStudied })
                          }
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2.5 border-t border-border bg-surface px-5 py-3 sm:px-6">
          <div className="flex flex-wrap items-center gap-2">
            {step > 1 ? (
              <button
                type="button"
                onClick={() => setStep((s) => (s > 1 ? ((s - 1) as StepNumber) : s))}
                className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-md border border-border bg-surface px-2.5 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink"
              >
                <ArrowLeft size={13} strokeWidth={1.75} />
                Back
              </button>
            ) : (
              <button
                type="button"
                onClick={handleUseDemo}
                className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-border bg-surface px-2.5 text-xs font-medium text-ink-secondary transition-colors hover:border-border-strong hover:bg-surface-hover hover:text-ink"
              >
                <Sparkles size={12} strokeWidth={1.75} />
                Skip w/ Demo Data
              </button>
            )}

            {step === 3 ? (
              <button
                type="button"
                onClick={handleUseDemo}
                className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-md px-2 text-xs text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink"
              >
                Demo Data
              </button>
            ) : null}

            <button
              type="button"
              onClick={handleStartBlank}
              className="cursor-pointer px-1.5 text-[11px] text-ink-muted underline-offset-4 transition-colors hover:text-ink hover:underline"
            >
              Start Blank (0%)
            </button>
          </div>

          {step < 3 ? (
            <button
              type="button"
              onClick={() => setStep((s) => (s < 3 ? ((s + 1) as StepNumber) : s))}
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md bg-brand px-4 text-xs font-medium text-brand-fg transition-colors hover:bg-brand-hover"
            >
              Continue
              <ArrowRight size={13} strokeWidth={1.75} />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleFinish}
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md bg-brand px-4 text-xs font-medium text-brand-fg transition-colors hover:bg-brand-hover"
            >
              <Check size={13} strokeWidth={2} />
              Build Timetable
            </button>
          )}
        </footer>
      </div>
    </div>
  );
}
