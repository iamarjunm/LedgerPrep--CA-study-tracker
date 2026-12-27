'use client';

import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  CalendarClock,
  Check,
  CheckCircle2,
  Plus,
  Sparkles,
  Target,
  TrendingUp,
} from 'lucide-react';
import type {
  ActivityEvent,
  AppTab,
  OverallMetrics,
  PaperMeta,
  StudySettings,
  TimetableSlot,
  TopicMetrics,
} from '@/types/study';
import { formatPct, formatSignedPct } from '@/lib/scoring';
import { formatChapterRef } from '@/lib/chapters';
import { diffDays, formatShortDate } from '@/lib/dates';
import { getSlotTypeLabel } from '@/lib/scheduler';
import {
  AbcBadge,
  AttemptSparkStrip,
  ConfidenceDots,
  DeltaBadge,
  ProgressRing,
  SegmentedBar,
} from '@/components/ui/primitives';

export interface PulseViewProps {
  overall: OverallMetrics;
  settings: StudySettings;
  timetable: TimetableSlot[];
  activity: ActivityEvent[];
  todayStr: string;
  onStudyTopic: (topicId: string) => void;
  onSelectPaper: (paperId: string) => void;
  onOpenTopic: (topicId: string) => void;
  onToggleSlot: (slotId: string) => void;
  onNavigate: (tab: AppTab) => void;
}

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

function shortenAttemptLabel(raw: string): string {
  const parts = raw.trim().split(/\s+/);
  if (parts.length < 2) return raw;
  return `${parts[0].slice(0, 1)}${parts[1]}`;
}

