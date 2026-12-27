'use client';

import React, { useEffect, useState } from 'react';
import {
  Check,
  Minus,
  Star,
  Trash2,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import type {
  ConfidenceScore,
  Topic,
  TopicMetrics,
  TrackingMode,
} from '@/types/study';
import { formatChapterRef } from '@/lib/chapters';
import {
  AbcBadge,
  AttemptSparkStrip,
  ConfidenceDots,
  DeltaBadge,
  SegmentedBar,
  StudyCountStepper,
} from './ui/primitives';

export interface TopicDrawerProps {
  metric: TopicMetrics | null;
  attemptLabels: string[];
  trackingMode: TrackingMode;
  onClose: () => void;
  onUpdate: (topicId: string, patch: Partial<Topic>) => void;
  onDelete: (topicId: string) => void;
}

const TARGET_PASS_OPTIONS = [1, 2, 3, 4, 5];

const CONFIDENCE_LABELS: Record<ConfidenceScore, string> = {
  1: 'Weak',
  2: 'Shaky',
  3: 'Okay',
  4: 'Solid',
  5: 'Locked',
};

function derivePaperCode(paperId: string): string {
  const match = paperId.match(/p(\d+)$/i);
  return match ? `P${match[1]}` : paperId.toUpperCase();
}

function formatNum(value: number, decimals = 1): string {
  if (!Number.isFinite(value)) return '0';
  return Number.isInteger(value) ? `${value}` : value.toFixed(decimals);
}

function normalizeLast10(marks: number[]): number[] {
  const next = marks.slice(-10).map((m) => (Number.isFinite(m) ? Math.max(0, m) : 0));
  while (next.length < 10) next.unshift(0);
  return next;
}

export function TopicDrawer({
  metric,
  attemptLabels,
  trackingMode,
  onClose,
  onUpdate,
  onDelete,
}: TopicDrawerProps) {
  if (!metric) return null;

  return (
    <TopicDrawerContent
      key={metric.topic.id}
      metric={metric}
      attemptLabels={attemptLabels}
      trackingMode={trackingMode}
      onClose={onClose}
      onUpdate={onUpdate}
      onDelete={onDelete}
    />
  );
}

function TopicDrawerContent({
  metric,
  attemptLabels,
  trackingMode,
  onClose,
  onUpdate,
  onDelete,
}: Omit<TopicDrawerProps, 'metric'> & { metric: TopicMetrics }) {
  const [confirmingDelete, setConfirmingDelete] = useState(false);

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

  const { topic } = metric;
  const marks = normalizeLast10(topic.last10Marks);
  const paperCode = derivePaperCode(topic.paperId);
  const masteryPct = Math.round(metric.effectiveMastery * 100);
  const nextDeltaWithinTopic =
    metric.scopeWeightPct > 0
      ? Math.min(
          Math.max(0, 100 - masteryPct),
          (metric.nextPassDeltaPct / metric.scopeWeightPct) * 100
        )
      : 0;

  const trendLabel =
    Math.abs(metric.trendDelta) < 0.2
      ? 'Flat'
      : `${metric.trendDelta > 0 ? '+' : ''}${metric.trendDelta.toFixed(1)}m`;

  const handleMarkChange = (index: number, raw: string) => {
    const parsed = raw === '' ? 0 : Number.parseFloat(raw);
    const value = Number.isFinite(parsed) ? Math.min(100, Math.max(0, parsed)) : 0;
    const updatedMarks = [...marks];
    updatedMarks[index] = value;
    const sum = updatedMarks.reduce((acc, m) => acc + m, 0);
    const avgMarks = Math.round((sum / updatedMarks.length) * 10) / 10;
    onUpdate(topic.id, { last10Marks: updatedMarks, avgMarks });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={`Topic details: ${topic.name}`}
    >
      <div
        className="fixed inset-0 bg-ink/25 backdrop-blur-[1px] transition-opacity dark:bg-black/55"
        onClick={onClose}
        aria-hidden="true"
      />

      <aside className="animate-pop-in relative z-10 flex h-full w-full max-w-lg flex-col border-l border-border bg-surface shadow-[var(--shadow-pop)]">
        {/* Sticky Header */}
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-5 py-3.5">
          <div className="flex min-w-0 items-center gap-2">
            <AbcBadge tier={topic.abcTier} />
            <span className="rounded-[4px] border border-border bg-surface-subtle px-1.5 py-[2px] font-mono text-[10px] font-medium text-ink-secondary">
              {paperCode} · {topic.group}{formatChapterRef(topic) ? ` · ${formatChapterRef(topic)}` : ''}
            </span>
            <span className="truncate text-[11px] text-ink-muted">
              {topic.module}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => onUpdate(topic.id, { important: !topic.important })}
              title={topic.important ? 'Unpin priority' : 'Pin priority'}
              aria-label={topic.important ? 'Unpin priority topic' : 'Pin priority topic'}
              aria-pressed={topic.important}
              className={`inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border transition-colors ${
                topic.important
                  ? 'border-amber/30 bg-amber-soft text-amber'
                  : 'border-border bg-surface text-ink-muted hover:bg-surface-hover hover:text-ink'
              }`}
            >
              <Star
                size={14}
                strokeWidth={1.75}
                className={topic.important ? 'fill-current' : ''}
              />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close topic drawer"
              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border border-border bg-surface text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink"
            >
              <X size={15} strokeWidth={1.75} />
            </button>
          </div>
        </header>

        {/* Scrollable Content */}
        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5">
          {/* Editable Title */}
          <div className="space-y-2">
            <label htmlFor="topic-drawer-name" className="sr-only">
              Topic title
            </label>
            <input
              id="topic-drawer-name"
              type="text"
              value={topic.name}
              onChange={(e) => onUpdate(topic.id, { name: e.target.value })}
              placeholder="Topic name"
              className="w-full rounded-md border border-transparent bg-transparent px-1.5 py-1 -mx-1.5 text-lg font-semibold tracking-tight text-ink outline-none transition-colors hover:border-border focus:border-border-strong focus:bg-bg"
            />
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-1.5 text-[11px] text-ink-muted">
                <span>Short</span>
                <input
                  type="text"
                  value={topic.shortName}
                  onChange={(e) => onUpdate(topic.id, { shortName: e.target.value })}
                  placeholder="Compact label"
                  className="w-36 rounded border border-border bg-bg px-2 py-0.5 text-xs text-ink outline-none transition-colors focus:border-border-strong"
                />
              </label>
              <span className="font-mono text-[11px] text-ink-muted tabular-nums">
                {topic.weightPct.toFixed(1)}% paper · {metric.scopeWeightPct.toFixed(1)}% scope
              </span>
            </div>
          </div>

          {/* 4-Tile Metrics Strip */}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="rounded-lg border border-border bg-bg px-3 py-2.5">
              <div className="text-[10px] font-medium uppercase tracking-[0.06em] text-ink-muted">
                Earned
              </div>
              <div className="mt-1 font-mono text-base font-semibold text-ink tabular-nums">
                {metric.earnedScopePct.toFixed(1)}%
              </div>
            </div>

            <div className="rounded-lg border border-border bg-bg px-3 py-2.5">
              <div className="text-[10px] font-medium uppercase tracking-[0.06em] text-ink-muted">
                Next Pass
              </div>
              <div className="mt-1.5 flex items-center">
                <DeltaBadge delta={metric.nextPassDeltaPct} />
              </div>
            </div>

            <div className="rounded-lg border border-border bg-bg px-3 py-2.5">
              <div className="text-[10px] font-medium uppercase tracking-[0.06em] text-ink-muted">
                Remaining
              </div>
              <div className="mt-1 font-mono text-base font-semibold text-ink-secondary tabular-nums">
                {metric.remainingScopePct.toFixed(1)}%
              </div>
            </div>

            <div className="rounded-lg border border-border bg-bg px-3 py-2.5">
              <div className="text-[10px] font-medium uppercase tracking-[0.06em] text-ink-muted">
                Frequency
              </div>
              <div className="mt-1 flex items-center gap-1.5">
                <span className="font-mono text-base font-semibold text-ink tabular-nums">
                  {metric.frequency}/10
                </span>
                <span
                  className={`inline-flex items-center gap-0.5 font-mono text-[10px] tabular-nums ${
                    metric.trendDelta >= 0.2
                      ? 'text-brand'
                      : metric.trendDelta <= -0.2
                        ? 'text-rust'
                        : 'text-ink-muted'
                  }`}
                  title="Recent 5 vs prior 5 attempts"
                >
                  {metric.trendDelta >= 0.2 ? (
                    <TrendingUp size={11} strokeWidth={1.75} />
                  ) : metric.trendDelta <= -0.2 ? (
                    <TrendingDown size={11} strokeWidth={1.75} />
                  ) : (
                    <Minus size={11} strokeWidth={1.75} />
                  )}
                  {trendLabel}
                </span>
              </div>
            </div>
          </div>

          {/* Mastery Bar & Controls */}
          <section className="space-y-4 rounded-xl border border-border bg-bg/60 p-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-medium uppercase tracking-[0.06em] text-ink-muted">
                  Topic Mastery
                </span>
                <span className="font-mono font-semibold text-ink tabular-nums">
                  {masteryPct}%
                  {metric.nextPassDeltaPct > 0.05 ? (
                    <span className="ml-1.5 font-normal text-ink-muted">
                      (→ {Math.min(100, Math.round(masteryPct + nextDeltaWithinTopic))}%)
                    </span>
                  ) : null}
                </span>
              </div>
              <SegmentedBar
                height={7}
                segments={[
                  {
                    value: masteryPct,
                    color: 'var(--brand)',
                    label: `Earned ${masteryPct}%`,
                  },
                  {
                    value: nextDeltaWithinTopic,
                    color: 'color-mix(in srgb, var(--brand) 28%, var(--bar-empty))',
                    label: 'Next pass gain',
                  },
                ]}
              />
            </div>

            <div className="h-px bg-border" />

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs font-medium text-ink">Times Studied</div>
                <div className="text-[11px] text-ink-muted">
                  {topic.timesStudied === 0
                    ? 'Untouched'
                    : topic.timesStudied >= topic.targetPasses
                      ? 'Target hit'
                      : `${topic.targetPasses - topic.timesStudied} left`}
                </div>
              </div>
              <StudyCountStepper
                count={topic.timesStudied}
                target={topic.targetPasses}
                size="md"
                onChange={(next) => onUpdate(topic.id, { timesStudied: next })}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs font-medium text-ink">Target Passes</div>
              <div className="inline-flex items-center gap-1 rounded-md border border-border bg-surface p-0.5">
                {TARGET_PASS_OPTIONS.map((opt) => {
                  const active = topic.targetPasses === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => onUpdate(topic.id, { targetPasses: opt })}
                      className={`h-6 min-w-[28px] cursor-pointer rounded px-1.5 font-mono text-[11px] font-medium tabular-nums transition-colors ${
                        active
                          ? 'bg-brand text-brand-fg'
                          : 'text-ink-secondary hover:bg-surface-hover hover:text-ink'
                      }`}
                    >
                      {opt}×
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-1.5 text-xs font-medium text-ink">
                  <span>Confidence</span>
                  <span className="rounded border border-border bg-surface-subtle px-1.5 py-[1px] text-[9px] font-medium uppercase tracking-[0.05em] text-ink-muted">
                    {trackingMode === 'confidence' ? 'Weighted' : 'Optional'}
                  </span>
                </div>
                <div className="text-[11px] text-ink-muted tabular-nums">
                  {topic.confidence
                    ? `${topic.confidence}/5 · ${CONFIDENCE_LABELS[topic.confidence]}`
                    : 'Unrated'}
                </div>
              </div>
              <ConfidenceDots
                value={topic.confidence}
                size="md"
                onChange={(confidence) => onUpdate(topic.id, { confidence })}
              />
            </div>
          </section>

          {/* Last 10 Attempts Breakdown */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-muted">
                Last 10 Attempts
              </h3>
              <div className="flex items-center gap-2 font-mono text-[11px] text-ink-secondary tabular-nums">
                <span>Avg {formatNum(topic.avgMarks)}m</span>
                <span className="text-border-strong">·</span>
                <span>{formatNum(topic.weightPct)}% wt</span>
              </div>
            </div>

            <div className="rounded-xl border border-border bg-surface p-3.5">
              <AttemptSparkStrip
                marks={marks}
                labels={attemptLabels}
                height={64}
                showTotals
              />
            </div>

            <div className="grid grid-cols-5 gap-1.5">
              {marks.map((mark, idx) => {
                const label = attemptLabels[idx] ?? `A${idx + 1}`;
                return (
                  <label
                    key={`${label}-input-${idx}`}
                    className="flex flex-col gap-1 rounded-md border border-border bg-bg px-2 py-1.5 transition-colors focus-within:border-border-strong focus-within:bg-surface"
                  >
                    <span className="truncate font-mono text-[9px] text-ink-muted">
                      {label}
                    </span>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step={0.5}
                      inputMode="decimal"
                      value={mark}
                      aria-label={`Marks in ${label}`}
                      onChange={(e) => handleMarkChange(idx, e.target.value)}
                      className="w-full bg-transparent font-mono text-xs font-medium text-ink outline-none tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                    />
                  </label>
                );
              })}
            </div>
          </section>

          {/* Notes */}
          <section className="space-y-2">
            <label
              htmlFor="topic-drawer-notes"
              className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-muted"
            >
              Notes
            </label>
            <textarea
              id="topic-drawer-notes"
              rows={3}
              value={topic.notes}
              onChange={(e) => onUpdate(topic.id, { notes: e.target.value })}
              placeholder="Section cues, key adjustments, pitfalls…"
              className="w-full resize-y rounded-lg border border-border bg-bg px-3 py-2 text-xs leading-relaxed text-ink placeholder:text-ink-muted/70 outline-none transition-colors focus:border-border-strong focus:bg-surface"
            />
          </section>
        </div>

        {/* Sticky Footer */}
        <footer className="flex shrink-0 items-center justify-between gap-3 border-t border-border bg-surface px-5 py-3">
          <div className="flex items-center gap-2">
            {confirmingDelete ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    onDelete(topic.id);
                    setConfirmingDelete(false);
                  }}
                  className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-rust/30 bg-rust-soft px-2.5 text-xs font-medium text-rust transition-colors hover:bg-rust hover:text-white"
                >
                  <Trash2 size={13} strokeWidth={1.75} />
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmingDelete(false)}
                  className="inline-flex h-8 cursor-pointer items-center rounded-md border border-border bg-surface px-2.5 text-xs text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink"
                >
                  Cancel
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmingDelete(true)}
                className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md px-2 text-xs text-ink-muted transition-colors hover:bg-rust-soft hover:text-rust"
              >
                <Trash2 size={13} strokeWidth={1.75} />
                Delete
              </button>
            )}
          </div>

          <div className="flex items-center gap-3">
            {topic.lastStudied ? (
              <span className="font-mono text-[10px] text-ink-muted tabular-nums">
                Last {topic.lastStudied}
              </span>
            ) : null}
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md bg-brand px-3.5 text-xs font-medium text-brand-fg transition-colors hover:bg-brand-hover"
            >
              <Check size={13} strokeWidth={2} />
              Done
            </button>
          </div>
        </footer>
      </aside>
    </div>
  );
}
