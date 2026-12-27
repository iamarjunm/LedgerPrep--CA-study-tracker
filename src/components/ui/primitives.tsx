'use client';

import React from 'react';
import { Minus, Plus } from 'lucide-react';
import type { AbcTier, ColorThemeId, ConfidenceScore } from '@/types/study';

export interface ProgressRingProps {
  value: number;
  size?: number;
  strokeWidth?: number;
  color?: string;
  trackColor?: string;
  label?: string;
  sublabel?: string;
  className?: string;
}

export function ProgressRing({
  value,
  size = 112,
  strokeWidth = 7,
  color = 'var(--brand)',
  trackColor = 'var(--border)',
  label,
  sublabel,
  className = '',
}: ProgressRingProps) {
  const clamped = Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : 0;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - clamped / 100);

  const displayLabel = label ?? `${clamped.toFixed(size >= 88 ? 1 : 0)}%`;
  const fontSize =
    size >= 140
      ? 'text-3xl'
      : size >= 104
        ? 'text-2xl'
        : size >= 76
          ? 'text-base'
          : size >= 52
            ? 'text-xs'
            : 'text-[10px]';

  return (
    <div
      className={`relative inline-flex shrink-0 items-center justify-center ${className}`}
      style={{ width: size, height: size }}
      role="progressbar"
      aria-valuenow={Math.round(clamped * 10) / 10}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={sublabel ? `${sublabel} ${displayLabel}` : displayLabel}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90"
        aria-hidden="true"
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={trackColor}
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          className="transition-[stroke-dashoffset,stroke] duration-500 ease-out"
        />
      </svg>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center leading-none">
        <span
          className={`font-mono font-semibold tracking-tight text-ink tabular-nums ${fontSize}`}
        >
          {displayLabel}
        </span>
        {sublabel && size >= 64 ? (
          <span className="mt-1 text-[9px] font-medium uppercase tracking-[0.08em] text-ink-muted">
            {sublabel}
          </span>
        ) : null}
      </div>
    </div>
  );
}

export interface AttemptSparkStripProps {
  marks: number[];
  labels?: string[];
  maxMark?: number;
  height?: number;
  compact?: boolean;
  showTotals?: boolean;
}

function getSparkBarColor(mark: number, ceiling: number): string {
  if (mark <= 0) return 'var(--bar-empty)';
  const ratio = Math.min(1, mark / ceiling);
  if (ratio < 0.3) return 'color-mix(in srgb, var(--brand) 30%, var(--bar-empty))';
  if (ratio < 0.55) return 'color-mix(in srgb, var(--brand) 52%, var(--bar-empty))';
  if (ratio < 0.8) return 'color-mix(in srgb, var(--brand) 78%, var(--bar-empty))';
  return 'var(--brand)';
}

function formatCompactAttemptLabel(raw?: string): { top: string; bottom?: string } {
  if (!raw) return { top: '—' };
  const parts = raw.trim().split(/\s+/);
  if (parts.length >= 2) {
    return { top: parts[0], bottom: parts.slice(1).join(' ') };
  }
  return { top: raw };
}

