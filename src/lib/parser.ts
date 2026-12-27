import { PAPERS } from '@/data';
import type {
  AbcTier,
  ConfidenceScore,
  ExamLevel,
  GroupId,
  PaperMeta,
  StudySettings,
  TimetableSlot,
  Topic,
} from '@/types/study';

export interface ParseResult {
  format: 'backup_json' | 'topics_json' | 'csv' | 'tsv';
  topics: Topic[];
  settings?: Partial<StudySettings>;
  timetable?: TimetableSlot[];
  warnings: string[];
  errors: string[];
  rowsParsed: number;
  rowsSkipped: number;
}

type CanonicalField =
  | 'paper'
  | 'group'
  | 'module'
  | 'chapterNo'
  | 'unitNo'
  | 'name'
  | 'shortName'
  | 'weightPct'
  | 'avgMarks'
  | 'last10Marks'
  | 'abcTier'
  | 'important'
  | 'timesStudied'
  | 'confidence'
  | 'targetPasses'
  | 'lastStudied'
  | 'notes';

const HEADER_ALIASES: Record<string, CanonicalField> = {
  paper: 'paper',
  paper_id: 'paper',
  paperid: 'paper',
  paper_code: 'paper',
  paper_name: 'paper',
  subject: 'paper',
  subject_code: 'paper',
  p: 'paper',
  group: 'group',
  group_id: 'group',
  grp: 'group',
  module: 'module',
  unit: 'module',
  section: 'module',
  part: 'module',
  area: 'module',
  chapter_no: 'chapterNo',
  chapterno: 'chapterNo',
  ch: 'chapterNo',
  ch_no: 'chapterNo',
  unit_no: 'unitNo',
  unitno: 'unitNo',
  topic: 'name',
  topic_name: 'name',
  chapter: 'name',
  chapter_name: 'name',
  name: 'name',
  title: 'name',
  syllabus_topic: 'name',
  short_name: 'shortName',
  shortname: 'shortName',
  short: 'shortName',
  label: 'shortName',
  abbr: 'shortName',
  weightage: 'weightPct',
  weight: 'weightPct',
  weight_pct: 'weightPct',
  weightpct: 'weightPct',
  weight_percent: 'weightPct',
  weightage_pct: 'weightPct',
  wt: 'weightPct',
  avg_marks: 'avgMarks',
  avgmarks: 'avgMarks',
  average_marks: 'avgMarks',
  avg: 'avgMarks',
  average: 'avgMarks',
  marks: 'avgMarks',
  expected_marks: 'avgMarks',
  last_10_marks: 'last10Marks',
  last10marks: 'last10Marks',
  last_10: 'last10Marks',
  last10: 'last10Marks',
  history: 'last10Marks',
  pyq_marks: 'last10Marks',
  attempt_marks: 'last10Marks',
  past_marks: 'last10Marks',
  abc: 'abcTier',
  tier: 'abcTier',
  abc_tier: 'abcTier',
  abctier: 'abcTier',
  priority: 'abcTier',
  category_abc: 'abcTier',
  important: 'important',
  imp: 'important',
  pinned: 'important',
  star: 'important',
  must_do: 'important',
  high_yield: 'important',
  times_studied: 'timesStudied',
  timesstudied: 'timesStudied',
  studied: 'timesStudied',
  revisions: 'timesStudied',
  passes: 'timesStudied',
  count: 'timesStudied',
  rev_count: 'timesStudied',
  completed_passes: 'timesStudied',
  confidence: 'confidence',
  conf: 'confidence',
  rating: 'confidence',
  confidence_score: 'confidence',
  score: 'confidence',
  target_passes: 'targetPasses',
  targetpasses: 'targetPasses',
  target: 'targetPasses',
  target_revisions: 'targetPasses',
  goal_passes: 'targetPasses',
  last_studied: 'lastStudied',
  laststudied: 'lastStudied',
  last_date: 'lastStudied',
  studied_date: 'lastStudied',
  updated: 'lastStudied',
  notes: 'notes',
  note: 'notes',
  remarks: 'notes',
  cue: 'notes',
  formula: 'notes',
  comments: 'notes',
};

