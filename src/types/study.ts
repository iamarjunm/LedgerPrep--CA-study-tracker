export type ExamLevel = 'ca_inter' | 'ca_final';
export type GroupId = 'G1' | 'G2';
export type GroupScope = 'both' | 'G1' | 'G2';
export type TrackingMode = 'confidence' | 'completion';
export type ScheduleMode = 'auto' | 'hybrid' | 'manual';
export type ColorThemeId = 'paper' | 'sand' | 'nord' | 'graphite' | 'espresso';
export type PaperKind = 'practical' | 'theory' | 'mixed';
export type AbcTier = 'A' | 'B' | 'C';
export type AppTab = 'pulse' | 'papers' | 'plan' | 'data';

export type ConfidenceScore = 1 | 2 | 3 | 4 | 5;

export interface PaperMeta {
  id: string;
  exam: ExamLevel;
  group: GroupId;
  number: number; // 1..6
  code: string; // e.g., "P1", "P2"
  shortName: string; // e.g., "Adv. A/c"
  name: string; // e.g., "Advanced Accounting"
  kind: PaperKind;
  totalMarks: number; // 100
  mcqMarks: number; // 30 or 0
  accentKey: 'emerald' | 'slate' | 'amber' | 'teal' | 'stone' | 'rust';
}

export interface Topic {
  id: string;
  exam: ExamLevel;
  paperId: string;
  group: GroupId;
  module: string; // section label, e.g., "AS", "Company Law", "GST", "Income Tax"
  /** Official ICAI chapter number within its paper (1-based, matches the study material order). */
  chapterNo: number;
  /** Set only when one official chapter is split into separately tracked units (e.g. Heads of Income units 1-5). */
  unitNo?: number;
  name: string;
  shortName: string; // concise 2-4 word label for compact matrices
  /** Marks per attempt in each of the last 10 CA attempts (index 0 oldest -> index 9 latest). 0 = not asked. */
  last10Marks: number[];
  /** Average marks per attempt across last 10 attempts (derived on load/import, editable). */
  avgMarks: number;
  /** Weightage share inside its 100-mark paper (sum within paper ~100). */
  weightPct: number;
  /** A = must-do high weightage, B = moderate, C = low weightage */
  abcTier: AbcTier;
  /** User-pinned important topic flag (defaults true for Tier A) */
  important: boolean;
  /** How many times the user has studied/revised this topic (0 = untouched, 1 = first read, 2+ = revised) */
  timesStudied: number;
  /** Optional confidence score (1..5), null if user hasn't rated yet */
  confidence: ConfidenceScore | null;
  /** Target number of total passes/revisions before the exam */
  targetPasses: number;
  /** Local YYYY-MM-DD when last studied/revised */
  lastStudied: string | null;
  /** Brief personal note / formula / section cue */
  notes: string;
  /** True if from calibrated historical preset; false if custom/edited/uploaded */
  isPreset?: boolean;
}

export type SlotType = 'first_study' | 'revision' | 'pyq_drill';

export interface TimetableSlot {
  id: string;
  date: string; // local YYYY-MM-DD
  topicId: string;
  paperId: string;
  group: GroupId;
  type: SlotType;
  label: string; // e.g. "R1", "R2", "Study", "PYQ"
  durationMins: number;
  done: boolean;
  doneAt: string | null; // local YYYY-MM-DD
  /** True if user manually added or swapped this slot instead of auto-schedule */
  isOverride?: boolean;
  /** Original topic ID if this slot was swapped from the auto schedule */
  originalTopicId?: string;
}

export interface ActivityEvent {
  id: string;
  date: string; // local YYYY-MM-DD
  timestamp: number;
  topicId: string;
  topicName: string;
  paperCode: string;
  deltaPct: number; // exact readiness % change (e.g., +4.8 or -1.2)
  action: 'study' | 'revise' | 'confidence' | 'reset';
}