export function AttemptSparkStrip({
  marks,
  labels,
  maxMark,
  height = 24,
  compact = false,
  showTotals = false,
}: AttemptSparkStripProps) {
  const safeMarks = marks.length > 0 ? marks : Array(10).fill(0);
  const derivedMax = Math.max(4, ...safeMarks);
  const ceiling = maxMark && maxMark > 0 ? maxMark : derivedMax;
  const askedCount = safeMarks.filter((m) => m > 0).length;

  return (
    <div
      className={showTotals ? 'w-full' : 'inline-flex items-end'}
      aria-label={`Last ${safeMarks.length} attempts: asked ${askedCount} times`}
    >
      <div
        className={`flex items-end ${
          showTotals
            ? 'grid w-full grid-cols-10 gap-1.5'
            : compact
              ? 'gap-[2px]'
              : 'gap-[3px]'
        }`}
        style={
          showTotals && safeMarks.length !== 10
            ? { gridTemplateColumns: `repeat(${safeMarks.length}, minmax(0, 1fr))` }
            : undefined
        }
      >
        {safeMarks.map((rawMark, idx) => {
          const mark = Number.isFinite(rawMark) ? Math.max(0, rawMark) : 0;
          const label = labels?.[idx] ?? `A${idx + 1}`;
          const barHeight =
            mark <= 0
              ? showTotals
                ? 3
                : 2
              : Math.max(
                  showTotals ? 6 : 4,
                  Math.round(Math.min(1, mark / ceiling) * height)
                );
          const color = getSparkBarColor(mark, ceiling);
          const tooltip = `${label} · ${Number.isInteger(mark) ? mark : mark.toFixed(1)}m`;

          if (showTotals) {
            const parts = formatCompactAttemptLabel(labels?.[idx] ?? `A${idx + 1}`);
            return (
              <div
                key={`${label}-${idx}`}
                title={tooltip}
                className="group flex flex-col items-center gap-1"
              >
                <div
                  className="flex w-full items-end justify-center rounded-[3px] bg-surface-subtle/70 px-[2px] pt-1"
                  style={{ height: height + 4 }}
                >
                  <div
                    className="w-full max-w-[20px] rounded-[2px] transition-[height,background-color] duration-300 ease-out"
                    style={{
                      height: `${barHeight}px`,
                      backgroundColor: color,
                    }}
                  />
                </div>
                <span
                  className={`font-mono text-[10px] leading-none tabular-nums ${
                    mark > 0 ? 'font-medium text-ink' : 'text-ink-muted/60'
                  }`}
                >
                  {mark > 0 ? (Number.isInteger(mark) ? mark : mark.toFixed(1)) : '–'}
                </span>
                <span className="flex flex-col items-center text-[9px] leading-[1.1] text-ink-muted">
                  <span>{parts.top}</span>
                  {parts.bottom ? <span className="font-mono">{parts.bottom}</span> : null}
                </span>
              </div>
            );
          }

          return (
            <div
              key={`${label}-${idx}`}
              title={tooltip}
              className="flex items-end"
              style={{ height }}
            >
              <span
                className={`block rounded-[1.5px] transition-[height,background-color] duration-300 ease-out ${
                  compact ? 'w-[3px]' : 'w-[4px]'
                }`}
                style={{
                  height: `${barHeight}px`,
                  backgroundColor: color,
                }}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}

export interface ConfidenceDotsProps {
  value: ConfidenceScore | null;
  onChange?: (score: ConfidenceScore | null) => void;
  size?: 'sm' | 'md';
  disabled?: boolean;
}

const CONFIDENCE_LEVELS: ConfidenceScore[] = [1, 2, 3, 4, 5];

const CONFIDENCE_TITLES: Record<ConfidenceScore, string> = {
  1: '1/5 · Weak',
  2: '2/5 · Shaky',
  3: '3/5 · Okay',
  4: '4/5 · Solid',
  5: '5/5 · Locked',
};

function getConfidenceColor(activeScore: ConfidenceScore): string {
  switch (activeScore) {
    case 1:
      return 'var(--accent-rust)';
    case 2:
      return 'var(--accent-amber)';
    case 3:
      return 'var(--accent-teal)';
    case 4:
    case 5:
      return 'var(--brand)';
  }
}

export function ConfidenceDots({
  value,
  onChange,
  size = 'sm',
  disabled = false,
}: ConfidenceDotsProps) {
  const isInteractive = Boolean(onChange) && !disabled;
  const activeColor = value ? getConfidenceColor(value) : undefined;
  const dotClass = size === 'md' ? 'h-3 w-3' : 'h-2.5 w-2.5';
  const hitClass = size === 'md' ? 'p-1' : 'p-[3px]';

  return (
    <div
      className="inline-flex items-center"
      role={isInteractive ? 'group' : 'img'}
      aria-label={
        value ? `Confidence ${value} of 5` : 'Confidence not rated'
      }
      onClick={isInteractive ? (e) => e.stopPropagation() : undefined}
    >
      {CONFIDENCE_LEVELS.map((level) => {
        const filled = value !== null && level <= value;
        const fillStyle =
          filled && activeColor
            ? {
                backgroundColor:
                  value === 4
                    ? 'color-mix(in srgb, var(--brand) 82%, var(--surface))'
                    : activeColor,
                borderColor: activeColor,
              }
            : undefined;

        if (!isInteractive) {
          return (
            <span key={level} className={`inline-flex items-center ${hitClass}`}>
              <span
                title={CONFIDENCE_TITLES[level]}
                className={`block rounded-full border transition-colors ${dotClass} ${
                  filled ? '' : 'border-border-strong/60 bg-surface-subtle'
                }`}
                style={fillStyle}
              />
            </span>
          );
        }

        return (
          <button
            key={level}
            type="button"
            title={
              value === level
                ? `${CONFIDENCE_TITLES[level]} (click to clear)`
                : CONFIDENCE_TITLES[level]
            }
            aria-label={`Set confidence ${CONFIDENCE_TITLES[level]}`}
            aria-pressed={value === level}
            onClick={(e) => {
              e.stopPropagation();
              onChange?.(value === level ? null : level);
            }}
            className={`group inline-flex cursor-pointer items-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand ${hitClass}`}
          >
            <span
              className={`block rounded-full border transition-all duration-150 group-hover:scale-110 ${dotClass} ${
                filled
                  ? ''
                  : 'border-border-strong/70 bg-transparent group-hover:border-ink-muted group-hover:bg-surface-hover'
              }`}
              style={fillStyle}
            />
          </button>
        );
      })}
    </div>
  );
}

export interface StudyCountStepperProps {
  count: number;
  target?: number;
  onChange: (next: number) => void;
  size?: 'sm' | 'md';
}

export function StudyCountStepper({
  count,
  target = 3,
  onChange,
  size = 'sm',
}: StudyCountStepperProps) {
  const safeCount = Math.max(0, Math.floor(count));
  const atTarget = safeCount >= target;
  const isUntouched = safeCount === 0;

  const btnSize = size === 'md' ? 'h-8 w-8' : 'h-6 w-6';
  const textSize = size === 'md' ? 'min-w-[2.75rem] px-2 text-xs' : 'min-w-[2.25rem] px-1.5 text-[11px]';
  const iconSize = size === 'md' ? 14 : 12;

  return (
    <div
      className={`inline-flex items-center overflow-hidden rounded-md border transition-colors ${
        atTarget ? 'border-brand/30 bg-brand-soft' : 'border-border bg-surface'
      }`}
      onClick={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        disabled={safeCount <= 0}
        onClick={(e) => {
          e.stopPropagation();
          if (safeCount > 0) onChange(safeCount - 1);
        }}
        aria-label="Decrease study count"
        className={`inline-flex cursor-pointer items-center justify-center border-r border-inherit text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink disabled:cursor-not-allowed disabled:opacity-35 ${btnSize}`}
      >
        <Minus size={iconSize} strokeWidth={1.75} />
      </button>
      <span
        className={`inline-flex items-center justify-center font-mono font-semibold leading-none tabular-nums ${textSize} ${
          atTarget
            ? 'text-brand'
            : isUntouched
              ? 'text-ink-muted'
              : 'text-ink'
        }`}
        aria-live="polite"
      >
        {safeCount}×
      </span>
      <button
        type="button"
        disabled={safeCount >= 12}
        onClick={(e) => {
          e.stopPropagation();
          onChange(Math.min(12, safeCount + 1));
        }}
        aria-label="Increase study count"
        className={`inline-flex cursor-pointer items-center justify-center border-l border-inherit text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink disabled:cursor-not-allowed disabled:opacity-35 ${btnSize}`}
      >
        <Plus size={iconSize} strokeWidth={1.75} />
      </button>
    </div>
  );
}

export interface AbcBadgeProps {
  tier: AbcTier;
}

const ABC_STYLES: Record<AbcTier, string> = {
  A: 'bg-rust-soft text-rust border-rust/20',
  B: 'bg-amber-soft text-amber border-amber/20',
  C: 'bg-surface-subtle text-ink-muted border-border',
};

export function AbcBadge({ tier }: AbcBadgeProps) {
  return (
    <span
      className={`inline-flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[4px] border font-mono text-[10px] font-semibold leading-none ${ABC_STYLES[tier]}`}
      title={`Category ${tier}`}
    >
      {tier}
    </span>
  );
}

export interface DeltaBadgeProps {
  delta: number;
  subtle?: boolean;
}

export function DeltaBadge({ delta, subtle = false }: DeltaBadgeProps) {
  const safe = Number.isFinite(delta) ? delta : 0;
  const formatted = `${safe > 0 ? '+' : ''}${safe.toFixed(1)}%`;

  const toneClass =
    safe < 0
      ? 'bg-rust-soft text-rust border-rust/15'
      : !subtle && safe >= 3
        ? 'bg-brand-soft text-brand border-brand/20'
        : 'bg-surface-subtle text-ink-secondary border-border';

  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-[4px] border px-1.5 py-[2px] font-mono text-[10px] font-medium leading-none tabular-nums ${toneClass}`}
    >
      {formatted}
    </span>
  );
}

export interface SegmentedBarProps {
  segments: { value: number; color: string; label?: string }[];
  height?: number;
  className?: string;
}

export function SegmentedBar({
  segments,
  height = 6,
  className = '',
}: SegmentedBarProps) {
  const clean = segments.map((s) => ({
    ...s,
    value: Number.isFinite(s.value) ? Math.max(0, s.value) : 0,
  }));
  const sum = clean.reduce((acc, s) => acc + s.value, 0);
  const scaleBase = sum > 100 ? sum : 100;

  return (
    <div
      className={`flex w-full overflow-hidden rounded-full bg-surface-subtle ${className}`}
      style={{ height }}
      role="presentation"
    >
      {clean.map((segment, idx) => {
        const widthPct = scaleBase > 0 ? (segment.value / scaleBase) * 100 : 0;
        if (widthPct <= 0) return null;
        return (
          <div
            key={`${segment.label ?? 'seg'}-${idx}`}
            title={segment.label}
            className="h-full transition-[width] duration-500 ease-out first:rounded-l-full last:rounded-r-full"
            style={{
              width: `${widthPct}%`,
              backgroundColor: segment.color,
            }}
          />
        );
      })}
    </div>
  );
}

export const COLOR_THEMES: ReadonlyArray<{
  id: ColorThemeId;
  label: string;
  bg: string;
  brand: string;
}> = [
  { id: 'paper', label: 'Paper', bg: '#f6f5f1', brand: '#1b4332' },
  { id: 'sand', label: 'Sand', bg: '#faf5ee', brand: '#9a3412' },
  { id: 'nord', label: 'Nord', bg: '#f3f6fa', brand: '#1e40af' },
  { id: 'graphite', label: 'Graphite', bg: '#181816', brand: '#34d399' },
  { id: 'espresso', label: 'Espresso', bg: '#1f1a17', brand: '#f59e0b' },
];

export interface ThemePickerProps {
  theme: ColorThemeId;
  onChange: (t: ColorThemeId) => void;
}

export function ThemePicker({ theme, onChange }: ThemePickerProps) {
  return (
    <div
      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-border bg-surface px-1.5 py-1"
      role="group"
      aria-label="Color theme"
    >
      {COLOR_THEMES.map((item) => {
        const active = theme === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onChange(item.id)}
            title={`${item.label} theme`}
            aria-label={`${item.label} theme`}
            aria-pressed={active}
            className={`relative h-4 w-4 cursor-pointer rounded-full border transition-transform hover:scale-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${
              active
                ? 'scale-110 border-ink ring-2 ring-brand/40'
                : 'border-border-strong/70 opacity-85 hover:opacity-100'
            }`}
            style={{
              background: `linear-gradient(135deg, ${item.bg} 48%, ${item.brand} 52%)`,
            }}
          />
        );
      })}
    </div>
  );
}

export const ThemeToggle = ThemePicker;
