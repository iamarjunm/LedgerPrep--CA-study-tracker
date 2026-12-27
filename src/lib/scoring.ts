import { ATTEMPT_LABELS, PAPERS } from '@/data';
import type {
  ActivityEvent,
  ConfidenceScore,
  GroupScope,
  OverallMetrics,
  PaperMetrics,
  StudySettings,
  Topic,
  TopicMetrics,
  TrackingMode,
} from '@/types/study';
import { chapterStatus } from './chapters';
import { diffDays, toLocalDateStr } from './dates';

export const STUDY_MASTERY_CURVE = [0, 0.55, 0.78, 0.92, 1.0] as const;

export const CONFIDENCE_FACTOR_MAP: Record<ConfidenceScore, number> = {
  1: 0.35,
  2: 0.55,
  3: 0.75,
  4: 0.9,
  5: 1.0,
};

function getStudyMastery(timesStudied: number): number {
  if (!Number.isFinite(timesStudied) || timesStudied <= 0) {
    return 0;
  }
  const index = Math.min(4, Math.floor(timesStudied));
  return STUDY_MASTERY_CURVE[index];
}

function getConfidenceMultiplier(
  confidence: ConfidenceScore | null,
  mode: TrackingMode
): number {
  if (mode === 'completion' || confidence === null) {
    return 1;
  }
  const mapped = CONFIDENCE_FACTOR_MAP[confidence] ?? CONFIDENCE_FACTOR_MAP[3];
  return 0.3 + 0.7 * mapped;
}

/**
 * Computes effective 0..1 mastery for a topic given pass count, optional confidence, and tracking mode.
 */
export function computeEffectiveMastery(
  timesStudied: number,
  confidence: ConfidenceScore | null,
  mode: TrackingMode
): number {
  if (!Number.isFinite(timesStudied) || timesStudied <= 0) {
    return 0;
  }
  const study = getStudyMastery(timesStudied);
  if (mode === 'completion' || confidence === null) {
    return study;
  }
  return study * (0.3 + 0.7 * (CONFIDENCE_FACTOR_MAP[confidence] ?? CONFIDENCE_FACTOR_MAP[3]));
}

/**
 * Filters topics to those belonging to the selected group scope.
 */
export function filterTopicsByScope(topics: Topic[], groupScope: GroupScope): Topic[] {
  if (groupScope === 'both') {
    return [...topics];
  }
  return topics.filter((topic) => topic.group === groupScope);
}

function safeWeight(weightPct: number): number {
  return Number.isFinite(weightPct) && weightPct > 0 ? weightPct : 0;
}

function computeTotalWeight(topics: Topic[]): number {
  return topics.reduce((sum, topic) => sum + safeWeight(topic.weightPct), 0);
}

function computeScopeShare(topic: Topic, totalWeight: number, topicCount: number): number {
  if (topicCount <= 0) {
    return 0;
  }
  if (totalWeight > 0) {
    return safeWeight(topic.weightPct) / totalWeight;
  }
  return 1 / topicCount;
}

function normalizeMarks10(last10Marks: number[]): number[] {
  if (!Array.isArray(last10Marks) || last10Marks.length === 0) {
    return new Array<number>(10).fill(0);
  }
  const cleaned = last10Marks.map((m) => (Number.isFinite(m) && m > 0 ? m : 0));
  if (cleaned.length >= 10) {
    return cleaned.slice(cleaned.length - 10);
  }
  return [...new Array<number>(10 - cleaned.length).fill(0), ...cleaned];
}

function computeTrendAndFrequency(last10Marks: number[]): {
  frequency: number;
  trendDelta: number;
} {
  const marks = normalizeMarks10(last10Marks);
  let frequency = 0;
  let firstSum = 0;
  let lastSum = 0;

  for (let i = 0; i < 10; i++) {
    const val = marks[i];
    if (val > 0) {
      frequency += 1;
    }
    if (i < 5) {
      firstSum += val;
    } else {
      lastSum += val;
    }
  }

  return {
    frequency,
    trendDelta: lastSum / 5 - firstSum / 5,
  };
}

function clampPct(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  return Math.max(0, Math.min(100, value));
}

/**
 * Computes full per-topic weighted metrics inside the active group scope.
 */