export function PulseView({
  overall,
  settings,
  timetable,
  activity,
  todayStr,
  onStudyTopic,
  onSelectPaper,
  onOpenTopic,
  onToggleSlot,
  onNavigate,
}: PulseViewProps) {
  const [hoveredAttemptIdx, setHoveredAttemptIdx] = useState<number | null>(null);

  const isConfidenceMode = settings.trackingMode === 'confidence';
  const examLabel = settings.exam === 'ca_inter' ? 'CA Inter' : 'CA Final';
  const scopeLabel = settings.groupScope === 'both' ? 'Both Groups' : settings.groupScope;
  const daysLeft = diffDays(todayStr, settings.examDate);
  const countdownText =
    daysLeft > 0 ? `${daysLeft}d left` : daysLeft === 0 ? 'Exam day' : `${Math.abs(daysLeft)}d past`;

  // Lookup maps for O(1) joins across slots, blindspots, and hero spotlight
  const { paperMap, topicMap, trendData } = useMemo(() => {
    const pMap = new Map<string, PaperMeta>();
    const tMap = new Map<string, TopicMetrics>();
    const labelCount = overall.attemptLabels.length || 10;
    const buckets = Array.from({ length: labelCount }, (_, idx) => ({
      idx,
      label: overall.attemptLabels[idx] ?? `A${idx + 1}`,
      shortLabel: shortenAttemptLabel(overall.attemptLabels[idx] ?? `A${idx + 1}`),
      A: 0,
      B: 0,
      C: 0,
      total: 0,
    }));

    for (const pm of overall.papers) {
      pMap.set(pm.paper.id, pm.paper);
      for (const tm of pm.topics) {
        tMap.set(tm.topic.id, tm);
        const marks = tm.topic.last10Marks;
        const tier = tm.topic.abcTier;
        for (let i = 0; i < labelCount; i += 1) {
          const val = Number.isFinite(marks[i]) ? Math.max(0, marks[i]) : 0;
          if (val <= 0) continue;
          buckets[i][tier] += val;
          buckets[i].total += val;
        }
      }
    }

    const maxTotal = Math.max(10, ...buckets.map((b) => b.total));
    return {
      paperMap: pMap,
      topicMap: tMap,
      trendData: { buckets, maxTotal },
    };
  }, [overall]);

  // Pick up to 4 today's slots, or fall back to earliest upcoming undone slots
  const { quickSlots, quickHeading, quickDoneCount, quickTotalCount } = useMemo(() => {
    const activePaperIds = new Set(overall.papers.map((p) => p.paper.id));
    const scoped = timetable.filter((s) => activePaperIds.has(s.paperId));
    const todaySlots = scoped.filter((s) => s.date === todayStr);
    if (todaySlots.length > 0) {
      const doneCount = todaySlots.filter((s) => s.done).length;
      return {
        quickSlots: todaySlots.slice(0, 4),
        quickHeading: "Today's Slots",
        quickDoneCount: doneCount,
        quickTotalCount: todaySlots.length,
      };
    }
    const upcoming = scoped
      .filter((s) => !s.done && s.date >= todayStr)
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(0, 4);
    return {
      quickSlots: upcoming,
      quickHeading: 'Next Up',
      quickDoneCount: 0,
      quickTotalCount: upcoming.length,
    };
  }, [timetable, overall.papers, todayStr]);

  const topBlindspots = useMemo(() => overall.blindspots.slice(0, 5), [overall.blindspots]);
  const recentActivity = useMemo(() => activity.slice(0, 4), [activity]);

  const nextMove = overall.nextBestAction;
  const nextMovePaper = nextMove ? paperMap.get(nextMove.topic.paperId) : undefined;
  const activeTrendBucket =
    hoveredAttemptIdx !== null ? trendData.buckets[hoveredAttemptIdx] : null;
  const latestTrendBucket = trendData.buckets[trendData.buckets.length - 1] ?? null;
  const displayedBucket = activeTrendBucket ?? latestTrendBucket;

  const tierAPct =
    overall.tierATotal > 0 ? (overall.tierADone / overall.tierATotal) * 100 : 0;

  return (
    <div className="space-y-5">
      {/* Per-Paper Exam Countdown Strip */}
      <section className="flex items-center gap-2 overflow-x-auto pb-1">
        {overall.papers.map((pm, idx) => {
          const dateStr = settings.paperDates?.[pm.paper.id] ?? settings.examDate;
          const pDays = diffDays(todayStr, dateStr);
          const isSoon = pDays >= 0 && pDays <= 14;
          const isFirst = idx === 0;
          return (
            <button
              key={`cd-${pm.paper.id}`}
              type="button"
              onClick={() => onSelectPaper(pm.paper.id)}
              className={`shrink-0 flex items-center gap-2 rounded-xl border px-3 py-2 text-left transition-colors cursor-pointer ${
                isSoon
                  ? 'border-rust/25 bg-rust-soft/60 text-rust'
                  : isFirst
                  ? 'border-brand/25 bg-brand-soft/60 text-ink'
                  : 'border-border bg-surface text-ink-secondary hover:border-border-strong hover:text-ink'
              }`}
            >
              <span className="font-mono text-[10px] font-bold uppercase opacity-80">
                {pm.paper.code} · {pm.paper.group}
              </span>
              <span className="text-xs font-medium text-ink">
                {pm.paper.shortName}
              </span>
              <span
                className={`font-mono text-[11px] font-semibold tabular-nums ${
                  isSoon ? 'text-rust' : isFirst ? 'text-brand' : 'text-ink-muted'
                }`}
              >
                {pDays > 0 ? `${pDays}d` : pDays === 0 ? 'Today' : 'Past'}
              </span>
            </button>
          );
        })}
      </section>

      {/* Hero Row */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left Hero Card: Readiness Ring + High-Signal Stats */}
        <div className="card-surface flex flex-col justify-between gap-5 rounded-2xl p-5 lg:col-span-5">
          {/* Top metadata badges */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center rounded-md border border-border bg-surface-subtle px-2 py-0.5 text-[11px] font-medium text-ink">
                {examLabel} · {scopeLabel}
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                  isConfidenceMode
                    ? 'border-brand/20 bg-brand-soft text-brand'
                    : 'border-border bg-surface-subtle text-ink-secondary'
                }`}
              >
                <Sparkles className="h-3 w-3" strokeWidth={1.75} />
                {isConfidenceMode ? 'Confidence' : 'PYQ Only'}
              </span>
            </div>
            <span
              className={`inline-flex items-center rounded-md border px-2 py-0.5 font-mono text-[11px] font-medium tabular-nums ${
                daysLeft <= 30
                  ? 'border-rust/20 bg-rust-soft text-rust'
                  : 'border-border bg-surface-subtle text-ink-secondary'
              }`}
            >
              {countdownText}
            </span>
          </div>

          {/* Ring + Core Counters */}
          <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-center sm:gap-6 lg:flex-col lg:gap-4 xl:flex-row xl:gap-4 2xl:gap-6">
            <ProgressRing
              value={overall.readinessPct}
              size={168}
              strokeWidth={11}
              color="var(--brand)"
              label={formatPct(overall.readinessPct)}
              sublabel={isConfidenceMode ? 'Readiness' : 'PYQ Cover'}
            />

            <div className="grid w-full min-w-0 flex-1 grid-cols-2 gap-x-3 gap-y-3">
              <div className="col-span-2 flex items-center justify-between rounded-lg border border-border bg-surface-subtle/60 px-3 py-2">
                <span className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                  Today
                </span>
                <DeltaBadge
                  delta={overall.todayDeltaPct}
                  subtle={overall.todayDeltaPct === 0}
                />
              </div>

              <div className="min-w-0">
                <div className="text-[10px] font-medium uppercase tracking-wider text-ink-muted">
                  Must-Do Done
                </div>
                <div className="mt-0.5 whitespace-nowrap font-mono text-base font-semibold leading-tight text-ink tabular-nums sm:text-lg">
                  {overall.tierADone}
                  <span className="text-sm font-normal text-ink-muted">
                    /{overall.tierATotal}
                  </span>
                </div>
                <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-surface-subtle">
                  <div
                    className="h-full rounded-full bg-brand transition-[width] duration-500"
                    style={{ width: `${Math.min(100, Math.max(0, tierAPct))}%` }}
                  />
                </div>
              </div>

              <div className="min-w-0">
                <div className="text-[10px] font-medium uppercase tracking-wider text-ink-muted">
                  Exam In
                </div>
                <div className="mt-0.5 whitespace-nowrap font-mono text-base font-semibold leading-tight text-ink tabular-nums sm:text-lg">
                  {daysLeft > 0 ? `${daysLeft}d` : daysLeft === 0 ? 'Today' : 'Past'}
                </div>
                <div className="mt-1 truncate text-[10px] font-mono text-ink-muted tabular-nums">
                  {overall.touchedCount}/{overall.totalCount} studied
                </div>
              </div>
            </div>
          </div>

          {/* Comparison footer */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-xs text-ink-secondary">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] tabular-nums">
              <span>
                Compliant{' '}
                <strong className="font-semibold text-brand">
                  {overall.chapterCompliant}/{overall.chapterTotal}
                </strong>{' '}
                <span className="text-ink-muted">({formatPct(overall.compliancePct)})</span>
              </span>
              <span className="text-border-strong">·</span>
              <span>
                Confidence{' '}
                <strong className="font-semibold text-ink">
                  {overall.avgConfidence !== null
                    ? `${overall.avgConfidence.toFixed(1)}/5`
                    : 'Not rated'}
                </strong>
              </span>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('papers')}
              className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-medium text-brand transition-colors hover:text-brand-hover"
            >
              Syllabus
              <ArrowRight className="h-3 w-3" strokeWidth={1.75} />
            </button>
          </div>
        </div>

        {/* Right Hero Card: Next High-Yield Move + Today's Slots */}
        <div className="card-surface flex flex-col justify-between gap-5 rounded-2xl p-5 sm:p-6 lg:col-span-7">
          {nextMove ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-ink-muted">
                    <Target className="h-3 w-3 text-brand" strokeWidth={2} />
                    Study This Next
                  </span>
                  {nextMovePaper ? (
                    <span
                      className="inline-flex items-center rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold"
                      style={{
                        color: PAPER_ACCENT_VAR[nextMovePaper.accentKey],
                        backgroundColor: `color-mix(in srgb, ${PAPER_ACCENT_VAR[nextMovePaper.accentKey]} 12%, transparent)`,
                      }}
                    >
                      {nextMovePaper.code} · {nextMovePaper.shortName}
                    </span>
                  ) : null}
                  <AbcBadge tier={nextMove.topic.abcTier} />
                </div>
                <span className="inline-flex items-center rounded-md border border-brand/25 bg-brand-soft px-2 py-0.5 font-mono text-xs font-semibold text-brand tabular-nums">
                  {formatSignedPct(nextMove.nextPassDeltaPct)}
                </span>
              </div>

              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onOpenTopic(nextMove.topic.id)}
                  className="cursor-pointer text-left text-xl font-semibold tracking-tight text-ink transition-colors hover:text-brand sm:text-2xl"
                  title={nextMove.topic.name}
                >
                  {nextMove.topic.shortName}
                </button>
                <div className="flex items-center gap-2 font-mono text-[11px] text-ink-muted tabular-nums">
                  {formatChapterRef(nextMove.topic) ? (
                    <>
                      <span>{formatChapterRef(nextMove.topic)}</span>
                      <span>·</span>
                    </>
                  ) : null}
                  <span>{nextMove.topic.module}</span>
                  <span>·</span>
                  <span>{nextMove.frequency}/10 asked</span>
                  <span>·</span>
                  <span>{nextMove.topic.avgMarks.toFixed(1)}m avg</span>
                </div>
              </div>

              <div className="rounded-xl border border-border bg-surface-subtle/40 px-3 py-2.5">
                <AttemptSparkStrip
                  marks={nextMove.topic.last10Marks}
                  labels={overall.attemptLabels}
                  height={36}
                  showTotals
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="inline-flex items-center rounded-md border border-border bg-surface-subtle px-2 py-1 font-mono text-xs font-semibold text-ink tabular-nums">
                    {nextMove.topic.timesStudied}×
                    <span className="ml-1 text-[10px] font-normal text-ink-muted">
                      /{nextMove.topic.targetPasses}
                    </span>
                  </span>
                  <div className="flex items-center gap-1.5">
                    <ConfidenceDots value={nextMove.topic.confidence} size="md" disabled />
                    {nextMove.topic.confidence === null ? (
                      <span className="font-mono text-[10px] text-ink-muted">Unrated</span>
                    ) : null}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onStudyTopic(nextMove.topic.id)}
                  className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-brand px-4 py-2 text-xs font-semibold text-brand-fg shadow-xs transition-colors hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand sm:w-auto"
                >
                  <Plus className="h-3.5 w-3.5" strokeWidth={2.25} />
                  <span>Mark Studied</span>
                  <span className="font-mono opacity-90 tabular-nums">
                    ({formatSignedPct(nextMove.nextPassDeltaPct)})
                  </span>
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-start justify-center gap-3 rounded-xl border border-dashed border-border bg-surface-subtle/50 p-5">
              <div className="flex items-center gap-2 text-sm font-semibold text-ink">
                <CheckCircle2 className="h-4 w-4 text-brand" strokeWidth={1.75} />
                All scoped topics at target
              </div>
              <button
                type="button"
                onClick={() => onNavigate('data')}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-border-strong bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-hover"
              >
                Import syllabus
                <ArrowRight className="h-3 w-3" strokeWidth={1.75} />
              </button>
            </div>
          )}

          {/* Compact Today's Slots */}
          <div className="space-y-2.5 border-t border-border pt-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-ink-muted">
                  <CalendarClock className="h-3 w-3" strokeWidth={1.75} />
                  {quickHeading === "Today's Slots" ? "Today's Schedule" : quickHeading}
                </span>
                {quickTotalCount > 0 ? (
                  <span className="rounded bg-surface-subtle px-1.5 py-0.5 font-mono text-[10px] text-ink-secondary tabular-nums">
                    {quickDoneCount}/{quickTotalCount}
                  </span>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => onNavigate('plan')}
                className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-medium text-ink-secondary transition-colors hover:text-ink"
              >
                Full plan
                <ArrowRight className="h-3 w-3" strokeWidth={1.75} />
              </button>
            </div>

            {quickSlots.length > 0 ? (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {quickSlots.map((slot) => {
                  const tm = topicMap.get(slot.topicId);
                  const paper = paperMap.get(slot.paperId);
                  return (
                    <div
                      key={slot.id}
                      className={`flex items-center gap-2.5 rounded-lg border px-2.5 py-2 transition-colors ${
                        slot.done
                          ? 'border-border bg-surface-subtle/50 opacity-75'
                          : 'border-border bg-surface hover:border-border-strong'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onToggleSlot(slot.id)}
                        aria-label={slot.done ? 'Mark slot incomplete' : 'Mark slot complete'}
                        className={`inline-flex h-4 w-4 shrink-0 cursor-pointer items-center justify-center rounded border transition-colors ${
                          slot.done
                            ? 'border-brand bg-brand text-brand-fg'
                            : 'border-border-strong bg-surface hover:border-brand'
                        }`}
                      >
                        {slot.done ? <Check className="h-2.5 w-2.5" strokeWidth={3} /> : null}
                      </button>

                      <button
                        type="button"
                        onClick={() => onOpenTopic(slot.topicId)}
                        className="min-w-0 flex-1 cursor-pointer text-left"
                      >
                        <div
                          className={`truncate text-xs font-medium ${
                            slot.done ? 'text-ink-muted line-through' : 'text-ink'
                          }`}
                        >
                          {tm?.topic.shortName ?? 'Topic'}
                        </div>
                        <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[10px] text-ink-muted tabular-nums">
                          <span>{paper?.code ?? 'P?'}</span>
                          <span>·</span>
                          <span>{slot.label || getSlotTypeLabel(slot)}</span>
                          <span>·</span>
                          <span>{slot.durationMins}m</span>
                        </div>
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="flex items-center justify-between rounded-lg border border-dashed border-border bg-surface-subtle/40 px-3 py-2.5 text-xs text-ink-muted">
                <span>No upcoming slots scheduled</span>
                <button
                  type="button"
                  onClick={() => onNavigate('plan')}
                  className="cursor-pointer font-medium text-brand hover:underline"
                >
                  Open Plan
                </button>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Paper Mastery Grid */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between px-0.5">
          <div className="flex items-center gap-2">
            <h2 className="font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-muted">
              Papers
            </h2>
            <span className="font-mono text-[11px] text-ink-muted tabular-nums">
              {overall.papers.length} active
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('papers')}
            className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-medium text-ink-secondary transition-colors hover:text-ink"
          >
            Topic matrix
            <ArrowRight className="h-3 w-3" strokeWidth={1.75} />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {overall.papers.map((pm) => {
            const accent = PAPER_ACCENT_VAR[pm.paper.accentKey];
            const total = Math.max(1, pm.totalTopics);
            const mastered = Math.min(pm.masteredTopics, pm.totalTopics);
            const activeOnly = Math.max(0, pm.touchedTopics - mastered);
            const untouched = Math.max(0, pm.totalTopics - pm.touchedTopics);

            return (
              <button
                key={pm.paper.id}
                type="button"
                onClick={() => onSelectPaper(pm.paper.id)}
                className="card-surface group flex cursor-pointer flex-col gap-3 rounded-2xl p-4 text-left transition-all hover:border-border-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg font-mono text-xs font-bold"
                      style={{
                        color: accent,
                        backgroundColor: `color-mix(in srgb, ${accent} 12%, transparent)`,
                      }}
                    >
                      {pm.paper.code}
                    </span>
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-ink transition-colors group-hover:text-brand">
                        {pm.paper.shortName}
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-wider text-ink-muted">
                        <span>{KIND_LABELS[pm.paper.kind]}</span>
                        <span className="text-border-strong">·</span>
                        <span className="font-mono">{pm.paper.group}</span>
                      </div>
                    </div>
                  </div>

                  <span className="shrink-0 font-mono text-xl font-semibold leading-none text-ink tabular-nums">
                    {formatPct(pm.readinessPct)}
                  </span>
                </div>

                <SegmentedBar
                  height={6}
                  segments={[
                    {
                      value: (mastered / total) * 100,
                      color: accent,
                      label: `Mastered: ${mastered}`,
                    },
                    {
                      value: (activeOnly / total) * 100,
                      color: `color-mix(in srgb, ${accent} 42%, var(--bar-empty))`,
                      label: `In progress: ${activeOnly}`,
                    },
                    {
                      value: (untouched / total) * 100,
                      color: 'var(--bar-empty)',
                      label: `Untouched: ${untouched}`,
                    },
                  ]}
                />

                <div className="flex items-center justify-between gap-2 font-mono text-[11px] text-ink-secondary tabular-nums">
                  <div className="flex items-center gap-2">
                    <span>
                      A:{' '}
                      <strong className="font-semibold text-ink">
                        {pm.tierADone}/{pm.tierATotal}
                      </strong>
                    </span>
                    <span className="text-border-strong">·</span>
                    <span>
                      Conf{' '}
                      <strong className="font-semibold text-ink">
                        {pm.confidenceAvg !== null ? pm.confidenceAvg.toFixed(1) : '—'}
                      </strong>
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1 text-ink-muted transition-colors group-hover:text-ink">
                    {pm.chapterCompliant}/{pm.chapterTotal} ch
                    <ArrowRight
                      className="h-3 w-3 transition-transform group-hover:translate-x-0.5"
                      strokeWidth={1.75}
                    />
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Bottom Visual Split */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left: High-Yield Blindspots */}
        <div className="card-surface rounded-2xl p-5 lg:col-span-6">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h2 className="font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-muted">
                High-Weight Chapters Left
              </h2>
              <span
                className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums ${
                  overall.blindspots.length > 0
                    ? 'border-rust/20 bg-rust-soft text-rust'
                    : 'border-brand/20 bg-brand-soft text-brand'
                }`}
              >
                {overall.blindspots.length}
              </span>
            </div>
            <span className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">
              Top ROI
            </span>
          </div>

          {topBlindspots.length > 0 ? (
            <div className="divide-y divide-border">
              {topBlindspots.map((tm) => {
                const paper = paperMap.get(tm.topic.paperId);
                const accent = paper ? PAPER_ACCENT_VAR[paper.accentKey] : 'var(--ink-muted)';
                return (
                  <div
                    key={tm.topic.id}
                    className="flex items-center gap-2.5 py-2.5 first:pt-1 last:pb-0"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenTopic(tm.topic.id)}
                      className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left"
                    >
                      <span
                        className="inline-flex shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold"
                        style={{
                          color: accent,
                          backgroundColor: `color-mix(in srgb, ${accent} 12%, transparent)`,
                        }}
                      >
                        {paper?.code ?? 'P?'}
                      </span>
                      <AbcBadge tier={tm.topic.abcTier} />
                      <span className="truncate text-xs font-medium text-ink hover:text-brand sm:text-[13px]">
                        {tm.topic.shortName}
                      </span>
                    </button>

                    <div className="hidden shrink-0 sm:inline-flex">
                      <AttemptSparkStrip
                        marks={tm.topic.last10Marks}
                        labels={overall.attemptLabels}
                        height={18}
                        compact
                      />
                    </div>

                    <DeltaBadge delta={tm.nextPassDeltaPct} />

                    <button
                      type="button"
                      onClick={() => onStudyTopic(tm.topic.id)}
                      title={`Log +1 pass (${formatSignedPct(tm.nextPassDeltaPct)})`}
                      className="inline-flex h-7 shrink-0 cursor-pointer items-center gap-0.5 rounded-md border border-border bg-surface px-2 font-mono text-[11px] font-semibold text-ink transition-colors hover:border-brand/40 hover:bg-brand-soft hover:text-brand"
                    >
                      <Plus className="h-3 w-3" strokeWidth={2.25} />1
                    </button>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="flex items-center gap-2.5 rounded-xl border border-brand/20 bg-brand-soft/60 px-4 py-5 text-xs font-medium text-brand">
              <CheckCircle2 className="h-4 w-4 shrink-0" strokeWidth={1.75} />
              Zero Tier A blindspots remaining.
            </div>
          )}
        </div>

        {/* Right: 10-Attempt Marks Trend + Recent Jumps */}
        <div className="card-surface flex flex-col justify-between gap-4 rounded-2xl p-5 lg:col-span-6">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-muted">
                  <TrendingUp className="h-3.5 w-3.5" strokeWidth={1.75} />
                  10-Attempt Marks
                </h2>
                {displayedBucket ? (
                  <span className="rounded bg-surface-subtle px-1.5 py-0.5 font-mono text-[10px] text-ink-secondary tabular-nums">
                    {displayedBucket.label}: {Math.round(displayedBucket.total)}m
                  </span>
                ) : null}
              </div>

              <div className="flex items-center gap-2.5 font-mono text-[10px] text-ink-muted">
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-[2px] bg-brand" />High
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-[2px] bg-amber" />Med
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-[2px] bg-border-strong" />Low
                </span>
              </div>
            </div>

            {/* Minimal Inline SVG Stacked Bar Chart */}
            <div className="w-full overflow-hidden">
              <svg
                viewBox="0 0 360 128"
                className="h-32 w-full"
                role="img"
                aria-label="10-attempt scope marks distribution by ABC tier"
                onMouseLeave={() => setHoveredAttemptIdx(null)}
              >
                {/* Reference gridlines */}
                <line
                  x1="28"
                  y1="14"
                  x2="356"
                  y2="14"
                  stroke="var(--border)"
                  strokeWidth="1"
                  strokeDasharray="2 3"
                />
                <line
                  x1="28"
                  y1="57"
                  x2="356"
                  y2="57"
                  stroke="var(--border)"
                  strokeWidth="1"
                  strokeDasharray="2 3"
                />
                <line
                  x1="28"
                  y1="100"
                  x2="356"
                  y2="100"
                  stroke="var(--border-strong)"
                  strokeWidth="1"
                />

                {/* Minimal Y labels */}
                <text
                  x="23"
                  y="17"
                  textAnchor="end"
                  fill="var(--ink-muted)"
                  fontSize="9"
                  fontFamily="var(--font-geist-mono), monospace"
                >
                  {Math.round(trendData.maxTotal)}
                </text>
                <text
                  x="23"
                  y="60"
                  textAnchor="end"
                  fill="var(--ink-muted)"
                  fontSize="9"
                  fontFamily="var(--font-geist-mono), monospace"
                >
                  {Math.round(trendData.maxTotal / 2)}
                </text>
                <text
                  x="23"
                  y="103"
                  textAnchor="end"
                  fill="var(--ink-muted)"
                  fontSize="9"
                  fontFamily="var(--font-geist-mono), monospace"
                >
                  0
                </text>

                {trendData.buckets.map((bucket, idx) => {
                  const chartH = 86;
                  const baseY = 100;
                  const slotW = (356 - 34) / trendData.buckets.length;
                  const barW = Math.min(20, slotW - 8);
                  const x = 34 + idx * slotW + (slotW - barW) / 2;

                  const hA = (bucket.A / trendData.maxTotal) * chartH;
                  const hB = (bucket.B / trendData.maxTotal) * chartH;
                  const hC = (bucket.C / trendData.maxTotal) * chartH;

                  const yA = baseY - hA;
                  const yB = yA - hB;
                  const yC = yB - hC;
                  const isHovered = hoveredAttemptIdx === idx;

                  return (
                    <g
                      key={`${bucket.label}-${idx}`}
                      className="cursor-pointer"
                      onMouseEnter={() => setHoveredAttemptIdx(idx)}
                      onFocus={() => setHoveredAttemptIdx(idx)}
                      opacity={hoveredAttemptIdx === null || isHovered ? 1 : 0.45}
                    >
                      <rect
                        x={34 + idx * slotW}
                        y={8}
                        width={slotW}
                        height={116}
                        fill="transparent"
                      />
                      {hA > 0 ? (
                        <rect
                          x={x}
                          y={yA}
                          width={barW}
                          height={hA}
                          rx={hB === 0 && hC === 0 ? 2 : 0}
                          fill="var(--brand)"
                        />
                      ) : null}
                      {hB > 0 ? (
                        <rect
                          x={x}
                          y={yB}
                          width={barW}
                          height={hB}
                          rx={hC === 0 ? 2 : 0}
                          fill="var(--accent-amber)"
                        />
                      ) : null}
                      {hC > 0 ? (
                        <rect
                          x={x}
                          y={yC}
                          width={barW}
                          height={hC}
                          rx="2"
                          fill="var(--border-strong)"
                        />
                      ) : null}
                      <text
                        x={x + barW / 2}
                        y="116"
                        textAnchor="middle"
                        fill={isHovered ? 'var(--ink)' : 'var(--ink-muted)'}
                        fontSize="8.5"
                        fontWeight={isHovered ? '600' : '400'}
                        fontFamily="var(--font-geist-mono), monospace"
                      >
                        {bucket.shortLabel}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          </div>

          {/* Recent Activity Delta Log */}
          <div className="space-y-2 border-t border-border pt-3.5">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-ink-muted">
                Recent Progress
              </span>
              {displayedBucket ? (
                <span className="font-mono text-[10px] text-ink-muted tabular-nums">
                  A:{Math.round(displayedBucket.A)} · B:{Math.round(displayedBucket.B)} · C:
                  {Math.round(displayedBucket.C)}
                </span>
              ) : null}
            </div>

            {recentActivity.length > 0 ? (
              <div className="space-y-1.5">
                {recentActivity.map((ev) => (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => onOpenTopic(ev.topicId)}
                    className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-1.5 py-1 text-left transition-colors hover:bg-surface-subtle"
                  >
                    <span className="inline-flex shrink-0 rounded border border-border bg-surface-subtle px-1.5 py-0.5 font-mono text-[10px] font-medium text-ink-secondary">
                      {ev.paperCode}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-xs text-ink">
                      {ev.topicName}
                    </span>
                    <span className="shrink-0 font-mono text-[10px] text-ink-muted tabular-nums">
                      {formatShortDate(ev.date)}
                    </span>
                    <DeltaBadge delta={ev.deltaPct} subtle={Math.abs(ev.deltaPct) < 0.5} />
                  </button>
                ))}
              </div>
            ) : (
              <div className="rounded-lg bg-surface-subtle/50 px-3 py-2 text-[11px] text-ink-muted">
                Log a pass to see live readiness deltas.
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
