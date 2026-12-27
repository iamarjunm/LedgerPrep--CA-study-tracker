'use client';

import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  CalendarCheck,
  Check,
  Plus,
  RefreshCw,
  Trash2,
  Wand2,
  X,
  Zap,
} from 'lucide-react';
import type {
  ConfidenceScore,
  OverallMetrics,
  PaperMeta,
  ScheduleMode,
  SlotType,
  StudySettings,
  TimetableSlot,
  TopicMetrics,
} from '@/types/study';
import { UPCOMING_ATTEMPTS } from '@/data';
import { diffDays, formatDayHeader } from '@/lib/dates';
import { computeScheduleStats, getSlotTypeLabel } from '@/lib/scheduler';
import {
  AbcBadge,
  AttemptSparkStrip,
  ConfidenceDots,
  DeltaBadge,
  SegmentedBar,
} from '@/components/ui/primitives';

export type QuickPlanAction =
  | 'fill_tier_a'
  | 'balanced_pair'
  | 'fill_today'
  | 'clear_open';

export interface PlanViewProps {
  timetable: TimetableSlot[];
  overall: OverallMetrics;
  settings: StudySettings;
  todayStr: string;
  onToggleSlot: (slotId: string) => void;
  onUpdateConfidence: (topicId: string, conf: ConfidenceScore | null) => void;
  onUpdateSettings: (patch: Partial<StudySettings>) => void;
  onRegenerate: () => void;
  onAddSlot: (payload: {
    date: string;
    topicId: string;
    type: SlotType;
    durationMins: number;
  }) => void;
  onSwapSlot: (slotId: string, newTopicId: string) => void;
  onRemoveSlot: (slotId: string) => void;
  onQuickAction: (action: QuickPlanAction) => void;
  onOpenTopic: (topicId: string) => void;
}

type RangeFilter = 'today' | 'week' | 'all';

const SLOT_MINUTE_OPTIONS = [45, 60, 90, 120] as const;
const DAILY_HOUR_OPTIONS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const;

const PAPER_ACCENT_VAR: Record<PaperMeta['accentKey'], string> = {
  emerald: 'var(--brand)',
  slate: 'var(--accent-slate)',
  amber: 'var(--accent-amber)',
  teal: 'var(--accent-teal)',
  stone: 'var(--accent-stone)',
  rust: 'var(--accent-rust)',
};

const SLOT_TYPE_BADGE_STYLES: Record<SlotType, string> = {
  first_study: 'border-teal/20 bg-teal-soft text-teal',
  revision: 'border-amber/20 bg-amber-soft text-amber',
  pyq_drill: 'border-brand/20 bg-brand-soft text-brand',
};

const SCHEDULE_MODES: { id: ScheduleMode; label: string; hint: string }[] = [
  { id: 'auto', label: 'Auto', hint: 'System builds full plan' },
  { id: 'hybrid', label: 'Hybrid', hint: 'Auto base + swap/add freely' },
  { id: 'manual', label: 'Manual', hint: 'You pick every topic' },
];

function formatTotalDuration(mins: number): string {
  if (mins < 60) return `${mins}m`;
  const hours = mins / 60;
  return Number.isInteger(hours) ? `${hours}h` : `${hours.toFixed(1)}h`;
}

