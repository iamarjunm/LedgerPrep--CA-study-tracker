'use client';

import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileJson,
  FileSpreadsheet,
  GitMerge,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import type {
  AppState,
  ExamLevel,
  OverallMetrics,
  PaperMeta,
  Topic,
} from '@/types/study';
import { PAPERS } from '@/data';
import { formatPct } from '@/lib/scoring';
import { toLocalDateStr } from '@/lib/dates';
import {
  exportTopicsCsv,
  generateCsvTemplate,
  parseUploadText,
  triggerDownload,
  type ParseResult,
} from '@/lib/parser';
import { AbcBadge, AttemptSparkStrip } from '@/components/ui/primitives';

export interface DataViewProps {
  state: AppState;
  overall: OverallMetrics;
  onImportTopics: (topics: Topic[], mode: 'replace' | 'merge') => void;
  onRestoreBackup: (backup: AppState) => void;
  onLoadPreset: (exam: ExamLevel, mode: 'blank' | 'sample') => void;
  onOpenOnboarding: () => void;
}

const PAPER_ACCENT_VAR: Record<PaperMeta['accentKey'], string> = {
  emerald: 'var(--brand)',
  slate: 'var(--accent-slate)',
  amber: 'var(--accent-amber)',
  teal: 'var(--accent-teal)',
  stone: 'var(--accent-stone)',
  rust: 'var(--accent-rust)',
};

const FORMAT_LABELS: Record<ParseResult['format'], string> = {
  backup_json: 'Full Backup JSON',
  topics_json: 'Topics JSON',
  csv: 'CSV',
  tsv: 'TSV',
};

const ACCEPTED_COLUMNS = [
  'paper',
  'module',
  'topic',
  'weightage',
  'last_10_marks',
  'avg_marks',
  'abc',
  'times_studied',
  'confidence',
] as const;

function tryExtractFullBackup(rawText: string, fallbackState: AppState): AppState | null {
  try {
    const parsed: unknown = JSON.parse(rawText.replace(/^\uFEFF/, '').trim());
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      return null;
    }
    const obj = parsed as Record<string, unknown>;
    if (
      typeof obj.version !== 'number' ||
      typeof obj.settings !== 'object' ||
      obj.settings === null ||
      typeof obj.topics !== 'object' ||
      obj.topics === null
    ) {
      return null;
    }
    const topicsRecord = obj.topics as Record<string, unknown>;
    if (!Array.isArray(topicsRecord.ca_inter) || !Array.isArray(topicsRecord.ca_final)) {
      return null;
    }
    const timetableRecord =
      typeof obj.timetable === 'object' && obj.timetable !== null
        ? (obj.timetable as Record<string, unknown>)
        : null;
    return {
      version: obj.version,
      settings: {
        ...fallbackState.settings,
        ...(obj.settings as Partial<AppState['settings']>),
      },
      topics: {
        ca_inter: topicsRecord.ca_inter as Topic[],
        ca_final: topicsRecord.ca_final as Topic[],
      },
      timetable: {
        ca_inter: Array.isArray(timetableRecord?.ca_inter)
          ? (timetableRecord.ca_inter as AppState['timetable']['ca_inter'])
          : fallbackState.timetable.ca_inter,
        ca_final: Array.isArray(timetableRecord?.ca_final)
          ? (timetableRecord.ca_final as AppState['timetable']['ca_final'])
          : fallbackState.timetable.ca_final,
      },
      activity: Array.isArray(obj.activity)
        ? (obj.activity as AppState['activity'])
        : fallbackState.activity,
    };
  } catch {
    return null;
  }
}