const PAPER_KEYWORD_HINTS: Record<ExamLevel, Array<{ keywords: string[]; code: string }>> = {
  ca_inter: [
    { keywords: ['advanced account', 'adv acc', 'accounting'], code: 'P1' },
    { keywords: ['corporate', 'company law', 'other law', 'law'], code: 'P2' },
    { keywords: ['tax', 'income tax', 'gst', 'dt'], code: 'P3' },
    { keywords: ['cost', 'management account'], code: 'P4' },
    { keywords: ['audit', 'ethics'], code: 'P5' },
    { keywords: ['financial management', 'strategic management', 'fm', 'sm'], code: 'P6' },
  ],
  ca_final: [
    { keywords: ['financial reporting', 'ind as', 'fr'], code: 'P1' },
    { keywords: ['advanced financial', 'afm', 'sfm', 'forex', 'derivative'], code: 'P2' },
    { keywords: ['audit', 'assurance', 'ethics'], code: 'P3' },
    { keywords: ['direct tax', 'dt', 'international tax'], code: 'P4' },
    { keywords: ['indirect tax', 'idt', 'gst', 'customs'], code: 'P5' },
    { keywords: ['integrated business', 'ibs', 'case study'], code: 'P6' },
  ],
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalizeHeader(header: string): string {
  return header
    .trim()
    .toLowerCase()
    .replace(/[%()[\]]+/g, '')
    .replace(/[\s\-./]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '');
}

function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
}

function hashString(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function parseNumber(raw: unknown): number | null {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : null;
  }
  if (typeof raw !== 'string') {
    return null;
  }
  const cleaned = raw.trim().replace(/,/g, '').replace(/%$/, '');
  if (!cleaned || /^(na|n\/a|-|null|none)$/i.test(cleaned)) {
    return null;
  }
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
}

function parseBoolean(raw: unknown, fallback: boolean): boolean {
  if (typeof raw === 'boolean') return raw;
  if (typeof raw === 'number') return raw !== 0;
  if (typeof raw !== 'string') return fallback;
  const norm = raw.trim().toLowerCase();
  if (['true', 'yes', 'y', '1', 'star', 'imp', 'important', 'must'].includes(norm)) {
    return true;
  }
  if (['false', 'no', 'n', '0', ''].includes(norm)) {
    return false;
  }
  return fallback;
}

function parseConfidence(raw: unknown): ConfidenceScore | null {
  const num = parseNumber(raw);
  if (num === null || num <= 0) {
    return null;
  }
  const clamped = Math.max(1, Math.min(5, Math.round(num)));
  return clamped as ConfidenceScore;
}

function parseAbcTier(raw: unknown, weightPct: number): AbcTier {
  if (typeof raw === 'string') {
    const first = raw.trim().toUpperCase().charAt(0);
    if (first === 'A' || first === 'B' || first === 'C') {
      return first;
    }
  }
  if (weightPct >= 12) return 'A';
  if (weightPct >= 6) return 'B';
  return 'C';
}

function parseGroup(raw: unknown): GroupId | null {
  if (typeof raw !== 'string') {
    if (typeof raw === 'number') {
      if (raw === 1) return 'G1';
      if (raw === 2) return 'G2';
    }
    return null;
  }
  const norm = raw.trim().toUpperCase();
  if (norm === 'G1' || norm === '1' || norm === 'GROUP 1' || norm === 'GROUP I' || norm === 'GRP 1') {
    return 'G1';
  }
  if (norm === 'G2' || norm === '2' || norm === 'GROUP 2' || norm === 'GROUP II' || norm === 'GRP 2') {
    return 'G2';
  }
  return null;
}

function deriveShortName(name: string): string {
  const stripped = name.replace(/\([^)]*\)/g, '').replace(/\s+/g, ' ').trim();
  const words = (stripped || name.trim()).split(/\s+/).filter(Boolean);
  const picked = words.slice(0, 3).join(' ');
  return picked.length <= 24 ? picked : `${picked.slice(0, 21).trimEnd()}...`;
}

function sanitizeDateStr(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return null;
  return trimmed;
}

/**
 * Deterministically synthesizes a 10-attempt marks history matching a target average.
 */
function synthesizeLast10Marks(targetAvg: number, seedKey: string): number[] {
  const safeAvg = Math.max(0, Math.min(40, targetAvg));
  if (safeAvg <= 0) {
    return new Array<number>(10).fill(0);
  }
  const seed = hashString(seedKey);
  const activeCount = Math.max(
    4,
    Math.min(10, Math.round(safeAvg >= 12 ? 9 : safeAvg >= 7 ? 7 : safeAvg >= 4 ? 6 : 5))
  );

  // Choose active indices deterministically so every import produces the exact same sequence.
  const ranked = Array.from({ length: 10 }, (_, idx) => ({
    idx,
    score: ((seed + (idx + 1) * 2654435761) >>> 0) % 1000,
  })).sort((a, b) => a.score - b.score);
  const activeSet = new Set(ranked.slice(0, activeCount).map((entry) => entry.idx));

  const perActiveBase = (safeAvg * 10) / activeCount;
  const raw = Array.from({ length: 10 }, (_, idx) => {
    if (!activeSet.has(idx)) return 0;
    const jitter = (((seed >>> (idx % 16)) & 7) - 3) * 0.08;
    return Math.max(1, Math.round(perActiveBase * (1 + jitter)));
  });

  // Adjust active entries gently so average stays close to targetAvg.
  const desiredSum = Math.round(safeAvg * 10);
  let currentSum = raw.reduce((sum, val) => sum + val, 0);
  let safety = 0;
  while (currentSum !== desiredSum && safety < 200) {
    const idx = ranked[safety % activeCount].idx;
    if (currentSum < desiredSum) {
      raw[idx] += 1;
      currentSum += 1;
    } else if (raw[idx] > 1) {
      raw[idx] -= 1;
      currentSum -= 1;
    }
    safety += 1;
  }

  return raw;
}

