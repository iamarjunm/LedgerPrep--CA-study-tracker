'use client';

import React, { useMemo, useState } from 'react';
import {
  ChevronRight,
  Plus,
  Search,
  Star,
  X,
} from 'lucide-react';
import type {
  OverallMetrics,
  PaperMeta,
  StudySettings,
  Topic,
  TopicMetrics,
} from '@/types/study';
import { formatPct } from '@/lib/scoring';
import {
  chapterStatus,
  compareChapterOrder,
  formatChapterRef,
  formatChapterTile,
} from '@/lib/chapters';
import {
  AbcBadge,
  AttemptSparkStrip,
  ConfidenceDots,
  DeltaBadge,
  ProgressRing,
  StudyCountStepper,
} from '@/components/ui/primitives';

export interface PapersViewProps {
  overall: OverallMetrics;
  settings: StudySettings;
  selectedPaperId: string;
  onSelectPaper: (paperId: string) => void;
  onUpdateTopic: (topicId: string, patch: Partial<Topic>) => void;
  onStudyTopic: (topicId: string) => void;
  onOpenTopic: (topicId: string) => void;
  onAddTopic: (paperId: string) => void;
}

type FilterKey = 'all' | 'A' | 'B' | 'C' | 'blindspots' | 'untouched';
type SortKey = 'chapter' | 'weight' | 'jump' | 'confidence' | 'attempts';

const PAPER_ACCENT_VAR: Record<PaperMeta['accentKey'], string> = {
  emerald: 'var(--brand)',
  slate: 'var(--accent-slate)',
  amber: 'var(--accent-amber)',
  teal: 'var(--accent-teal)',
  stone: 'var(--accent-stone)',
  rust: 'var(--accent-rust)',
};

const KIND_LABELS: Record<PaperMeta['kind'], string> = {
  practical: 'Practical',
  theory: 'Theory',
  mixed: 'Mixed',
};

const FILTER_OPTIONS: { key: FilterKey; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'A', label: 'A · High' },
  { key: 'B', label: 'B · Med' },
  { key: 'C', label: 'C · Low' },
  { key: 'blindspots', label: 'Priority Gaps' },
  { key: 'untouched', label: 'Untouched' },
];