export function DataView({
  state,
  overall,
  onImportTopics,
  onRestoreBackup,
  onLoadPreset,
  onOpenOnboarding,
}: DataViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [preview, setPreview] = useState<{
    result: ParseResult;
    sourceLabel: string;
    fullBackup: AppState | null;
  } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const exam = state.settings.exam;
  const examLabel = exam === 'ca_inter' ? 'CA Inter' : 'CA Final';
  const examSlug = exam === 'ca_inter' ? 'ca-inter' : 'ca-final';

  const paperMap = useMemo(() => {
    const map = new Map<string, PaperMeta>();
    for (const p of PAPERS[exam]) {
      map.set(p.id, p);
    }
    return map;
  }, [exam]);

  const previewSummary = useMemo(() => {
    if (!preview || preview.result.topics.length === 0) return [];
    const byPaper = new Map<string, { paperId: string; count: number; totalWeight: number }>();
    for (const t of preview.result.topics) {
      const existing = byPaper.get(t.paperId);
      if (existing) {
        existing.count += 1;
        existing.totalWeight += Number.isFinite(t.weightPct) ? t.weightPct : 0;
      } else {
        byPaper.set(t.paperId, {
          paperId: t.paperId,
          count: 1,
          totalWeight: Number.isFinite(t.weightPct) ? t.weightPct : 0,
        });
      }
    }
    return Array.from(byPaper.values()).sort((a, b) => {
      const pa = paperMap.get(a.paperId)?.number ?? 99;
      const pb = paperMap.get(b.paperId)?.number ?? 99;
      return pa - pb;
    });
  }, [preview, paperMap]);

  const previewRows = useMemo(
    () => (preview ? preview.result.topics.slice(0, 8) : []),
    [preview]
  );

  const runParse = (raw: string, sourceLabel: string) => {
    const result = parseUploadText(raw, exam, sourceLabel);
    const fullBackup =
      result.format === 'backup_json' ? tryExtractFullBackup(raw, state) : null;
    setPreview({ result, sourceLabel, fullBackup });
  };

  const handleFile = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      runParse(text, file.name);
    };
    reader.readAsText(file);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    handleFile(file);
  };

  const handleDownloadTemplate = () => {
    const csv = generateCsvTemplate(exam);
    triggerDownload(csv, `ledgerprep-${examSlug}-template.csv`, 'text/csv;charset=utf-8');
  };

  const handleExportCsv = () => {
    const csv = exportTopicsCsv(state.topics[exam], exam);
    triggerDownload(
      csv,
      `ledgerprep-${examSlug}-${toLocalDateStr()}.csv`,
      'text/csv;charset=utf-8'
    );
  };

  const handleExportJson = () => {
    const json = JSON.stringify(state, null, 2);
    triggerDownload(
      json,
      `ledgerprep-backup-${toLocalDateStr()}.json`,
      'application/json;charset=utf-8'
    );
  };

  const handleApplyImport = (mode: 'replace' | 'merge') => {
    if (!preview || preview.result.topics.length === 0) return;
    onImportTopics(preview.result.topics, mode);
    setPreview(null);
    setPasteText('');
  };

  const handleRestoreFullBackup = () => {
    if (!preview?.fullBackup) return;
    onRestoreBackup(preview.fullBackup);
    setPreview(null);
    setPasteText('');
  };

  const handleResetClick = () => {
    if (!confirmReset) {
      setConfirmReset(true);
      return;
    }
    onLoadPreset(exam, 'blank');
    setConfirmReset(false);
  };

  return (
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
      {/* Left Column: Upload, Paste, Live Preview */}
      <div className="space-y-4 lg:col-span-7">
        {/* Upload Syllabus & PYQ Card */}
        <section className="card-surface space-y-4 rounded-2xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-muted">
                Upload Syllabus & PYQ
              </h1>
              <div className="flex items-center gap-1 font-mono text-[10px] text-ink-muted">
                <span className="rounded border border-border bg-surface-subtle px-1.5 py-0.5">
                  CSV
                </span>
                <span className="rounded border border-border bg-surface-subtle px-1.5 py-0.5">
                  TSV
                </span>
                <span className="rounded border border-border bg-surface-subtle px-1.5 py-0.5">
                  JSON
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs font-medium text-ink transition-colors hover:border-border-strong hover:bg-surface-subtle"
            >
              <Download className="h-3.5 w-3.5" strokeWidth={1.75} />
              Template CSV
            </button>
          </div>

          {/* Drag and Drop Zone */}
          <div
            role="button"
            tabIndex={0}
            onClick={() => fileInputRef.current?.click()}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-8 text-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${
              isDragging
                ? 'border-brand bg-brand-soft/60'
                : 'border-border-strong/70 bg-surface-subtle/40 hover:border-brand/50 hover:bg-surface-subtle/70'
            }`}
          >
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-surface text-brand shadow-xs">
              <Upload className="h-5 w-5" strokeWidth={1.75} />
            </span>
            <div className="text-sm font-medium text-ink">
              Drop file or browse
            </div>
            <div className="font-mono text-[11px] text-ink-muted">
              .csv · .tsv · .txt · .json backup
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,.tsv,.txt,.json,text/csv,text/tab-separated-values,application/json"
              className="hidden"
              onChange={(e) => {
                handleFile(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          </div>

          {/* Quick Paste Box */}
          <div className="space-y-2 border-t border-border pt-4">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-ink-muted">
                Quick Paste
              </span>
              <span className="font-mono text-[10px] text-ink-muted">
                Sheets / Excel / CSV
              </span>
            </div>
            <textarea
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              rows={4}
              spellCheck={false}
              placeholder={'paper,module,topic,weightage,last_10_marks,abc\nP1,AS,Amalgamation,14,14|12|16|10|14|15|12|14|16|12,A'}
              className="w-full resize-y rounded-xl border border-border bg-surface-subtle/40 px-3 py-2.5 font-mono text-[11px] leading-relaxed text-ink placeholder:text-ink-muted/70 focus:border-brand focus:bg-surface focus:outline-none"
            />
            <div className="flex items-center justify-end gap-2">
              {pasteText ? (
                <button
                  type="button"
                  onClick={() => setPasteText('')}
                  className="cursor-pointer rounded-lg px-2.5 py-1.5 text-xs font-medium text-ink-muted transition-colors hover:text-ink"
                >
                  Clear
                </button>
              ) : null}
              <button
                type="button"
                disabled={!pasteText.trim()}
                onClick={() => runParse(pasteText, 'Pasted text')}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-brand px-3.5 py-1.5 text-xs font-semibold text-brand-fg transition-colors hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-45"
              >
                Preview
              </button>
            </div>
          </div>
        </section>

        {/* Live Parse Preview Panel */}
        {preview ? (
          <section className="card-surface animate-pop-in space-y-4 rounded-2xl p-5">
            <div className="flex items-start justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-muted">
                  Preview
                </span>
                <span className="rounded border border-border bg-surface-subtle px-1.5 py-0.5 font-mono text-[10px] font-medium text-ink-secondary">
                  {FORMAT_LABELS[preview.result.format]}
                </span>
                <span className="truncate font-mono text-[11px] text-ink-muted">
                  {preview.sourceLabel}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setPreview(null)}
                aria-label="Close preview"
                className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink"
              >
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>

            {/* Parse Errors */}
            {preview.result.errors.length > 0 ? (
              <div className="space-y-1 rounded-xl border border-rust/25 bg-rust-soft px-3.5 py-2.5 text-xs text-rust">
                {preview.result.errors.map((err, idx) => (
                  <div key={idx} className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={2} />
                    <span>{err}</span>
                  </div>
                ))}
              </div>
            ) : null}

            {/* Summary KPI Row */}
            {preview.result.rowsParsed > 0 ? (
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-md border border-brand/20 bg-brand-soft px-2 py-1 font-mono text-xs font-semibold text-brand tabular-nums">
                  <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={2} />
                  {preview.result.rowsParsed} topics
                </span>
                {preview.result.rowsSkipped > 0 ? (
                  <span className="rounded-md border border-border bg-surface-subtle px-2 py-1 font-mono text-[11px] text-ink-muted tabular-nums">
                    {preview.result.rowsSkipped} skipped
                  </span>
                ) : null}
                {preview.fullBackup ? (
                  <span className="rounded-md border border-teal/20 bg-teal-soft px-2 py-1 font-mono text-[11px] font-medium text-teal tabular-nums">
                    Inter {preview.fullBackup.topics.ca_inter.length} · Final{' '}
                    {preview.fullBackup.topics.ca_final.length} · Activity{' '}
                    {preview.fullBackup.activity.length}
                  </span>
                ) : null}
              </div>
            ) : null}

            {/* Per-Paper Summary Chips */}
            {previewSummary.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {previewSummary.map((entry) => {
                  const paper = paperMap.get(entry.paperId);
                  const accent = paper ? PAPER_ACCENT_VAR[paper.accentKey] : 'var(--ink-secondary)';
                  return (
                    <span
                      key={entry.paperId}
                      className="inline-flex items-center gap-1.5 rounded-md border border-border bg-surface-subtle px-2 py-1 font-mono text-[11px] tabular-nums"
                    >
                      <span className="font-bold" style={{ color: accent }}>
                        {paper?.code ?? entry.paperId}
                      </span>
                      <span className="text-ink-muted">·</span>
                      <span className="text-ink">{entry.count}</span>
                      <span className="text-ink-muted">·</span>
                      <span className="text-ink-secondary">
                        {Math.round(entry.totalWeight)}m
                      </span>
                    </span>
                  );
                })}
              </div>
            ) : null}

            {/* Warnings */}
            {preview.result.warnings.length > 0 ? (
              <div className="space-y-1 rounded-xl border border-amber/20 bg-amber-soft px-3 py-2 text-[11px] text-amber">
                {preview.result.warnings.slice(0, 4).map((warn, idx) => (
                  <div key={idx} className="truncate">
                    {warn}
                  </div>
                ))}
                {preview.result.warnings.length > 4 ? (
                  <div className="font-mono text-[10px] opacity-80">
                    +{preview.result.warnings.length - 4} more warnings
                  </div>
                ) : null}
              </div>
            ) : null}

            {/* Compact 8-Row Preview Table */}
            {previewRows.length > 0 ? (
              <div className="overflow-x-auto rounded-xl border border-border">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b border-border bg-surface-subtle/60 font-mono text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                      <th className="py-2 pl-3 pr-2">Topic</th>
                      <th className="px-2 py-2 text-center">Tier</th>
                      <th className="px-2 py-2">Last 10</th>
                      <th className="px-2 py-2 text-right">Wt</th>
                      <th className="py-2 pl-2 pr-3 text-right">Avg</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border text-xs">
                    {previewRows.map((topic) => {
                      const paper = paperMap.get(topic.paperId);
                      return (
                        <tr key={topic.id}>
                          <td className="py-2 pl-3 pr-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="shrink-0 font-mono text-[10px] font-semibold text-ink-muted">
                                {paper?.code ?? 'P?'}
                              </span>
                              <span className="max-w-[160px] truncate font-medium text-ink">
                                {topic.shortName}
                              </span>
                            </div>
                          </td>
                          <td className="px-2 py-2 text-center">
                            <AbcBadge tier={topic.abcTier} />
                          </td>
                          <td className="px-2 py-2">
                            <AttemptSparkStrip marks={topic.last10Marks} height={16} compact />
                          </td>
                          <td className="px-2 py-2 text-right font-mono text-[11px] text-ink tabular-nums">
                            {topic.weightPct.toFixed(1)}%
                          </td>
                          <td className="py-2 pl-2 pr-3 text-right font-mono text-[11px] text-ink-secondary tabular-nums">
                            {topic.avgMarks.toFixed(1)}m
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {preview.result.topics.length > 8 ? (
                  <div className="border-t border-border bg-surface-subtle/40 px-3 py-1.5 font-mono text-[10px] text-ink-muted tabular-nums">
                    +{preview.result.topics.length - 8} more rows
                  </div>
                ) : null}
              </div>
            ) : null}

            {/* Action Buttons */}
            {preview.result.topics.length > 0 || preview.fullBackup ? (
              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-3">
                {preview.fullBackup ? (
                  <button
                    type="button"
                    onClick={handleRestoreFullBackup}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-brand px-3.5 py-2 text-xs font-semibold text-brand-fg transition-colors hover:bg-brand-hover"
                  >
                    <RefreshCw className="h-3.5 w-3.5" strokeWidth={2} />
                    Restore Full Backup
                  </button>
                ) : null}
                {preview.result.topics.length > 0 ? (
                  <>
                    <button
                      type="button"
                      onClick={() => handleApplyImport('merge')}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-border-strong bg-surface px-3 py-2 text-xs font-medium text-ink transition-colors hover:bg-surface-subtle"
                    >
                      <GitMerge className="h-3.5 w-3.5" strokeWidth={1.75} />
                      Merge Topics
                    </button>
                    <button
                      type="button"
                      onClick={() => handleApplyImport('replace')}
                      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                        preview.fullBackup
                          ? 'border border-border-strong bg-surface text-ink hover:bg-surface-subtle'
                          : 'bg-brand text-brand-fg hover:bg-brand-hover'
                      }`}
                    >
                      <Upload className="h-3.5 w-3.5" strokeWidth={2} />
                      Replace Exam Data
                    </button>
                  </>
                ) : null}
              </div>
            ) : null}
          </section>
        ) : null}
      </div>

      {/* Right Column: Presets, Backups & Compact Schema Key */}
      <div className="space-y-4 lg:col-span-5">
        <section className="card-surface space-y-4 rounded-2xl p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-muted">
              Presets & Backups
            </h2>
            <span className="rounded border border-border bg-surface-subtle px-1.5 py-0.5 font-mono text-[10px] font-medium text-ink-secondary">
              {examLabel}
            </span>
          </div>

          {/* Current Dataset Snapshot */}
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-xl border border-border bg-surface-subtle/50 px-3 py-2.5">
              <div className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">
                Topics
              </div>
              <div className="mt-0.5 font-mono text-lg font-semibold text-ink tabular-nums">
                {overall.totalCount}
              </div>
            </div>
            <div className="rounded-xl border border-border bg-surface-subtle/50 px-3 py-2.5">
              <div className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">
                Ready
              </div>
              <div className="mt-0.5 font-mono text-lg font-semibold text-ink tabular-nums">
                {formatPct(overall.readinessPct)}
              </div>
            </div>
            <div className="rounded-xl border border-border bg-surface-subtle/50 px-3 py-2.5">
              <div className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">
                Logs
              </div>
              <div className="mt-0.5 font-mono text-lg font-semibold text-ink tabular-nums">
                {state.activity.length}
              </div>
            </div>
          </div>

          {/* 2x2 Action Grid */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <button
              type="button"
              onClick={handleExportCsv}
              className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-border bg-surface px-3.5 py-3 text-left transition-colors hover:border-border-strong hover:bg-surface-subtle"
            >
              <FileSpreadsheet className="h-4 w-4 shrink-0 text-teal" strokeWidth={1.75} />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-ink">Export CSV</div>
                <div className="font-mono text-[10px] text-ink-muted">
                  {state.topics[exam].length} rows
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={handleExportJson}
              className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-border bg-surface px-3.5 py-3 text-left transition-colors hover:border-border-strong hover:bg-surface-subtle"
            >
              <FileJson className="h-4 w-4 shrink-0 text-brand" strokeWidth={1.75} />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-ink">Export JSON Backup</div>
                <div className="font-mono text-[10px] text-ink-muted">Full state</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setConfirmReset(false);
                onLoadPreset(exam, 'sample');
              }}
              className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-border bg-surface px-3.5 py-3 text-left transition-colors hover:border-border-strong hover:bg-surface-subtle"
            >
              <Sparkles className="h-4 w-4 shrink-0 text-amber" strokeWidth={1.75} />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-ink">Load Sample Demo</div>
                <div className="font-mono text-[10px] text-ink-muted">{examLabel}</div>
              </div>
            </button>

            {/* Inline 2-click Reset Confirmation */}
            <div className="flex items-stretch gap-1.5">
              <button
                type="button"
                onClick={handleResetClick}
                className={`flex flex-1 cursor-pointer items-center gap-2.5 rounded-xl border px-3.5 py-3 text-left transition-colors ${
                  confirmReset
                    ? 'border-rust bg-rust-soft text-rust ring-1 ring-rust/30'
                    : 'border-border bg-surface hover:border-rust/40 hover:bg-rust-soft/50'
                }`}
              >
                <RotateCcw className="h-4 w-4 shrink-0 text-rust" strokeWidth={1.75} />
                <div className="min-w-0">
                  <div className={`text-xs font-semibold ${confirmReset ? 'text-rust' : 'text-ink'}`}>
                    {confirmReset ? 'Confirm Reset' : 'Reset to 0%'}
                  </div>
                  <div
                    className={`font-mono text-[10px] ${
                      confirmReset ? 'text-rust/85' : 'text-ink-muted'
                    }`}
                  >
                    {confirmReset ? 'Click again' : 'Blank preset'}
                  </div>
                </div>
              </button>
              {confirmReset ? (
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  aria-label="Cancel reset"
                  className="inline-flex cursor-pointer items-center justify-center rounded-xl border border-border bg-surface px-2.5 text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink"
                >
                  <X className="h-3.5 w-3.5" strokeWidth={2} />
                </button>
              ) : null}
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenOnboarding}
            className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-border bg-surface-subtle/60 px-3.5 py-2.5 text-xs font-semibold text-ink transition-colors hover:border-border-strong hover:bg-surface-subtle"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" strokeWidth={1.75} />
            Re-run Setup Wizard
          </button>
        </section>

        {/* Minimal Column Key */}
        <section className="card-surface space-y-2.5 rounded-2xl p-4">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-ink-muted">
              Accepted Columns
            </span>
            <span className="font-mono text-[10px] text-ink-muted">
              14|12|16… for 10 attempts
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {ACCEPTED_COLUMNS.map((col) => (
              <span
                key={col}
                className="rounded border border-border bg-surface-subtle px-2 py-0.5 font-mono text-[10px] text-ink-secondary"
              >
                {col}
              </span>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