function parseLast10Marks(
  raw: unknown
): { marks: number[] | null; padded: boolean } {
  if (Array.isArray(raw)) {
    const nums = raw.map((entry) => {
      const n = parseNumber(entry);
      return n !== null && n > 0 ? Math.round(n * 10) / 10 : 0;
    });
    if (nums.length === 0) return { marks: null, padded: false };
    if (nums.length >= 10) {
      return { marks: nums.slice(nums.length - 10), padded: false };
    }
    return {
      marks: [...new Array<number>(10 - nums.length).fill(0), ...nums],
      padded: true,
    };
  }

  if (typeof raw !== 'string') {
    return { marks: null, padded: false };
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return { marks: null, padded: false };
  }

  const tokens = trimmed.split(/[\s|/,;]+/).filter(Boolean);
  if (tokens.length === 0) {
    return { marks: null, padded: false };
  }

  const nums = tokens.map((token) => {
    const n = parseNumber(token);
    return n !== null && n > 0 ? Math.round(n * 10) / 10 : 0;
  });

  if (nums.length >= 10) {
    return { marks: nums.slice(nums.length - 10), padded: false };
  }
  return {
    marks: [...new Array<number>(10 - nums.length).fill(0), ...nums],
    padded: true,
  };
}

function matchesKeyword(lowerText: string, keyword: string): boolean {
  if (keyword.length <= 3 && /^[a-z]+$/.test(keyword)) {
    return new RegExp(`\\b${keyword}\\b`, 'i').test(lowerText);
  }
  return lowerText.includes(keyword);
}

function resolvePaper(
  rawPaper: unknown,
  rawGroup: GroupId | null,
  exam: ExamLevel
): { paper: PaperMeta; matched: boolean } {
  const papers = PAPERS[exam] ?? [];
  const fallback =
    (rawGroup ? papers.find((p) => p.group === rawGroup) : undefined) ?? papers[0];

  if (typeof rawPaper !== 'string' && typeof rawPaper !== 'number') {
    return { paper: fallback, matched: false };
  }

  const text = String(rawPaper).trim();
  if (!text) {
    return { paper: fallback, matched: false };
  }

  const lower = text.toLowerCase();
  const exact = papers.find(
    (p) =>
      p.id.toLowerCase() === lower ||
      p.code.toLowerCase() === lower ||
      p.shortName.toLowerCase() === lower ||
      p.name.toLowerCase() === lower
  );
  if (exact) {
    return { paper: exact, matched: true };
  }

  const numMatch =
    /^\s*(\d)\s*$/.exec(text) ??
    /(?:^|[\s\-_])(?:paper\s*|p)(\d)(?:$|[\s\-_:])/i.exec(text);
  if (numMatch) {
    const num = Number(numMatch[1]);
    const byNum = papers.find((p) => p.number === num);
    if (byNum) {
      return { paper: byNum, matched: true };
    }
  }

  const bySubstring = papers.find(
    (p) =>
      lower.includes(p.name.toLowerCase()) ||
      p.name.toLowerCase().includes(lower) ||
      lower.includes(p.shortName.toLowerCase())
  );
  if (bySubstring) {
    return { paper: bySubstring, matched: true };
  }

  const hints = PAPER_KEYWORD_HINTS[exam] ?? [];
  for (const hint of hints) {
    if (hint.keywords.some((kw) => matchesKeyword(lower, kw))) {
      const target = papers.find((p) => p.code === hint.code);
      if (target) {
        return { paper: target, matched: true };
      }
    }
  }

  return { paper: fallback, matched: false };
}