export interface StudySettings {
  exam: ExamLevel;
  groupScope: GroupScope;
  trackingMode: TrackingMode;
  targetAttemptLabel: string; // e.g., "May '27"
  examDate: string; // primary/earliest local YYYY-MM-DD
  /** Separate exam start dates for Group I and Group II */
  groupDates?: { G1: string; G2: string };
  /** Exact per-paper exam dates keyed by paperId (e.g. 'inter-p1' -> '2027-05-03') */
  paperDates?: Record<string, string>;
  dailyHours: number;
  slotMinutes: number; // 45 | 60 | 90 | 120
  scheduleMode?: ScheduleMode;
  onboardingCompleted: boolean;
  theme: ColorThemeId;
  selectedPaperId: string;
}

export interface AppState {
  version: number;
  settings: StudySettings;
  topics: Record<ExamLevel, Topic[]>;
  timetable: Record<ExamLevel, TimetableSlot[]>;
  activity: ActivityEvent[];
}

export interface TopicMetrics {
  topic: Topic;
  /** Exact % weight of this topic inside the currently active scope (paper group / both groups) */
  scopeWeightPct: number;
  /** Normalized 0..1 share of total active scope */
  scopeShare: number;
  /** 0..1 based on timesStudied alone */
  studyMastery: number;
  /** 0..1 based on optional confidence score (or 1 if completion mode / unrated fallback) */
  confidenceFactor: number;
  /** 0..1 combined effective mastery in the current TrackingMode */
  effectiveMastery: number;
  /** % contribution ALREADY earned toward total scope readiness */
  earnedScopePct: number;
  /** Exact % jump the user gets on their next study pass (+1 timesStudied) */
  nextPassDeltaPct: number;
  /** Remaining % left to unlock in active scope */
  remainingScopePct: number;
  /** Frequency out of 10 attempts where marks > 0 */
  frequency: number;
  /** Recent 5 attempts average minus earlier 5 attempts average */
  trendDelta: number;
  /** Ranking score for timetable & ROI blindspot queue */
  priorityScore: number;
  /** True if Category A / high-weightage AND low study count or low confidence */
  isBlindspot: boolean;
}

export interface PaperMetrics {
  paper: PaperMeta;
  topics: TopicMetrics[];
  totalTopics: number;
  touchedTopics: number; // timesStudied >= 1
  masteredTopics: number; // timesStudied >= 3 (or >= targetPasses)
  readinessPct: number; // 0..100 (mode-aware)
  completionPct: number; // 0..100 (pure PYQ weighted by timesStudied)
  confidenceAvg: number | null;
  tierADone: number;
  tierATotal: number;
  remainingMarksEquivalent: number;
  /** Chapter-wise syllabus compliance (each official chapter/unit counts once, unweighted). */
  chapterTotal: number;
  chapterTouched: number; // studied at least once
  chapterCompliant: number; // reached target passes (and confidence >= 3 if rated)
  compliancePct: number; // chapterCompliant / chapterTotal * 100
}

export interface OverallMetrics {
  readinessPct: number; // 0..100 (respects TrackingMode)
  completionPct: number; // 0..100 (pure PYQ-weighted study coverage)
  confidenceReadinessPct: number; // 0..100 (always computed for comparison toggle)
  avgConfidence: number | null;
  touchedCount: number;
  totalCount: number;
  totalPassesDone: number;
  totalPassesTarget: number;
  tierADone: number;
  tierATotal: number;
  tierAReadinessPct: number;
  todayDeltaPct: number;
  papers: PaperMetrics[];
  blindspots: TopicMetrics[];
  nextBestAction: TopicMetrics | null;
  attemptLabels: string[];
  /** Sum of avg marks across active topics per attempt index 0..9 */
  scopeMarksTotal: number;
  chapterTotal: number;
  chapterTouched: number;
  chapterCompliant: number;
  compliancePct: number;
}