export function computeTopicMetrics(
  topics: Topic[],
  settings: StudySettings,
  todayStr: string = toLocalDateStr()
): TopicMetrics[] {
  const scoped = filterTopicsByScope(topics, settings.groupScope);
  if (scoped.length === 0) {
    return [];
  }

  const totalScopeWeight = computeTotalWeight(scoped);

  return scoped.map((topic) => {
    const scopeShare = computeScopeShare(topic, totalScopeWeight, scoped.length);
    const scopeWeightPct = scopeShare * 100;
    const studyMastery = getStudyMastery(topic.timesStudied);
    const confidenceFactor = getConfidenceMultiplier(topic.confidence, settings.trackingMode);
    const effectiveMastery = computeEffectiveMastery(
      topic.timesStudied,
      topic.confidence,
      settings.trackingMode
    );

    const earnedScopePct = scopeWeightPct * effectiveMastery;
    const remainingScopePct = Math.max(0, scopeWeightPct - earnedScopePct);

    const assumedConfidence: ConfidenceScore | null =
      settings.trackingMode === 'confidence' ? (topic.confidence ?? 3) : topic.confidence;
    const nextEffective = computeEffectiveMastery(
      Math.max(0, topic.timesStudied) + 1,
      assumedConfidence,
      settings.trackingMode
    );
    const nextPassDeltaPct = Math.max(0, scopeWeightPct * (nextEffective - effectiveMastery));

    const { frequency, trendDelta } = computeTrendAndFrequency(topic.last10Marks);

    const isBlindspot =
      (topic.abcTier === 'A' || topic.important) &&
      (topic.timesStudied <= 1 || (topic.confidence !== null && topic.confidence <= 2));

    let tierBoost = topic.abcTier === 'A' ? 1.45 : topic.abcTier === 'B' ? 1.15 : 0.85;
    if (topic.important && topic.abcTier !== 'A') {
      tierBoost = Math.max(tierBoost, 1.3);
    }

    const trendBoost = 1 + Math.max(-0.1, Math.min(0.35, trendDelta / 12));

    let stalenessBoost = 1.2;
    if (topic.timesStudied > 0) {
      if (topic.lastStudied) {
        const daysSince = Math.max(0, diffDays(topic.lastStudied, todayStr));
        stalenessBoost = 1 + Math.min(0.45, daysSince * 0.015);
      } else {
        stalenessBoost = 1.1;
      }
    }

    const lowConfBoost = topic.confidence !== null && topic.confidence <= 2 ? 1.15 : 1;
    const priorityScore =
      scopeWeightPct *
      Math.max(0.05, 1.05 - effectiveMastery) *
      tierBoost *
      trendBoost *
      stalenessBoost *
      lowConfBoost;

    return {
      topic,
      scopeWeightPct,
      scopeShare,
      studyMastery,
      confidenceFactor,
      effectiveMastery,
      earnedScopePct,
      remainingScopePct,
      nextPassDeltaPct,
      frequency,
      trendDelta,
      priorityScore,
      isBlindspot,
    };
  });
}

/**
 * Returns the exact delta in overall active-scope readiness percentage for a single topic update.
 */
export function computePassDelta(
  topic: Topic,
  allTopics: Topic[],
  settings: StudySettings,
  newTimesStudied: number,
  newConfidence?: ConfidenceScore | null
): number {
  const scoped = filterTopicsByScope(allTopics, settings.groupScope);
  if (scoped.length === 0) {
    return 0;
  }

  const inScope =
    settings.groupScope === 'both' || topic.group === settings.groupScope;
  if (!inScope) {
    return 0;
  }

  const totalScopeWeight = computeTotalWeight(scoped);
  const scopeShare = computeScopeShare(topic, totalScopeWeight, scoped.length);
  const scopeWeightPct = scopeShare * 100;

  const oldMastery = computeEffectiveMastery(
    topic.timesStudied,
    topic.confidence,
    settings.trackingMode
  );
  const resolvedConfidence =
    newConfidence === undefined ? topic.confidence : newConfidence;
  const newMastery = computeEffectiveMastery(
    newTimesStudied,
    resolvedConfidence,
    settings.trackingMode
  );

  return scopeWeightPct * (newMastery - oldMastery);
}

/**
 * Aggregates readiness, completion, paper breakdowns, blindspots, and next best action.
 */