export function PlanView({
  timetable,
  overall,
  settings,
  todayStr,
  onToggleSlot,
  onUpdateConfidence,
  onUpdateSettings,
  onRegenerate,
  onAddSlot,
  onSwapSlot,
  onRemoveSlot,
  onQuickAction,
  onOpenTopic,
}: PlanViewProps) {
  const [range, setRange] = useState<RangeFilter>('week');
  const [tierAOnly, setTierAOnly] = useState(false);
  const [paperFilter, setPaperFilter] = useState<string>('all');
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [swapSlot, setSwapSlot] = useState<TimetableSlot | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [datesExpanded, setDatesExpanded] = useState(false);

  const scheduleMode: ScheduleMode = settings.scheduleMode ?? 'hybrid';
  const upcomingAttempts = UPCOMING_ATTEMPTS[settings.exam];

  const { paperMap, topicMap, allTopics, activePaperIds, stats, overdueUndone } = useMemo(() => {
    const pMap = new Map<string, PaperMeta>();
    const tMap = new Map<string, TopicMetrics>();
    const list: TopicMetrics[] = [];
    const idSet = new Set<string>();

    for (const pm of overall.papers) {
      pMap.set(pm.paper.id, pm.paper);
      idSet.add(pm.paper.id);
      for (const tm of pm.topics) {
        tMap.set(tm.topic.id, tm);
        list.push(tm);
      }
    }

    list.sort((a, b) => b.priorityScore - a.priorityScore);

    const scopedSlots = timetable.filter((slot) => idSet.has(slot.paperId));
    let lateCount = 0;
    for (const slot of scopedSlots) {
      if (!slot.done && slot.date < todayStr) {
        lateCount += 1;
      }
    }

    return {
      paperMap: pMap,
      topicMap: tMap,
      allTopics: list,
      activePaperIds: idSet,
      stats: computeScheduleStats(scopedSlots, todayStr),
      overdueUndone: lateCount,
    };
  }, [timetable, overall.papers, todayStr]);

  const groupedDays = useMemo(() => {
    const dayMap = new Map<string, TimetableSlot[]>();

    for (const slot of timetable) {
      if (!activePaperIds.has(slot.paperId)) continue;
      if (paperFilter !== 'all' && slot.paperId !== paperFilter) continue;

      if (tierAOnly) {
        const tm = topicMap.get(slot.topicId);
        if (tm?.topic.abcTier !== 'A') continue;
      }

      const delta = diffDays(todayStr, slot.date);
      if (range === 'today' && delta !== 0) continue;
      if (range === 'week' && (delta < 0 || delta > 6)) continue;

      const existing = dayMap.get(slot.date);
      if (existing) {
        existing.push(slot);
      } else {
        dayMap.set(slot.date, [slot]);
      }
    }

    return Array.from(dayMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, slots]) => {
        const doneCount = slots.filter((s) => s.done).length;
        const totalMins = slots.reduce((acc, s) => acc + s.durationMins, 0);
        return {
          date,
          slots,
          doneCount,
          totalMins,
          isPast: date < todayStr,
        };
      });
  }, [timetable, activePaperIds, paperFilter, tierAOnly, range, todayStr, topicMap]);

  const effectivePaperFilter =
    paperFilter !== 'all' && !activePaperIds.has(paperFilter) ? 'all' : paperFilter;

  const daysToExam = diffDays(todayStr, settings.examDate);

  const handleAttemptChange = (label: string) => {
    const match = upcomingAttempts.find((a) => a.label === label);
    if (match) {
      onUpdateSettings({
        targetAttemptLabel: match.label,
        examDate: match.examDate,
        groupDates: { ...match.groupDates },
        paperDates: { ...match.paperDates },
      });
    } else {
      onUpdateSettings({ targetAttemptLabel: label });
    }
  };

  const handlePaperDateChange = (paperId: string, newDate: string) => {
    const current = settings.paperDates ?? {};
    const nextPaperDates = { ...current, [paperId]: newDate };
    const dates = Object.values(nextPaperDates).filter(Boolean).sort();
    onUpdateSettings({
      paperDates: nextPaperDates,
      examDate: dates[0] ?? settings.examDate,
    });
  };

  const handleModeChange = (mode: ScheduleMode) => {
    onUpdateSettings({ scheduleMode: mode });
    if (mode === 'auto') {
      onRegenerate();
    }
  };

  return (
    <div className="space-y-4">
      {/* Mode Selector + Quick Automated Buttons */}
      <section className="card-surface rounded-2xl p-4 space-y-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          {/* 3-Way Schedule Mode */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center rounded-lg border border-border bg-surface-subtle p-0.5">
              {SCHEDULE_MODES.map((m) => {
                const active = scheduleMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => handleModeChange(m.id)}
                    title={m.hint}
                    className={`cursor-pointer rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                      active
                        ? 'border border-border bg-surface text-ink shadow-xs'
                        : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    {m.label}
                  </button>
                );
              })}
            </div>
            <span className="text-[11px] text-ink-muted">
              {SCHEDULE_MODES.find((m) => m.id === scheduleMode)?.hint}
            </span>
          </div>

          {/* Primary Add / Rebuild */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setAddModalOpen(true)}
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-border-strong bg-surface px-3 text-xs font-medium text-ink transition-colors hover:bg-surface-hover"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={2} />
              Add Topic
            </button>
            <button
              type="button"
              onClick={onRegenerate}
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg bg-brand px-3.5 text-xs font-semibold text-brand-fg transition-colors hover:bg-brand-hover"
            >
              <RefreshCw className="h-3.5 w-3.5" strokeWidth={2} />
              Auto-Build
            </button>
          </div>
        </div>

        {/* One-Tap Quick Action Buttons */}
        <div className="flex flex-wrap items-center gap-1.5 border-t border-border pt-3">
          <span className="mr-1 inline-flex items-center gap-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
            <Zap className="h-3 w-3 text-brand" strokeWidth={2} />
            Quick Fill
          </span>
          <button
            type="button"
            onClick={() => onQuickAction('fill_today')}
            className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-border bg-surface-subtle px-2.5 py-1 text-[11px] font-medium text-ink-secondary transition-colors hover:border-brand/40 hover:bg-brand-soft hover:text-brand"
          >
            <Wand2 className="h-3 w-3" strokeWidth={1.75} />
            Fill Today
          </button>
          <button
            type="button"
            onClick={() => onQuickAction('fill_tier_a')}
            className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-border bg-surface-subtle px-2.5 py-1 text-[11px] font-medium text-ink-secondary transition-colors hover:border-rust/40 hover:bg-rust-soft hover:text-rust"
          >
            Top 2 Must-Do
          </button>
          <button
            type="button"
            onClick={() => onQuickAction('balanced_pair')}
            className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-border bg-surface-subtle px-2.5 py-1 text-[11px] font-medium text-ink-secondary transition-colors hover:border-teal/40 hover:bg-teal-soft hover:text-teal"
          >
            1 Practical + 1 Theory
          </button>
          {confirmClear ? (
            <div className="inline-flex items-center gap-1 rounded-md border border-rust/30 bg-rust-soft px-2 py-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => {
                  onQuickAction('clear_open');
                  onUpdateSettings({ scheduleMode: 'manual' });
                  setConfirmClear(false);
                }}
                className="cursor-pointer font-semibold text-rust hover:underline"
              >
                Confirm clear
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="cursor-pointer text-ink-muted hover:text-ink"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-border bg-surface px-2.5 py-1 text-[11px] font-medium text-ink-muted transition-colors hover:border-rust/30 hover:text-rust"
            >
              <Trash2 className="h-3 w-3" strokeWidth={1.75} />
              Clear Open
            </button>
          )}
        </div>

        {/* Compact Settings Row */}
        <div className="grid grid-cols-2 gap-3 border-t border-border pt-3 sm:grid-cols-3 lg:flex lg:flex-wrap lg:items-end lg:gap-3">
          <label className="flex flex-col gap-1">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
              Attempt
            </span>
            <select
              value={settings.targetAttemptLabel}
              onChange={(e) => handleAttemptChange(e.target.value)}
              className="h-8 cursor-pointer rounded-lg border border-border bg-surface px-2.5 font-mono text-xs font-medium text-ink focus:border-brand focus:outline-none"
            >
              {upcomingAttempts.map((a) => (
                <option key={a.label} value={a.label}>
                  {a.label}
                </option>
              ))}
              {!upcomingAttempts.some((a) => a.label === settings.targetAttemptLabel) ? (
                <option value={settings.targetAttemptLabel}>
                  {settings.targetAttemptLabel}
                </option>
              ) : null}
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
              Exam Date
            </span>
            <input
              type="date"
              value={settings.examDate}
              onChange={(e) => onUpdateSettings({ examDate: e.target.value })}
              className="h-8 rounded-lg border border-border bg-surface px-2.5 font-mono text-xs text-ink tabular-nums focus:border-brand focus:outline-none"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
              Daily Hrs
            </span>
            <select
              value={settings.dailyHours}
              onChange={(e) => onUpdateSettings({ dailyHours: Number(e.target.value) })}
              className="h-8 cursor-pointer rounded-lg border border-border bg-surface px-2.5 font-mono text-xs font-medium text-ink tabular-nums focus:border-brand focus:outline-none"
            >
              {DAILY_HOUR_OPTIONS.map((h) => (
                <option key={h} value={h}>
                  {h}h / day
                </option>
              ))}
            </select>
          </label>

          <div className="col-span-2 flex flex-col gap-1 sm:col-span-2 lg:col-span-1">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
              Block Size
            </span>
            <div className="inline-flex h-8 items-center rounded-lg border border-border bg-surface-subtle p-0.5">
              {SLOT_MINUTE_OPTIONS.map((mins) => {
                const active = settings.slotMinutes === mins;
                return (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => onUpdateSettings({ slotMinutes: mins })}
                    className={`flex-1 cursor-pointer rounded-md px-2 py-1 font-mono text-[11px] font-medium tabular-nums transition-colors ${
                      active
                        ? 'border border-border bg-surface text-ink shadow-xs'
                        : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    {mins}m
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setDatesExpanded((v) => !v)}
            className="h-8 cursor-pointer rounded-lg border border-border bg-surface-subtle px-2.5 text-xs font-medium text-ink-secondary transition-colors hover:border-brand/40 hover:text-brand"
          >
            {datesExpanded ? 'Hide Paper Dates' : 'Paper Dates (G1/G2)'}
          </button>
        </div>

        {/* Editable Per-Paper Exam Dates (G1 & G2 separate dates!) */}
        {datesExpanded ? (
          <div className="grid grid-cols-1 gap-2 border-t border-border pt-3 sm:grid-cols-2 lg:grid-cols-3">
            {overall.papers.map((pm) => {
              const pDate = settings.paperDates?.[pm.paper.id] ?? settings.examDate;
              const pDays = diffDays(todayStr, pDate);
              return (
                <label
                  key={pm.paper.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-border bg-bg px-2.5 py-1.5"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-[10px] font-bold text-brand">
                        {pm.paper.code} · {pm.paper.group}
                      </span>
                      <span className="truncate text-xs font-medium text-ink">
                        {pm.paper.shortName}
                      </span>
                    </div>
                    <div className="font-mono text-[10px] text-ink-muted tabular-nums">
                      {pDays > 0 ? `${pDays} days left` : pDays === 0 ? 'Today' : 'Passed'}
                    </div>
                  </div>
                  <input
                    type="date"
                    value={pDate}
                    onChange={(e) => handlePaperDateChange(pm.paper.id, e.target.value)}
                    className="h-7 rounded border border-border bg-surface px-1.5 font-mono text-[11px] text-ink tabular-nums focus:border-brand focus:outline-none"
                  />
                </label>
              );
            })}
          </div>
        ) : null}
      </section>

      {/* Compact Stats Ribbon */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="card-surface flex flex-col gap-1 rounded-xl px-3.5 py-3">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
              Today
            </span>
            <span className="font-mono text-[10px] text-ink-muted tabular-nums">
              {daysToExam > 0 ? `${daysToExam}d left` : daysToExam === 0 ? 'Exam' : 'Past'}
            </span>
          </div>
          <div className="font-mono text-xl font-semibold leading-tight text-ink tabular-nums">
            {stats.todayDone}
            <span className="text-sm font-normal text-ink-muted">/{stats.todayTotal}</span>
          </div>
        </div>

        <div className="card-surface flex flex-col gap-1 rounded-xl px-3.5 py-3">
          <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
            Next 7d
          </span>
          <div className="font-mono text-xl font-semibold leading-tight text-ink tabular-nums">
            {stats.weekDone}
            <span className="text-sm font-normal text-ink-muted">/{stats.weekTotal}</span>
          </div>
        </div>

        <div className="card-surface flex flex-col gap-1 rounded-xl px-3.5 py-3">
          <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
            Consistency
          </span>
          <div className="flex items-baseline gap-2">
            <span className="font-mono text-xl font-semibold leading-tight text-ink tabular-nums">
              {stats.totalSlots > 0 ? `${stats.adherencePct}%` : '—'}
            </span>
            {overdueUndone > 0 ? (
              <span className="rounded border border-rust/20 bg-rust-soft px-1.5 py-0.5 font-mono text-[10px] font-medium text-rust tabular-nums">
                {overdueUndone} late
              </span>
            ) : null}
          </div>
        </div>

        <div className="card-surface flex flex-col justify-between gap-2 rounded-xl px-3.5 py-3">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
              Mix
            </span>
            <span className="font-mono text-[10px] text-ink-muted tabular-nums">
              {stats.totalDone}/{stats.totalSlots}
            </span>
          </div>
          <SegmentedBar
            height={6}
            segments={[
              {
                value: stats.practicalPct,
                color: 'var(--brand)',
                label: `Practical ${stats.practicalPct}%`,
              },
              {
                value: stats.theoryPct,
                color: 'var(--accent-amber)',
                label: `Theory ${stats.theoryPct}%`,
              },
            ]}
          />
          <div className="flex items-center justify-between font-mono text-[10px] text-ink-secondary tabular-nums">
            <span className="inline-flex items-center gap-1">
              <span className="h-1.5 w-1.5 rounded-full bg-brand" />
              Prac {stats.practicalPct}%
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-1.5 w-1.5 rounded-full bg-amber" />
              Theo {stats.theoryPct}%
            </span>
          </div>
        </div>
      </section>

      {/* View Toggle & Filter Bar */}
      <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-lg border border-border bg-surface-subtle p-0.5">
            {(
              [
                { id: 'today', label: 'Today' },
                { id: 'week', label: '7 Days' },
                { id: 'all', label: 'All' },
              ] as { id: RangeFilter; label: string }[]
            ).map((opt) => {
              const active = range === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setRange(opt.id)}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                    active
                      ? 'border border-border bg-surface text-ink shadow-xs'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {opt.label}
                  {opt.id === 'all' && overdueUndone > 0 ? (
                    <span className="h-1.5 w-1.5 rounded-full bg-rust" />
                  ) : null}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setTierAOnly((prev) => !prev)}
            className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors ${
              tierAOnly
                ? 'border-rust/25 bg-rust-soft text-rust'
                : 'border-border bg-surface text-ink-secondary hover:border-border-strong hover:text-ink'
            }`}
          >
            <span className="font-mono text-[10px] font-bold">A</span>
            Must-Do Only
          </button>
        </div>

        <div className="-mx-1 flex items-center gap-1.5 overflow-x-auto px-1 pb-0.5">
          <button
            type="button"
            onClick={() => setPaperFilter('all')}
            className={`shrink-0 cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
              effectivePaperFilter === 'all'
                ? 'border-brand/25 bg-brand-soft text-brand'
                : 'border-border bg-surface text-ink-secondary hover:border-border-strong hover:text-ink'
            }`}
          >
            All
          </button>
          {overall.papers.map((pm) => {
            const active = effectivePaperFilter === pm.paper.id;
            const accent = PAPER_ACCENT_VAR[pm.paper.accentKey];
            return (
              <button
                key={pm.paper.id}
                type="button"
                onClick={() => setPaperFilter(active ? 'all' : pm.paper.id)}
                className={`shrink-0 cursor-pointer rounded-lg border px-2 py-1 font-mono text-[11px] font-medium transition-colors ${
                  active
                    ? 'border-border-strong bg-surface text-ink shadow-xs'
                    : 'border-border bg-surface text-ink-secondary hover:border-border-strong hover:text-ink'
                }`}
                style={active ? { color: accent, borderColor: accent } : undefined}
              >
                {pm.paper.code}
              </button>
            );
          })}
        </div>
      </div>

      {/* Day-Grouped Timeline Cards */}
      {groupedDays.length > 0 ? (
        <div className="space-y-4">
          {groupedDays.map((group) => {
            const allDone = group.doneCount === group.slots.length;
            const hasOverdue = group.isPast && !allDone;
            const dayHeader = formatDayHeader(group.date, todayStr);
            return (
              <section key={group.date} className="space-y-2">
                <div className="flex items-center justify-between px-1">
                  <div className="flex items-center gap-2">
                    <h2
                      className={`text-xs font-semibold tracking-tight sm:text-[13px] ${
                        dayHeader.isToday ? 'text-brand' : 'text-ink'
                      }`}
                    >
                      {dayHeader.title}
                    </h2>
                    <span className="font-mono text-[10px] text-ink-muted">
                      {dayHeader.subtitle}
                    </span>
                    {hasOverdue ? (
                      <span className="rounded border border-rust/20 bg-rust-soft px-1.5 py-0.5 font-mono text-[10px] font-semibold text-rust">
                        Late
                      </span>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-2 font-mono text-[11px] text-ink-muted tabular-nums">
                    <span className={allDone ? 'font-semibold text-brand' : ''}>
                      {group.doneCount}/{group.slots.length}
                    </span>
                    <span>·</span>
                    <span>{formatTotalDuration(group.totalMins)}</span>
                  </div>
                </div>

                <div className="card-surface divide-y divide-border overflow-hidden rounded-2xl">
                  {group.slots.map((slot) => {
                    const tm = topicMap.get(slot.topicId);
                    const paper = paperMap.get(slot.paperId);
                    const accent = paper ? PAPER_ACCENT_VAR[paper.accentKey] : 'var(--ink-muted)';
                    const badgeLabel = slot.label || getSlotTypeLabel(slot);

                    return (
                      <div
                        key={slot.id}
                        className={`transition-colors ${
                          slot.done ? 'bg-surface-subtle/35' : 'hover:bg-surface-subtle/30'
                        }`}
                      >
                        <div className="flex items-center gap-2 px-3 py-2.5 sm:gap-3 sm:px-4">
                          {/* Checkbox */}
                          <button
                            type="button"
                            onClick={() => onToggleSlot(slot.id)}
                            aria-label={slot.done ? 'Mark session incomplete' : 'Mark session complete'}
                            className={`inline-flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded-md border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${
                              slot.done
                                ? 'border-brand bg-brand text-brand-fg'
                                : 'border-border-strong bg-surface hover:border-brand'
                            }`}
                          >
                            {slot.done ? <Check className="h-3 w-3" strokeWidth={2.75} /> : null}
                          </button>

                          {/* Session Badge */}
                          <span
                            className={`inline-flex w-[44px] shrink-0 items-center justify-center rounded border px-1 py-0.5 font-mono text-[10px] font-semibold ${SLOT_TYPE_BADGE_STYLES[slot.type]}`}
                          >
                            {badgeLabel}
                          </span>

                          {/* Topic Identity */}
                          <div className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-2">
                            <button
                              type="button"
                              onClick={() => onOpenTopic(slot.topicId)}
                              title={tm?.topic.name}
                              className={`min-w-0 truncate cursor-pointer text-left text-[13px] font-medium transition-colors hover:text-brand ${
                                slot.done ? 'text-ink-muted line-through' : 'text-ink'
                              }`}
                            >
                              {tm?.topic.shortName ?? 'Topic'}
                            </button>

                            <span
                              className="hidden shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold sm:inline-flex"
                              style={{
                                color: accent,
                                backgroundColor: `color-mix(in srgb, ${accent} 12%, transparent)`,
                              }}
                            >
                              {paper?.code ?? 'P?'}
                            </span>

                            {tm ? (
                              <span className="hidden shrink-0 sm:inline-flex">
                                <AbcBadge tier={tm.topic.abcTier} />
                              </span>
                            ) : null}

                            {slot.isOverride ? (
                              <span className="hidden shrink-0 rounded border border-border-strong bg-surface-subtle px-1 py-0.5 font-mono text-[9px] font-medium text-ink-secondary sm:inline-flex">
                                Custom
                              </span>
                            ) : null}
                          </div>

                          {/* Compact 10-attempt spark strip */}
                          {tm ? (
                            <div className="hidden shrink-0 md:inline-flex">
                              <AttemptSparkStrip
                                marks={tm.topic.last10Marks}
                                labels={overall.attemptLabels}
                                height={18}
                                compact
                              />
                            </div>
                          ) : null}

                          {/* Swap / Override & Remove + Status */}
                          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                            {!slot.done ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => setSwapSlot(slot)}
                                  title="Swap this slot to study a different topic"
                                  aria-label="Swap topic for this slot"
                                  className="inline-flex h-6 cursor-pointer items-center gap-1 rounded-md border border-border bg-surface px-1.5 text-[10px] font-medium text-ink-secondary transition-colors hover:border-brand/40 hover:text-brand"
                                >
                                  <ArrowLeftRight className="h-3 w-3" strokeWidth={1.75} />
                                  <span className="hidden sm:inline">Swap</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onRemoveSlot(slot.id)}
                                  title="Remove slot"
                                  aria-label="Remove slot"
                                  className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-md text-ink-muted transition-colors hover:bg-rust-soft hover:text-rust"
                                >
                                  <X className="h-3 w-3" strokeWidth={2} />
                                </button>
                              </>
                            ) : null}

                            {slot.done ? (
                              <span className="inline-flex items-center gap-1 rounded border border-brand/20 bg-brand-soft px-1.5 py-[2px] font-mono text-[10px] font-semibold text-brand">
                                <Check className="h-2.5 w-2.5" strokeWidth={2.75} />
                                Done
                              </span>
                            ) : (
                              <DeltaBadge
                                delta={tm?.nextPassDeltaPct ?? 0}
                                subtle={(tm?.nextPassDeltaPct ?? 0) <= 0}
                              />
                            )}
                            <span className="w-8 text-right font-mono text-[11px] text-ink-muted tabular-nums">
                              {slot.durationMins}m
                            </span>
                          </div>
                        </div>

                        {slot.done && tm ? (
                          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 pl-11 pr-3.5 sm:pl-12 sm:pr-4">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">
                                Confidence
                              </span>
                              <ConfidenceDots
                                value={tm.topic.confidence}
                                onChange={(conf) => onUpdateConfidence(slot.topicId, conf)}
                                size="sm"
                              />
                              <span className="font-mono text-[10px] text-ink-muted tabular-nums">
                                {tm.topic.confidence !== null
                                  ? `${tm.topic.confidence}/5`
                                  : 'Tap to rate'}
                              </span>
                            </div>
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      ) : (
        <div className="card-surface flex flex-col items-center justify-center gap-3 rounded-2xl p-10 text-center">
          <CalendarCheck className="h-6 w-6 text-ink-muted" strokeWidth={1.5} />
          <div className="text-sm font-medium text-ink">
            {scheduleMode === 'manual'
              ? 'Clean slate — add topics you want to study'
              : 'No sessions in this range'}
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => setAddModalOpen(true)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-border-strong bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-hover"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={2} />
              Pick Topic
            </button>
            <button
              type="button"
              onClick={() => onQuickAction('fill_today')}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-brand px-3 py-1.5 text-xs font-semibold text-brand-fg hover:bg-brand-hover"
            >
              <Wand2 className="h-3.5 w-3.5" strokeWidth={2} />
              Auto-Fill Today
            </button>
          </div>
        </div>
      )}

      {/* Add Custom Study Slot Modal */}
      {addModalOpen ? (
        <AddSlotModal
          todayStr={todayStr}
          defaultDuration={settings.slotMinutes}
          topics={allTopics}
          paperMap={paperMap}
          onClose={() => setAddModalOpen(false)}
          onAdd={(payload) => {
            onAddSlot(payload);
            setAddModalOpen(false);
          }}
        />
      ) : null}

      {/* Swap Topic Override Modal */}
      {swapSlot ? (
        <SwapSlotModal
          slot={swapSlot}
          topics={allTopics}
          paperMap={paperMap}
          onClose={() => setSwapSlot(null)}
          onSwap={(newTopicId) => {
            onSwapSlot(swapSlot.id, newTopicId);
            setSwapSlot(null);
          }}
        />
      ) : null}
    </div>
  );
}

function AddSlotModal({
  todayStr,
  defaultDuration,
  topics,
  paperMap,
  onClose,
  onAdd,
}: {
  todayStr: string;
  defaultDuration: number;
  topics: TopicMetrics[];
  paperMap: Map<string, PaperMeta>;
  onClose: () => void;
  onAdd: (payload: {
    date: string;
    topicId: string;
    type: SlotType;
    durationMins: number;
  }) => void;
}) {
  const [date, setDate] = useState(todayStr);
  const [topicId, setTopicId] = useState(topics[0]?.topic.id ?? '');
  const [type, setType] = useState<SlotType>('first_study');
  const [durationMins, setDurationMins] = useState(defaultDuration);
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return topics;
    return topics.filter((tm) => {
      const p = paperMap.get(tm.topic.paperId);
      return `${tm.topic.shortName} ${tm.topic.name} ${p?.code ?? ''} ${p?.shortName ?? ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [topics, query, paperMap]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/30 p-4 backdrop-blur-xs">
      <div className="card-surface animate-pop-in w-full max-w-md rounded-2xl p-5 space-y-3.5">
        <div className="flex items-center justify-between border-b border-border pb-3">
          <h3 className="text-sm font-semibold text-ink">Add Topic to Timetable</h3>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-md p-1 text-ink-muted hover:bg-surface-subtle hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1">
            <span className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">Date</span>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="h-8 rounded-lg border border-border bg-bg px-2.5 font-mono text-xs text-ink focus:border-brand focus:outline-none"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">Length</span>
            <select
              value={durationMins}
              onChange={(e) => setDurationMins(Number(e.target.value))}
              className="h-8 rounded-lg border border-border bg-bg px-2.5 font-mono text-xs text-ink focus:border-brand focus:outline-none"
            >
              {SLOT_MINUTE_OPTIONS.map((m) => (
                <option key={m} value={m}>{m} min</option>
              ))}
            </select>
          </label>
        </div>

        <div className="flex gap-1.5">
          {(
            [
              { id: 'first_study', label: 'Study' },
              { id: 'revision', label: 'Revise' },
              { id: 'pyq_drill', label: 'PYQ Drill' },
            ] as { id: SlotType; label: string }[]
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setType(opt.id)}
              className={`flex-1 cursor-pointer rounded-lg border py-1.5 text-xs font-medium transition-colors ${
                type === opt.id
                  ? 'border-brand/30 bg-brand-soft text-brand'
                  : 'border-border bg-surface text-ink-secondary'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="space-y-1.5">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search chapter or paper (e.g. P3, ITC)…"
            className="h-8 w-full rounded-lg border border-border bg-bg px-3 text-xs text-ink placeholder:text-ink-muted focus:border-brand focus:outline-none"
          />
          <div className="max-h-52 divide-y divide-border overflow-y-auto rounded-xl border border-border bg-bg">
            {filtered.map((tm) => {
              const p = paperMap.get(tm.topic.paperId);
              const selected = tm.topic.id === topicId;
              return (
                <button
                  key={tm.topic.id}
                  type="button"
                  onClick={() => setTopicId(tm.topic.id)}
                  className={`flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-2 text-left text-xs transition-colors ${
                    selected ? 'bg-brand-soft text-brand' : 'hover:bg-surface-subtle text-ink'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="font-mono text-[10px] font-semibold text-ink-muted">
                      {p?.code}
                    </span>
                    <AbcBadge tier={tm.topic.abcTier} />
                    <span className="truncate font-medium">{tm.topic.shortName}</span>
                  </div>
                  <DeltaBadge delta={tm.nextPassDeltaPct} />
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-lg px-3 py-1.5 text-xs font-medium text-ink-secondary hover:bg-surface-subtle"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!topicId}
            onClick={() => onAdd({ date, topicId, type, durationMins })}
            className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-brand px-4 py-1.5 text-xs font-semibold text-brand-fg hover:bg-brand-hover disabled:opacity-40"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Slot
          </button>
        </div>
      </div>
    </div>
  );
}

function SwapSlotModal({
  slot,
  topics,
  paperMap,
  onClose,
  onSwap,
}: {
  slot: TimetableSlot;
  topics: TopicMetrics[];
  paperMap: Map<string, PaperMeta>;
  onClose: () => void;
  onSwap: (newTopicId: string) => void;
}) {
  const [query, setQuery] = useState('');
  const current = topics.find((t) => t.topic.id === slot.topicId);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return topics.filter((tm) => {
      if (tm.topic.id === slot.topicId) return false;
      if (!q) return true;
      const p = paperMap.get(tm.topic.paperId);
      return `${tm.topic.shortName} ${tm.topic.name} ${p?.code ?? ''} ${p?.shortName ?? ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [topics, query, slot.topicId, paperMap]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/30 p-4 backdrop-blur-xs">
      <div className="card-surface animate-pop-in w-full max-w-md rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between border-b border-border pb-3">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">
              Override scheduled topic
            </div>
            <h3 className="text-sm font-semibold text-ink">
              Swap “{current?.topic.shortName ?? 'Slot'}”
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-md p-1 text-ink-muted hover:bg-surface-subtle hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <input
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="What do you want to study instead?"
          className="h-8 w-full rounded-lg border border-border bg-bg px-3 text-xs text-ink placeholder:text-ink-muted focus:border-brand focus:outline-none"
        />

        <div className="max-h-64 divide-y divide-border overflow-y-auto rounded-xl border border-border bg-bg">
          {filtered.slice(0, 40).map((tm) => {
            const p = paperMap.get(tm.topic.paperId);
            return (
              <button
                key={tm.topic.id}
                type="button"
                onClick={() => onSwap(tm.topic.id)}
                className="flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-2 text-left text-xs text-ink transition-colors hover:bg-brand-soft hover:text-brand"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span className="font-mono text-[10px] font-semibold text-ink-muted">
                    {p?.code}
                  </span>
                  <AbcBadge tier={tm.topic.abcTier} />
                  <span className="truncate font-medium">{tm.topic.shortName}</span>
                </div>
                <DeltaBadge delta={tm.nextPassDeltaPct} />
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