function normalizeDelimitedRow(
  rawObj: Record<string, unknown>,
  exam: ExamLevel,
  rowIndex: number,
  seenIds: Set<string>,
  warnings: string[],
  synthesizedRef: { count: number }
): Topic | null {
  const nameRaw = rawObj.name;
  const name = typeof nameRaw === 'string' ? nameRaw.trim() : '';
  if (!name) {
    return null;
  }

  const parsedGroup = parseGroup(rawObj.group);
  const { paper, matched } = resolvePaper(rawObj.paper, parsedGroup, exam);
  if (!paper) {
    warnings.push(`Row ${rowIndex}: no paper definitions found for ${exam}.`);
    return null;
  }
  if (!matched && rawObj.paper !== undefined && String(rawObj.paper).trim() !== '') {
    warnings.push(`Row ${rowIndex}: paper "${String(rawObj.paper)}" mapped to ${paper.code} (${paper.shortName}).`);
  }

  const explicitWeight = parseNumber(rawObj.weightPct);
  const explicitAvg = parseNumber(rawObj.avgMarks);
  const { marks: parsedMarks, padded } = parseLast10Marks(rawObj.last10Marks);

  let last10Marks: number[];
  if (parsedMarks) {
    last10Marks = parsedMarks;
    if (padded) {
      warnings.push(`Row ${rowIndex} (${name}): fewer than 10 attempt marks provided; left-padded with 0s.`);
    }
  } else {
    const basis =
      explicitAvg !== null && explicitAvg > 0
        ? explicitAvg
        : explicitWeight !== null && explicitWeight > 0
          ? (explicitWeight / 100) * paper.totalMarks
          : 6;
    last10Marks = synthesizeLast10Marks(basis, `${paper.id}:${name}`);
    synthesizedRef.count += 1;
  }

  const computedAvg =
    Math.round((last10Marks.reduce((sum, m) => sum + m, 0) / 10) * 10) / 10;
  const avgMarks =
    explicitAvg !== null && explicitAvg >= 0
      ? Math.round(explicitAvg * 10) / 10
      : computedAvg;

  const weightPct =
    explicitWeight !== null && explicitWeight > 0
      ? Math.round(explicitWeight * 10) / 10
      : avgMarks > 0
        ? Math.round(avgMarks * 10) / 10
        : 5;

  const abcTier = parseAbcTier(rawObj.abcTier, weightPct);
  const important = parseBoolean(rawObj.important, abcTier === 'A');

  const studiedRaw = parseNumber(rawObj.timesStudied);
  const timesStudied =
    studiedRaw !== null && studiedRaw >= 0 ? Math.floor(studiedRaw) : 0;

  const confidence = parseConfidence(rawObj.confidence);

  const targetRaw = parseNumber(rawObj.targetPasses);
  const defaultTarget = abcTier === 'A' ? 4 : abcTier === 'B' ? 3 : 2;
  const targetPasses =
    targetRaw !== null && targetRaw >= 1
      ? Math.min(6, Math.round(targetRaw))
      : defaultTarget;

  const shortRaw = typeof rawObj.shortName === 'string' ? rawObj.shortName.trim() : '';
  const moduleRaw = typeof rawObj.module === 'string' ? rawObj.module.trim() : '';
  const notesRaw = typeof rawObj.notes === 'string' ? rawObj.notes.trim() : '';
  const chNoRaw = parseNumber(rawObj.chapterNo);
  const chapterNo =
    chNoRaw !== null && chNoRaw > 0 ? Math.floor(chNoRaw) : rowIndex;
  const unitNoRaw = parseNumber(rawObj.unitNo);
  const unitNo =
    unitNoRaw !== null && unitNoRaw > 0 ? Math.floor(unitNoRaw) : undefined;

  const providedId = typeof rawObj.id === 'string' ? rawObj.id.trim() : '';
  const baseId = providedId || `${paper.id}-imp-${slugify(name) || `row-${rowIndex}`}`;
  let id = baseId;
  let suffix = 1;
  while (seenIds.has(id)) {
    id = `${baseId}-${suffix}`;
    suffix += 1;
  }
  seenIds.add(id);

  return {
    id,
    exam,
    paperId: paper.id,
    group: parsedGroup ?? paper.group,
    module: moduleRaw || 'General',
    chapterNo,
    ...(unitNo ? { unitNo } : {}),
    name,
    shortName: shortRaw || deriveShortName(name),
    last10Marks,
    avgMarks,
    weightPct,
    abcTier,
    important,
    timesStudied,
    confidence,
    targetPasses,
    lastStudied: sanitizeDateStr(rawObj.lastStudied),
    notes: notesRaw,
    isPreset: typeof rawObj.isPreset === 'boolean' ? rawObj.isPreset : false,
  };
}

function mapJsonTopicRecord(entry: Record<string, unknown>): Record<string, unknown> {
  const mapped: Record<string, unknown> = {};
  if (typeof entry.id === 'string') {
    mapped.id = entry.id;
  }
  if (typeof entry.chapterNo === 'number' && Number.isFinite(entry.chapterNo)) {
    mapped.chapterNo = entry.chapterNo;
  }
  if (typeof entry.unitNo === 'number' && Number.isFinite(entry.unitNo)) {
    mapped.unitNo = entry.unitNo;
  }
  if (typeof entry.isPreset === 'boolean') {
    mapped.isPreset = entry.isPreset;
  }
  for (const [key, value] of Object.entries(entry)) {
    const canonical = HEADER_ALIASES[normalizeHeader(key)];
    if (canonical && mapped[canonical] === undefined) {
      mapped[canonical] = value;
    }
  }
  if (mapped.paper === undefined && typeof entry.paperId === 'string') {
    mapped.paper = entry.paperId;
  }
  if (mapped.last10Marks === undefined && Array.isArray(entry.last10Marks)) {
    mapped.last10Marks = entry.last10Marks;
  }
  return mapped;
}