export function computeOverallMetrics(
  topics: Topic[],
  settings: StudySettings,
  activity: ActivityEvent[],
  todayStr: string = toLocalDateStr()
): OverallMetrics {
  const topicMetrics = computeTopicMetrics(topics, settings, todayStr);

  let readinessSum = 0;
  let completionSum = 0;
  let confidenceReadinessSum = 0;
  let confTotal = 0;
  let confCount = 0;
  let touchedCount = 0;
  let totalPassesDone = 0;
  let totalPassesTarget = 0;
  let tierADone = 0;
  let tierATotal = 0;
  let tierAWeightSum = 0;
  let tierAEarnedSum = 0;
  let scopeMarksSum = 0;

  for (const tm of topicMetrics) {
    const { topic } = tm;
    readinessSum += tm.earnedScopePct;
    completionSum += tm.scopeWeightPct * tm.studyMastery;
    confidenceReadinessSum +=
      tm.scopeWeightPct *
      computeEffectiveMastery(topic.timesStudied, topic.confidence, 'confidence');

    if (topic.confidence !== null) {
      confTotal += topic.confidence;
      confCount += 1;
    }

    if (topic.timesStudied >= 1) {
      touchedCount += 1;
    }

    const target = Math.max(1, Number.isFinite(topic.targetPasses) ? Math.round(topic.targetPasses) : 1);
    totalPassesTarget += target;
    totalPassesDone += Math.min(Math.max(0, Math.floor(topic.timesStudied)), target);

    if (topic.abcTier === 'A') {
      tierATotal += 1;
      if (topic.timesStudied >= 1) {
        tierADone += 1;
      }
      const w = safeWeight(topic.weightPct);
      tierAWeightSum += w;
      tierAEarnedSum += w * tm.effectiveMastery;
    }

    if (Number.isFinite(topic.avgMarks) && topic.avgMarks > 0) {
      scopeMarksSum += topic.avgMarks;
    }
  }

  let tierAReadinessPct = 0;
  if (tierATotal > 0) {
    if (tierAWeightSum > 0) {
      tierAReadinessPct = (tierAEarnedSum / tierAWeightSum) * 100;
    } else {
      const tierASum = topicMetrics
        .filter((tm) => tm.topic.abcTier === 'A')
        .reduce((acc, tm) => acc + tm.effectiveMastery, 0);
      tierAReadinessPct = (tierASum / tierATotal) * 100;
    }
  }

  const todayDeltaPct = activity.reduce((sum, event) => {
    if (event.date === todayStr && Number.isFinite(event.deltaPct)) {
      return sum + event.deltaPct;
    }
    return sum;
  }, 0);

  const examPapers = (PAPERS[settings.exam] ?? [])
    .filter((paper) => settings.groupScope === 'both' || paper.group === settings.groupScope)
    .slice()
    .sort((a, b) => a.number - b.number);

  const papers: PaperMetrics[] = examPapers.map((paper) => {
    const pTopics = topicMetrics
      .filter((tm) => tm.topic.paperId === paper.id)
      .slice()
      .sort((a, b) => b.topic.weightPct - a.topic.weightPct);

    const pTotalWeight = pTopics.reduce((sum, tm) => sum + safeWeight(tm.topic.weightPct), 0);
    let pReadiness = 0;
    let pCompletion = 0;
    let pConfSum = 0;
    let pConfCount = 0;
    let pTouched = 0;
    let pMastered = 0;
    let pTierADone = 0;
    let pTierATotal = 0;
    let pChapterTouched = 0;
    let pChapterCompliant = 0;

    for (const tm of pTopics) {
      const chStatus = chapterStatus(tm.topic);
      if (chStatus !== 'untouched') pChapterTouched += 1;
      if (chStatus === 'compliant') pChapterCompliant += 1;
      const share =
        pTopics.length > 0
          ? pTotalWeight > 0
            ? safeWeight(tm.topic.weightPct) / pTotalWeight
            : 1 / pTopics.length
          : 0;
      pReadiness += share * tm.effectiveMastery * 100;
      pCompletion += share * tm.studyMastery * 100;

      if (tm.topic.confidence !== null) {
        pConfSum += tm.topic.confidence;
        pConfCount += 1;
      }
      if (tm.topic.timesStudied >= 1) {
        pTouched += 1;
      }
      if (
        tm.topic.timesStudied >= 3 ||
        (tm.topic.targetPasses > 0 && tm.topic.timesStudied >= tm.topic.targetPasses)
      ) {
        pMastered += 1;
      }
      if (tm.topic.abcTier === 'A') {
        pTierATotal += 1;
        if (tm.topic.timesStudied >= 1) {
          pTierADone += 1;
        }
      }
    }

    const clampedPaperReadiness = clampPct(pReadiness);
    return {
      paper,
      topics: pTopics,
      totalTopics: pTopics.length,
      touchedTopics: pTouched,
      masteredTopics: pMastered,
      readinessPct: clampedPaperReadiness,
      completionPct: clampPct(pCompletion),
      confidenceAvg: pConfCount > 0 ? pConfSum / pConfCount : null,
      tierADone: pTierADone,
      tierATotal: pTierATotal,
      remainingMarksEquivalent: (paper.totalMarks * (100 - clampedPaperReadiness)) / 100,
      chapterTotal: pTopics.length,
      chapterTouched: pChapterTouched,
      chapterCompliant: pChapterCompliant,
      compliancePct: pTopics.length > 0 ? (pChapterCompliant / pTopics.length) * 100 : 0,
    };
  });

  const sortedByPriority = topicMetrics
    .slice()
    .sort((a, b) => b.priorityScore - a.priorityScore);

  const blindspots = sortedByPriority
    .filter((tm) => tm.isBlindspot)
    .slice(0, 8);

  const nextBestAction =
    sortedByPriority.find((tm) => tm.nextPassDeltaPct > 0.001) ??
    sortedByPriority[0] ??
    null;

  const scopeMarksTotal =
    scopeMarksSum > 0
      ? scopeMarksSum
      : topicMetrics.reduce((sum, tm) => sum + safeWeight(tm.topic.weightPct), 0);

  return {
    readinessPct: clampPct(readinessSum),
    completionPct: clampPct(completionSum),
    confidenceReadinessPct: clampPct(confidenceReadinessSum),
    avgConfidence: confCount > 0 ? confTotal / confCount : null,
    touchedCount,
    totalCount: topicMetrics.length,
    totalPassesDone,
    totalPassesTarget,
    tierADone,
    tierATotal,
    tierAReadinessPct: clampPct(tierAReadinessPct),
    todayDeltaPct,
    papers,
    blindspots,
    nextBestAction,
    attemptLabels: ATTEMPT_LABELS[settings.exam] ?? [],
    scopeMarksTotal,
    chapterTotal: papers.reduce((s, p) => s + p.chapterTotal, 0),
    chapterTouched: papers.reduce((s, p) => s + p.chapterTouched, 0),
    chapterCompliant: papers.reduce((s, p) => s + p.chapterCompliant, 0),
    compliancePct:
      papers.reduce((s, p) => s + p.chapterTotal, 0) > 0
        ? (papers.reduce((s, p) => s + p.chapterCompliant, 0) /
            papers.reduce((s, p) => s + p.chapterTotal, 0)) *
          100
        : 0,
  };
}

/**
 * Formats a percentage value cleanly, stripping trailing ".0" and avoiding "-0%".
 */
export function formatPct(value: number, decimals = 1): string {
  if (!Number.isFinite(value)) {
    return '0%';
  }
  const places = Math.max(0, Math.min(3, Math.floor(decimals)));
  const factor = 10 ** places;
  const rounded = Math.round(value * factor) / factor;
  const normalized = Math.abs(rounded) < 1 / (factor * 10) ? 0 : rounded;
  if (places === 0) {
    return `${normalized.toFixed(0)}%`;
  }
  return `${normalized.toFixed(places).replace(/\.0+$/, '')}%`;
}

/**
 * Formats a signed readiness delta percentage (e.g., "+4.8%", "-1.2%", "0%").
 */
export function formatSignedPct(value: number): string {
  if (!Number.isFinite(value)) {
    return '0%';
  }
  const rounded = Math.round(value * 10) / 10;
  if (Math.abs(rounded) < 0.05) {
    return '0%';
  }
  const sign = rounded > 0 ? '+' : '-';
  return `${sign}${formatPct(Math.abs(rounded), 1)}`;
}