export function PapersView({
  overall,
  settings,
  selectedPaperId,
  onSelectPaper,
  onUpdateTopic,
  onStudyTopic,
  onOpenTopic,
  onAddTopic,
}: PapersViewProps) {
  const [filter, setFilter] = useState<FilterKey>('all');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<SortKey>('chapter');

  const activePaper = useMemo(() => {
    return (
      overall.papers.find((pm) => pm.paper.id === selectedPaperId) ??
      overall.papers[0] ??
      null
    );
  }, [overall.papers, selectedPaperId]);

  const isCompletionMode = settings.trackingMode === 'completion';

  const filterCounts = useMemo(() => {
    const counts: Record<FilterKey, number> = {
      all: 0,
      A: 0,
      B: 0,
      C: 0,
      blindspots: 0,
      untouched: 0,
    };
    if (!activePaper) return counts;
    for (const tm of activePaper.topics) {
      counts.all += 1;
      counts[tm.topic.abcTier] += 1;
      if (tm.isBlindspot) counts.blindspots += 1;
      if (tm.topic.timesStudied === 0) counts.untouched += 1;
    }
    return counts;
  }, [activePaper]);

  const visibleTopics = useMemo<TopicMetrics[]>(() => {
    if (!activePaper) return [];
    const q = search.trim().toLowerCase();

    const filtered = activePaper.topics.filter((tm) => {
      if (filter === 'A' && tm.topic.abcTier !== 'A') return false;
      if (filter === 'B' && tm.topic.abcTier !== 'B') return false;
      if (filter === 'C' && tm.topic.abcTier !== 'C') return false;
      if (filter === 'blindspots' && !tm.isBlindspot) return false;
      if (filter === 'untouched' && tm.topic.timesStudied > 0) return false;

      if (q) {
        const hay = `${tm.topic.name} ${tm.topic.shortName} ${tm.topic.module}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const moduleOrder = new Map<string, number>();
    for (const tm of activePaper.topics) {
      if (!moduleOrder.has(tm.topic.module)) {
        moduleOrder.set(tm.topic.module, moduleOrder.size);
      }
    }

    return [...filtered].sort((a, b) => {
      switch (sortBy) {
        case 'chapter':
          return compareChapterOrder(a.topic, b.topic, moduleOrder);
        case 'jump':
          return b.nextPassDeltaPct - a.nextPassDeltaPct || b.topic.weightPct - a.topic.weightPct;
        case 'confidence': {
          const ca = a.topic.confidence ?? 0;
          const cb = b.topic.confidence ?? 0;
          return ca - cb || b.topic.weightPct - a.topic.weightPct;
        }
        case 'attempts':
          return b.frequency - a.frequency || b.topic.avgMarks - a.topic.avgMarks;
        case 'weight':
        default:
          return b.topic.weightPct - a.topic.weightPct || b.frequency - a.frequency;
      }
    });
  }, [activePaper, filter, search, sortBy]);

  const handleCountChange = (topic: Topic, nextCount: number) => {
    if (nextCount === topic.timesStudied + 1) {
      onStudyTopic(topic.id);
    } else {
      onUpdateTopic(topic.id, { timesStudied: nextCount });
    }
  };

  if (!activePaper) {
    return (
      <div className="card-surface rounded-2xl p-8 text-center text-sm text-ink-muted">
        No papers available in the current scope.
      </div>
    );
  }

  const activeAccent = PAPER_ACCENT_VAR[activePaper.paper.accentKey];
  const firstAttempt = overall.attemptLabels[0] ?? 'A1';
  const lastAttempt = overall.attemptLabels[overall.attemptLabels.length - 1] ?? 'A10';

  return (
    <div className="space-y-4">
      {/* Horizontal Scrollable Paper Selector Strip */}
      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        {overall.papers.map((pm) => {
          const selected = pm.paper.id === activePaper.paper.id;
          const accent = PAPER_ACCENT_VAR[pm.paper.accentKey];
          return (
            <button
              key={pm.paper.id}
              type="button"
              onClick={() => onSelectPaper(pm.paper.id)}
              className={`group relative flex min-w-[132px] shrink-0 cursor-pointer flex-col overflow-hidden rounded-xl border px-3 py-2.5 text-left transition-all ${
                selected
                  ? 'border-border-strong bg-surface shadow-xs'
                  : 'border-border bg-surface-subtle/60 hover:border-border-strong hover:bg-surface'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className="font-mono text-[11px] font-bold"
                  style={{ color: selected ? accent : 'var(--ink-secondary)' }}
                >
                  {pm.paper.code}
                </span>
                <span className="font-mono text-xs font-semibold text-ink tabular-nums">
                  {formatPct(pm.readinessPct)}
                </span>
              </div>
              <div
                className={`mt-0.5 truncate text-xs font-medium ${
                  selected ? 'text-ink' : 'text-ink-secondary'
                }`}
              >
                {pm.paper.shortName}
              </div>
              {/* Micro progress bar along bottom edge */}
              <div className="mt-2 h-[3px] w-full overflow-hidden rounded-full bg-surface-subtle">
                <div
                  className="h-full rounded-full transition-[width] duration-500"
                  style={{
                    width: `${Math.min(100, Math.max(0, pm.readinessPct))}%`,
                    backgroundColor: accent,
                    opacity: selected ? 1 : 0.65,
                  }}
                />
              </div>
            </button>
          );
        })}
      </div>

      {/* Compact Paper Header */}
      <section className="card-surface flex flex-col justify-between gap-4 rounded-2xl p-4 sm:flex-row sm:items-center sm:p-5">
        <div className="flex items-center gap-3.5 min-w-0">
          <ProgressRing
            value={activePaper.readinessPct}
            size={56}
            strokeWidth={5}
            color={activeAccent}
            label={`${Math.round(activePaper.readinessPct)}%`}
          />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className="rounded px-1.5 py-0.5 font-mono text-[10px] font-bold"
                style={{
                  color: activeAccent,
                  backgroundColor: `color-mix(in srgb, ${activeAccent} 12%, transparent)`,
                }}
              >
                {activePaper.paper.code} · {activePaper.paper.group}
              </span>
              <span className="rounded border border-border bg-surface-subtle px-1.5 py-0.5 text-[10px] font-medium text-ink-secondary">
                {KIND_LABELS[activePaper.paper.kind]}
              </span>
              {activePaper.paper.mcqMarks > 0 ? (
                <span className="rounded border border-border bg-surface-subtle px-1.5 py-0.5 font-mono text-[10px] text-ink-muted tabular-nums">
                  MCQ {activePaper.paper.mcqMarks}m
                </span>
              ) : null}
            </div>
            <h1 className="mt-1 truncate text-base font-semibold tracking-tight text-ink sm:text-lg">
              {activePaper.paper.name}
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:justify-end">
          <div className="flex items-center gap-2 font-mono text-[11px] tabular-nums">
            <span className="rounded-md border border-brand/25 bg-brand-soft px-2 py-1 text-brand">
              Chapters{' '}
              <strong className="font-semibold">
                {activePaper.chapterCompliant}/{activePaper.chapterTotal}
              </strong>
            </span>
            <span className="rounded-md border border-border bg-surface-subtle px-2 py-1 text-ink-secondary">
              Tier A{' '}
              <strong className="font-semibold text-ink">
                {activePaper.tierADone}/{activePaper.tierATotal}
              </strong>
            </span>
            <span className="rounded-md border border-border bg-surface-subtle px-2 py-1 text-ink-secondary">
              Conf{' '}
              <strong className="font-semibold text-ink">
                {activePaper.confidenceAvg !== null
                  ? activePaper.confidenceAvg.toFixed(1)
                  : '—'}
              </strong>
            </span>
            <span className="hidden rounded-md border border-border bg-surface-subtle px-2 py-1 text-ink-secondary sm:inline-flex">
              Done{' '}
              <strong className="ml-1 font-semibold text-ink">
                {activePaper.touchedTopics}/{activePaper.totalTopics}
              </strong>
            </span>
          </div>

          <button
            type="button"
            onClick={() => onAddTopic(activePaper.paper.id)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-brand px-3 py-1.5 text-xs font-semibold text-brand-fg transition-colors hover:bg-brand-hover"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={2.25} />
            Topic
          </button>
        </div>
      </section>

      {/* Chapter-Wise Compliance Map */}
      <section className="card-surface rounded-2xl p-4 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-ink-muted">
              Official Chapter Compliance
            </span>
            <span className="rounded bg-brand-soft px-1.5 py-0.5 font-mono text-[10px] font-semibold text-brand tabular-nums">
              {activePaper.chapterCompliant}/{activePaper.chapterTotal} · {formatPct(activePaper.compliancePct)}
            </span>
          </div>
          <div className="flex items-center gap-3 font-mono text-[10px] text-ink-muted">
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-[3px] bg-brand" />Compliant
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-[3px] border border-amber/30 bg-amber-soft" />Started
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-[3px] border border-border bg-surface-subtle" />Pending
            </span>
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(() => {
            const moduleOrder = new Map<string, number>();
            for (const tm of activePaper.topics) {
              if (!moduleOrder.has(tm.topic.module)) {
                moduleOrder.set(tm.topic.module, moduleOrder.size);
              }
            }
            const ordered = [...activePaper.topics].sort((a, b) =>
              compareChapterOrder(a.topic, b.topic, moduleOrder)
            );
            return ordered.map((tm) => {
              const status = chapterStatus(tm.topic);
              const ref = formatChapterRef(tm.topic);
              const tile = formatChapterTile(tm.topic);
              const tone =
                status === 'compliant'
                  ? 'bg-brand border-brand text-brand-fg'
                  : status === 'started'
                    ? 'bg-amber-soft border-amber/35 text-amber'
                    : 'bg-surface-subtle border-border text-ink-muted hover:border-border-strong hover:text-ink';
              return (
                <button
                  key={`tile-${tm.topic.id}`}
                  type="button"
                  onClick={() => onOpenTopic(tm.topic.id)}
                  title={`${ref} (${tm.topic.module}) · ${tm.topic.name} · ${tm.topic.timesStudied}/${tm.topic.targetPasses} passes`}
                  className={`inline-flex h-7 min-w-[30px] cursor-pointer items-center justify-center rounded-md border px-1.5 font-mono text-[11px] font-semibold tabular-nums transition-transform hover:scale-105 ${tone}`}
                >
                  {tile}
                </button>
              );
            });
          })()}
        </div>
      </section>

      {/* Filter & Sort Bar */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-border bg-surface-subtle/50 px-3 py-1.5 text-[11px] text-ink-muted">
          <span><strong className="font-mono text-rust">A</strong> Must-do</span>
          <span><strong className="font-mono text-amber">B</strong> Medium</span>
          <span><strong className="font-mono text-ink-secondary">C</strong> Light</span>
          <span className="hidden text-border-strong sm:inline">·</span>
          <span>Bars = marks in last 10 CA attempts</span>
          <span className="hidden text-border-strong sm:inline">·</span>
          <span><strong className="font-mono text-brand">+%</strong> = score jump when studied</span>
        </div>
        <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
        <div className="-mx-1 flex items-center gap-1.5 overflow-x-auto px-1 pb-0.5">
          {FILTER_OPTIONS.map((opt) => {
            const active = filter === opt.key;
            const count = filterCounts[opt.key];
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => setFilter(opt.key)}
                className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                  active
                    ? 'border-brand/30 bg-brand-soft text-brand'
                    : 'border-border bg-surface text-ink-secondary hover:border-border-strong hover:text-ink'
                }`}
              >
                <span>{opt.label}</span>
                <span
                  className={`font-mono text-[10px] tabular-nums ${
                    active ? 'text-brand/80' : 'text-ink-muted'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Compact Search */}
          <div className="relative min-w-[160px] flex-1 sm:flex-none">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted"
              strokeWidth={1.75}
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter topics..."
              aria-label="Filter topics"
              className="h-8 w-full rounded-lg border border-border bg-surface pl-8 pr-7 text-xs text-ink placeholder:text-ink-muted focus:border-brand focus:outline-none sm:w-44"
            />
            {search ? (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer text-ink-muted hover:text-ink"
              >
                <X className="h-3.5 w-3.5" strokeWidth={1.75} />
              </button>
            ) : null}
          </div>

          {/* Sort Select */}
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortKey)}
            aria-label="Sort topics"
            className="h-8 cursor-pointer rounded-lg border border-border bg-surface px-2.5 text-xs font-medium text-ink focus:border-brand focus:outline-none"
          >
            <option value="chapter">Sort: Official Order</option>
            <option value="weight">Sort: Weight %</option>
            <option value="jump">Sort: Next Jump</option>
            <option value="confidence">Sort: Confidence</option>
            <option value="attempts">Sort: Attempts</option>
          </select>

          <span className="hidden items-center gap-1 font-mono text-[10px] text-ink-muted xl:inline-flex">
            <span className="h-2 w-2 rounded-[2px] bg-brand" />
            {firstAttempt} → {lastAttempt}
          </span>
        </div>
      </div>
      </div>

      {/* Desktop Visual Topic Matrix */}
      {visibleTopics.length > 0 ? (
        <>
          <div className="card-surface hidden overflow-hidden rounded-2xl md:block">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-border bg-surface-subtle/60 font-mono text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                    <th className="py-2.5 pl-4 pr-2">Topic</th>
                    <th className="px-3 py-2.5 whitespace-nowrap">
                      10 Attempts
                      <span className="ml-1.5 font-normal normal-case tracking-normal opacity-75">
                        {firstAttempt}→{lastAttempt}
                      </span>
                    </th>
                    <th className="px-3 py-2.5 text-right whitespace-nowrap">Weight / Jump</th>
                    <th className="px-3 py-2.5 text-center whitespace-nowrap">Passes</th>
                    <th className="px-3 py-2.5 text-center whitespace-nowrap">Conf</th>
                    <th className="w-9 py-2.5 pr-3" aria-label="Open" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {visibleTopics.map((tm) => {
                    const t = tm.topic;
                    return (
                      <tr
                        key={t.id}
                        className="group transition-colors hover:bg-surface-subtle/50"
                      >
                        {/* Pin + ABC + Topic Name + Module */}
                        <td className="py-2.5 pl-3 pr-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <button
                              type="button"
                              onClick={() => onUpdateTopic(t.id, { important: !t.important })}
                              aria-label={t.important ? 'Unpin topic' : 'Pin as important'}
                              title={t.important ? 'Important (click to unpin)' : 'Pin as important'}
                              className="inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded text-ink-muted transition-colors hover:bg-surface-hover hover:text-amber"
                            >
                              <Star
                                className={`h-3.5 w-3.5 ${
                                  t.important ? 'fill-amber text-amber' : ''
                                }`}
                                strokeWidth={1.75}
                              />
                            </button>
                            <AbcBadge tier={t.abcTier} />
                            <button
                              type="button"
                              onClick={() => onOpenTopic(t.id)}
                              title={t.name}
                              className="flex min-w-0 cursor-pointer items-center gap-2 text-left"
                            >
                              <span className="shrink-0 font-mono text-[10px] font-semibold text-ink-muted tabular-nums">
                                {formatChapterRef(t)}
                              </span>
                              <span className="truncate text-[13px] font-medium text-ink transition-colors group-hover:text-brand">
                                {t.shortName}
                              </span>
                              {chapterStatus(t) === 'compliant' ? (
                                <span className="hidden shrink-0 rounded border border-brand/25 bg-brand-soft px-1 py-0.5 font-mono text-[9px] font-semibold text-brand xl:inline-flex">
                                  Done
                                </span>
                              ) : null}
                              <span className="hidden shrink-0 rounded border border-border bg-surface-subtle px-1.5 py-0.5 text-[10px] font-medium text-ink-muted lg:inline-flex">
                                {t.module}
                              </span>
                            </button>
                          </div>
                        </td>

                        {/* 10-Attempt Spark Strip + Frequency */}
                        <td className="px-3 py-2.5 whitespace-nowrap">
                          <div className="flex items-center gap-2.5">
                            <AttemptSparkStrip
                              marks={t.last10Marks}
                              labels={overall.attemptLabels}
                              height={22}
                            />
                            <span className="font-mono text-[11px] font-medium text-ink-secondary tabular-nums">
                              {tm.frequency}/10
                            </span>
                          </div>
                        </td>

                        {/* Weight % + Next Pass Jump */}
                        <td className="px-3 py-2.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-2">
                            <span className="font-mono text-xs font-semibold text-ink tabular-nums">
                              {t.weightPct.toFixed(1)}%
                            </span>
                            <DeltaBadge
                              delta={tm.nextPassDeltaPct}
                              subtle={tm.nextPassDeltaPct <= 0}
                            />
                          </div>
                        </td>

                        {/* Study Count Stepper */}
                        <td className="px-3 py-2.5 text-center whitespace-nowrap">
                          <StudyCountStepper
                            count={t.timesStudied}
                            target={t.targetPasses}
                            onChange={(n) => handleCountChange(t, n)}
                            size="sm"
                          />
                        </td>

                        {/* Confidence Dots */}
                        <td className="px-3 py-2.5 text-center whitespace-nowrap">
                          <div
                            className={`inline-flex items-center ${
                              isCompletionMode ? 'opacity-45' : ''
                            }`}
                            title={
                              isCompletionMode
                                ? 'Switch to Confidence mode to weight'
                                : undefined
                            }
                          >
                            <ConfidenceDots
                              value={t.confidence}
                              onChange={(conf) => onUpdateTopic(t.id, { confidence: conf })}
                              size="sm"
                            />
                          </div>
                        </td>

                        {/* Drawer Chevron */}
                        <td className="py-2.5 pr-3 text-right">
                          <button
                            type="button"
                            onClick={() => onOpenTopic(t.id)}
                            aria-label={`Open ${t.shortName}`}
                            className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink"
                          >
                            <ChevronRight className="h-4 w-4" strokeWidth={1.75} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Stacked Cards */}
          <div className="space-y-2.5 md:hidden">
            {visibleTopics.map((tm) => {
              const t = tm.topic;
              return (
                <div key={t.id} className="card-surface space-y-3 rounded-xl p-3.5">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onUpdateTopic(t.id, { important: !t.important })}
                      aria-label={t.important ? 'Unpin topic' : 'Pin as important'}
                      className="inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded text-ink-muted"
                    >
                      <Star
                        className={`h-3.5 w-3.5 ${t.important ? 'fill-amber text-amber' : ''}`}
                        strokeWidth={1.75}
                      />
                    </button>
                    <AbcBadge tier={t.abcTier} />
                    <button
                      type="button"
                      onClick={() => onOpenTopic(t.id)}
                      className="min-w-0 flex-1 cursor-pointer text-left"
                    >
                      <div className="flex items-center gap-1.5">
                        <span className="shrink-0 font-mono text-[10px] text-ink-muted tabular-nums">
                          {formatChapterRef(t)}
                        </span>
                        <span className="truncate text-sm font-medium text-ink">{t.shortName}</span>
                      </div>
                      <div className="truncate text-[10px] text-ink-muted">{t.module}</div>
                    </button>
                    <DeltaBadge
                      delta={tm.nextPassDeltaPct}
                      subtle={tm.nextPassDeltaPct <= 0}
                    />
                    <button
                      type="button"
                      onClick={() => onOpenTopic(t.id)}
                      aria-label={`Open ${t.shortName}`}
                      className="inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center text-ink-muted"
                    >
                      <ChevronRight className="h-4 w-4" strokeWidth={1.75} />
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2 rounded-lg bg-surface-subtle/60 px-2.5 py-2">
                    <AttemptSparkStrip
                      marks={t.last10Marks}
                      labels={overall.attemptLabels}
                      height={22}
                    />
                    <div className="flex items-center gap-2 font-mono text-[11px] tabular-nums">
                      <span className="text-ink-muted">{tm.frequency}/10</span>
                      <span className="font-semibold text-ink">{t.weightPct.toFixed(1)}%</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <StudyCountStepper
                      count={t.timesStudied}
                      target={t.targetPasses}
                      onChange={(n) => handleCountChange(t, n)}
                      size="sm"
                    />
                    <div
                      className={isCompletionMode ? 'opacity-45' : ''}
                      title={
                        isCompletionMode ? 'Switch to Confidence mode to weight' : undefined
                      }
                    >
                      <ConfidenceDots
                        value={t.confidence}
                        onChange={(conf) => onUpdateTopic(t.id, { confidence: conf })}
                        size="sm"
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      ) : (
        <div className="card-surface flex flex-col items-center justify-center gap-2.5 rounded-2xl p-8 text-center">
          <div className="text-sm font-medium text-ink">No matching topics</div>
          <button
            type="button"
            onClick={() => {
              setFilter('all');
              setSearch('');
            }}
            className="cursor-pointer rounded-lg border border-border bg-surface-subtle px-3 py-1.5 text-xs font-medium text-ink-secondary hover:text-ink"
          >
            Reset filters
          </button>
        </div>
      )}
    </div>
  );
}