function countUnquotedDelimiter(line: string, delimiter: string): number {
  let count = 0;
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (!inQuotes && ch === delimiter) {
      count += 1;
    }
  }
  return count;
}

function tokenizeDelimited(
  raw: string,
  delimiter: string
): { rows: string[][]; unclosedQuote: boolean } {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (inQuotes) {
      if (ch === '"') {
        if (raw[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      if (field.length === 0) {
        inQuotes = true;
      } else {
        field += ch;
      }
    } else if (ch === delimiter) {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r') {
      row.push(field.trim());
      field = '';
      if (row.some((cell) => cell.length > 0)) {
        rows.push(row);
      }
      row = [];
      if (raw[i + 1] === '\n') {
        i += 1;
      }
    } else if (ch === '\n') {
      row.push(field.trim());
      field = '';
      if (row.some((cell) => cell.length > 0)) {
        rows.push(row);
      }
      row = [];
    } else {
      field += ch;
    }
  }

  row.push(field.trim());
  if (row.some((cell) => cell.length > 0)) {
    rows.push(row);
  }

  return { rows, unclosedQuote: inQuotes };
}

function extractPartialSettings(raw: unknown): Partial<StudySettings> | undefined {
  if (!isRecord(raw)) return undefined;
  const out: Partial<StudySettings> = {};
  if (raw.exam === 'ca_inter' || raw.exam === 'ca_final') out.exam = raw.exam;
  if (raw.groupScope === 'both' || raw.groupScope === 'G1' || raw.groupScope === 'G2') {
    out.groupScope = raw.groupScope;
  }
  if (raw.trackingMode === 'confidence' || raw.trackingMode === 'completion') {
    out.trackingMode = raw.trackingMode;
  }
  if (typeof raw.targetAttemptLabel === 'string' && raw.targetAttemptLabel.trim()) {
    out.targetAttemptLabel = raw.targetAttemptLabel.trim();
  }
  const examDate = sanitizeDateStr(raw.examDate);
  if (examDate) out.examDate = examDate;
  const dailyHours = parseNumber(raw.dailyHours);
  if (dailyHours !== null && dailyHours > 0 && dailyHours <= 18) {
    out.dailyHours = dailyHours;
  }
  const slotMinutes = parseNumber(raw.slotMinutes);
  if (slotMinutes !== null && slotMinutes >= 15 && slotMinutes <= 240) {
    out.slotMinutes = Math.round(slotMinutes);
  }
  if (typeof raw.onboardingCompleted === 'boolean') {
    out.onboardingCompleted = raw.onboardingCompleted;
  }
  if (raw.theme === 'paper' || raw.theme === 'sand' || raw.theme === 'nord' || raw.theme === 'graphite' || raw.theme === 'espresso') {
    out.theme = raw.theme;
  } else if (raw.theme === 'light' || raw.theme === 'system') {
    out.theme = 'paper';
  } else if (raw.theme === 'dark') {
    out.theme = 'graphite';
  }
  if (typeof raw.selectedPaperId === 'string' && raw.selectedPaperId.trim()) {
    out.selectedPaperId = raw.selectedPaperId.trim();
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function extractTimetable(raw: unknown, exam: ExamLevel): TimetableSlot[] | undefined {
  const source = Array.isArray(raw)
    ? raw
    : isRecord(raw) && Array.isArray(raw[exam])
      ? (raw[exam] as unknown[])
      : null;
  if (!source) return undefined;

  const valid: TimetableSlot[] = [];
  for (const item of source) {
    if (!isRecord(item)) continue;
    const date = sanitizeDateStr(item.date);
    if (
      typeof item.id !== 'string' ||
      typeof item.topicId !== 'string' ||
      typeof item.paperId !== 'string' ||
      !date
    ) {
      continue;
    }
    const group: GroupId = item.group === 'G2' ? 'G2' : 'G1';
    const type =
      item.type === 'first_study' || item.type === 'revision' || item.type === 'pyq_drill'
        ? item.type
        : 'revision';
    valid.push({
      id: item.id,
      date,
      topicId: item.topicId,
      paperId: item.paperId,
      group,
      type,
      label: typeof item.label === 'string' && item.label.trim() ? item.label.trim() : 'R1',
      durationMins: Math.max(15, Math.round(parseNumber(item.durationMins) ?? 90)),
      done: Boolean(item.done),
      doneAt: sanitizeDateStr(item.doneAt),
    });
  }
  return valid;
}

function escapeCsvCell(value: string | number | boolean | null): string {
  const text = value === null ? '' : String(value);
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

/**
 * Parses uploaded full backup JSON, JSON topic arrays, CSV, or TSV text into validated topics.
 */
export function parseUploadText(
  raw: string,
  exam: ExamLevel,
  filename?: string
): ParseResult {
  const cleaned = raw.replace(/^\uFEFF/, '').trim();
  const warnings: string[] = [];
  const errors: string[] = [];

  if (!cleaned) {
    return {
      format: 'csv',
      topics: [],
      warnings,
      errors: ['The uploaded file is empty.'],
      rowsParsed: 0,
      rowsSkipped: 0,
    };
  }

  const lowerName = (filename ?? '').toLowerCase();
  const looksLikeJson =
    lowerName.endsWith('.json') || cleaned.startsWith('{') || cleaned.startsWith('[');

  if (looksLikeJson) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(cleaned);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Invalid JSON syntax.';
      return {
        format: 'topics_json',
        topics: [],
        warnings,
        errors: [`Could not parse JSON: ${msg}`],
        rowsParsed: 0,
        rowsSkipped: 0,
      };
    }

    const seenIds = new Set<string>();
    const synthesizedRef = { count: 0 };

    if (Array.isArray(parsed)) {
      const topics: Topic[] = [];
      let rowsSkipped = 0;
      parsed.forEach((entry, idx) => {
        if (!isRecord(entry)) {
          rowsSkipped += 1;
          return;
        }
        const topic = normalizeDelimitedRow(
          mapJsonTopicRecord(entry),
          exam,
          idx + 1,
          seenIds,
          warnings,
          synthesizedRef
        );
        if (topic) {
          topics.push(topic);
        } else {
          rowsSkipped += 1;
        }
      });

      if (synthesizedRef.count > 0) {
        warnings.push(
          `Synthesized deterministic 10-attempt PYQ history for ${synthesizedRef.count} topic(s) without last_10_marks.`
        );
      }
      if (topics.length === 0) {
        errors.push('No valid topics found in the JSON array. Ensure each item has a topic/name field.');
      }

      return {
        format: 'topics_json',
        topics,
        warnings,
        errors,
        rowsParsed: topics.length,
        rowsSkipped,
      };
    }

    if (isRecord(parsed)) {
      const isBackup =
        'topics' in parsed && ('version' in parsed || 'settings' in parsed || 'timetable' in parsed);
      const format: ParseResult['format'] = isBackup ? 'backup_json' : 'topics_json';

      let rawTopicArray: unknown[] = [];
      if (Array.isArray(parsed.topics)) {
        rawTopicArray = parsed.topics;
      } else if (isRecord(parsed.topics)) {
        const examTopics = parsed.topics[exam];
        if (Array.isArray(examTopics)) {
          rawTopicArray = examTopics;
        } else {
          const fallbackExam: ExamLevel = exam === 'ca_inter' ? 'ca_final' : 'ca_inter';
          if (Array.isArray(parsed.topics[fallbackExam])) {
            rawTopicArray = parsed.topics[fallbackExam] as unknown[];
            warnings.push(`Backup had no topics under "${exam}"; loaded "${fallbackExam}" topics instead.`);
          }
        }
      } else if (Array.isArray(parsed.data)) {
        rawTopicArray = parsed.data;
      }

      const topics: Topic[] = [];
      let rowsSkipped = 0;
      rawTopicArray.forEach((entry, idx) => {
        if (!isRecord(entry)) {
          rowsSkipped += 1;
          return;
        }
        const topic = normalizeDelimitedRow(
          mapJsonTopicRecord(entry),
          exam,
          idx + 1,
          seenIds,
          warnings,
          synthesizedRef
        );
        if (topic) {
          topics.push(topic);
        } else {
          rowsSkipped += 1;
        }
      });

      if (synthesizedRef.count > 0) {
        warnings.push(
          `Synthesized deterministic 10-attempt PYQ history for ${synthesizedRef.count} topic(s) without last_10_marks.`
        );
      }
      if (topics.length === 0) {
        errors.push('No valid topics found in the JSON file.');
      }

      return {
        format,
        topics,
        settings: extractPartialSettings(parsed.settings),
        timetable: extractTimetable(parsed.timetable, exam),
        warnings,
        errors,
        rowsParsed: topics.length,
        rowsSkipped,
      };
    }

    return {
      format: 'topics_json',
      topics: [],
      warnings,
      errors: ['JSON root must be a backup object or an array of topic objects.'],
      rowsParsed: 0,
      rowsSkipped: 0,
    };
  }

  // CSV / TSV parsing
  const firstLine = cleaned.split(/\r?\n/, 1)[0] ?? '';
  const tabCount = countUnquotedDelimiter(firstLine, '\t');
  const commaCount = countUnquotedDelimiter(firstLine, ',');
  const semiCount = countUnquotedDelimiter(firstLine, ';');

  let delimiter = ',';
  let format: 'csv' | 'tsv' = 'csv';
  if (lowerName.endsWith('.tsv') || (tabCount > commaCount && tabCount > 0)) {
    delimiter = '\t';
    format = 'tsv';
  } else if (commaCount === 0 && semiCount > 0) {
    delimiter = ';';
  }

  const { rows, unclosedQuote } = tokenizeDelimited(cleaned, delimiter);
  if (unclosedQuote) {
    warnings.push('Detected an unclosed quote near the end of the file; parsed remaining content best-effort.');
  }

  if (rows.length < 2) {
    return {
      format,
      topics: [],
      warnings,
      errors: ['Expected a header row plus at least one data row.'],
      rowsParsed: 0,
      rowsSkipped: 0,
    };
  }

  const headerRow = rows[0];
  const columnMap: Array<CanonicalField | null> = headerRow.map(
    (cell) => HEADER_ALIASES[normalizeHeader(cell)] ?? null
  );

  if (!columnMap.includes('name')) {
    return {
      format,
      topics: [],
      warnings,
      errors: ['Missing required topic/chapter column header (e.g., "topic", "chapter", or "name").'],
      rowsParsed: 0,
      rowsSkipped: 0,
    };
  }

  const seenIds = new Set<string>();
  const synthesizedRef = { count: 0 };
  const topics: Topic[] = [];
  let rowsSkipped = 0;

  for (let r = 1; r < rows.length; r++) {
    const cells = rows[r];
    const obj: Record<string, unknown> = {};
    for (let c = 0; c < columnMap.length; c++) {
      const field = columnMap[c];
      if (!field) continue;
      const val = cells[c] ?? '';
      if (obj[field] === undefined || obj[field] === '') {
        obj[field] = val;
      }
    }
    const topic = normalizeDelimitedRow(obj, exam, r + 1, seenIds, warnings, synthesizedRef);
    if (topic) {
      topics.push(topic);
    } else {
      rowsSkipped += 1;
    }
  }

  if (synthesizedRef.count > 0) {
    warnings.push(
      `Synthesized deterministic 10-attempt PYQ history for ${synthesizedRef.count} topic(s) without last_10_marks.`
    );
  }
  if (topics.length === 0) {
    errors.push('No valid topic rows could be parsed from the file.');
  }

  return {
    format,
    topics,
    warnings,
    errors,
    rowsParsed: topics.length,
    rowsSkipped,
  };
}

const CSV_EXPORT_HEADERS = [
  'paper',
  'group',
  'module',
  'topic',
  'short_name',
  'weightage',
  'avg_marks',
  'last_10_marks',
  'abc',
  'important',
  'times_studied',
  'confidence',
  'target_passes',
  'last_studied',
  'notes',
] as const;

/**
 * Generates a ready-to-edit CSV template with real paper names for the selected exam level.
 */
export function generateCsvTemplate(exam: ExamLevel): string {
  const papers = PAPERS[exam] ?? [];
  const sampleRows =
    exam === 'ca_inter'
      ? [
          [
            papers[0]?.name ?? 'Advanced Accounting',
            'G1',
            'AS',
            'Amalgamation & Reconstruction (AS 14)',
            'Amalgamation',
            '14',
            '13.5',
            '14|12|16|10|14|15|12|14|16|12',
            'A',
            'true',
            '1',
            '3',
            '4',
            '',
            'Watch purchase consideration vs net assets',
          ],
          [
            papers[1]?.name ?? 'Corporate and Other Laws',
            'G1',
            'Company Law',
            'Management & Administration (Sec 88-122)',
            'Mgmt & Admin',
            '12',
            '11.2',
            '12|8|14|12|10|12|10|12|14|8',
            'A',
            'true',
            '0',
            '',
            '4',
            '',
            'AGM timelines & quorum thresholds',
          ],
          [
            papers[2]?.name ?? 'Taxation',
            'G1',
            'Income Tax',
            'Profits & Gains of Business or Profession',
            'PGBP',
            '16',
            '15.4',
            '14|16|18|14|15|16|14|16|15|16',
            'A',
            'true',
            '2',
            '4',
            '4',
            '',
            'Sec 32 dep & 43B disallowances',
          ],
          [
            papers[3]?.name ?? 'Cost and Management Accounting',
            'G2',
            'Costing',
            'Process & Operation Costing',
            'Process Cost',
            '10',
            '9.8',
            '10|8|12|10|10|8|12|10|8|10',
            'B',
            'false',
            '0',
            '',
            '3',
            '',
            'Equivalent units table format',
          ],
          [
            papers[4]?.name ?? 'Auditing and Ethics',
            'G2',
            'SA',
            'Audit Evidence & Sampling (SA 500-530)',
            'Audit Evidence',
            '13',
            '12.6',
            '12|14|12|10|14|12|12|14|14|12',
            'A',
            'true',
            '1',
            '2',
            '4',
            '',
            'Revise SA 505 external confirmations',
          ],
          [
            papers[5]?.name ?? 'Financial Management and Strategic Management',
            'G2',
            'FM',
            'Capital Budgeting & Risk Analysis',
            'Cap Budgeting',
            '11',
            '10.4',
            '10|12|8|12|10|10|12|8|12|10',
            'B',
            'true',
            '0',
            '',
            '3',
            '',
            'NPV vs IRR with working capital',
          ],
        ]
      : [
          [
            papers[0]?.name ?? 'Financial Reporting',
            'G1',
            'Ind AS',
            'Business Combinations (Ind AS 103)',
            'Ind AS 103',
            '14',
            '13.8',
            '16|12|14|14|12|16|12|14|14|14',
            'A',
            'true',
            '1',
            '3',
            '4',
            '',
            'Goodwill vs bargain purchase & NCI',
          ],
          [
            papers[1]?.name ?? 'Advanced Financial Management',
            'G1',
            'AFM',
            'Foreign Exchange Exposure & Hedging',
            'Forex Hedging',
            '14',
            '13.6',
            '16|12|14|12|16|14|12|14|12|14',
            'A',
            'true',
            '2',
            '4',
            '4',
            '',
            'Money market hedge vs forward cover',
          ],
          [
            papers[2]?.name ?? 'Advanced Auditing, Assurance and Professional Ethics',
            'G1',
            'Ethics',
            'Professional Ethics & CA Act Clauses',
            'Prof Ethics',
            '16',
            '15.2',
            '16|14|16|14|16|16|14|16|14|16',
            'A',
            'true',
            '0',
            '',
            '4',
            '',
            'First & Second Schedule clause numbers',
          ],
          [
            papers[3]?.name ?? 'Direct Tax Laws & International Taxation',
            'G2',
            'DT',
            'Transfer Pricing & International Tax',
            'Transfer Pricing',
            '12',
            '11.8',
            '12|10|14|12|10|12|12|14|10|12',
            'A',
            'true',
            '1',
            '2',
            '4',
            '',
            'ALP methods & DTAA relief Sec 90/91',
          ],
          [
            papers[4]?.name ?? 'Indirect Tax Laws',
            'G2',
            'GST',
            'Input Tax Credit (Sec 16-18 & Rule 42/43)',
            'GST ITC',
            '14',
            '13.4',
            '14|12|16|12|14|14|12|14|12|14',
            'A',
            'true',
            '1',
            '3',
            '4',
            '',
            'Blocked credits Sec 17(5)',
          ],
          [
            papers[5]?.name ?? 'Integrated Business Solutions',
            'G2',
            'Case Study',
            'Multi-disciplinary Valuation & Ind AS Cases',
            'Valuation Cases',
            '15',
            '14.0',
            '14|12|16|14|14|12|16|14|14|14',
            'B',
            'true',
            '0',
            '',
            '3',
            '',
            'Cross-index FR + AFM + DT notes',
          ],
        ];

  const lines = [
    CSV_EXPORT_HEADERS.join(','),
    ...sampleRows.map((row) => row.map((cell) => escapeCsvCell(cell)).join(',')),
  ];
  return lines.join('\n');
}

/**
 * Exports topics into a round-trip-compatible RFC-4180 CSV string.
 */
export function exportTopicsCsv(topics: Topic[], exam: ExamLevel): string {
  const paperNameById = new Map<string, string>();
  for (const paper of PAPERS[exam] ?? []) {
    paperNameById.set(paper.id, paper.name);
  }

  const lines = [CSV_EXPORT_HEADERS.join(',')];
  for (const topic of topics) {
    const row = [
      paperNameById.get(topic.paperId) ?? topic.paperId,
      topic.group,
      topic.module,
      topic.name,
      topic.shortName,
      topic.weightPct,
      topic.avgMarks,
      topic.last10Marks.join('|'),
      topic.abcTier,
      topic.important ? 'true' : 'false',
      topic.timesStudied,
      topic.confidence ?? '',
      topic.targetPasses,
      topic.lastStudied ?? '',
      topic.notes,
    ];
    lines.push(row.map((cell) => escapeCsvCell(cell)).join(','));
  }

  return lines.join('\n');
}

/**
 * Triggers a browser file download safely without alerts or server dependencies.
 */
export function triggerDownload(content: string, filename: string, mimeType: string): void {
  if (typeof document === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined') {
    return;
  }
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 150);
}
