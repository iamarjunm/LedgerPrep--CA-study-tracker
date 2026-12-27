import { PAPERS } from '@/data';
import type {
  GroupId,
  PaperKind,
  SlotType,
  StudySettings,
  TimetableSlot,
  Topic,
} from '@/types/study';
import { addDays, diffDays, toLocalDateStr } from './dates';
import { computeTopicMetrics } from './scoring';

export interface ScheduleStats {
  todayDone: number;
  todayTotal: number;
  weekDone: number;
  weekTotal: number;
  totalDone: number;
  totalSlots: number;
  adherencePct: number;
  practicalPct: number;
  theoryPct: number;
}

interface PlannedSession {
  topicId: string;
  paperId: string;
  group: GroupId;
  paperKind: PaperKind;
  type: SlotType;
  label: string;
  minGapDays: number;
  basePriority: number;
}

interface TopicPlanQueue {
  topicId: string;
  sessions: PlannedSession[];
  cursor: number;
  lastDayIdx: number;
}

function buildPaperKindMap(): Map<string, PaperKind> {
  const map = new Map<string, PaperKind>();
  for (const paperList of Object.values(PAPERS)) {
    for (const paper of paperList) {
      map.set(paper.id, paper.kind);
    }
  }
  return map;
}

function defaultTargetPasses(topic: Topic): number {
  if (Number.isFinite(topic.targetPasses) && topic.targetPasses >= 1) {
    return Math.min(6, Math.round(topic.targetPasses));
  }
  if (topic.abcTier === 'A') return 4;
  if (topic.abcTier === 'B') return 3;
  return 2;
}

function buildSessionsForTopic(
  topic: Topic,
  basePriority: number,
  paperKind: PaperKind,
  horizonDays: number
): PlannedSession[] {
  const target = defaultTargetPasses(topic);
  const studied = Math.max(0, Math.floor(topic.timesStudied));
  const isHighValue = topic.abcTier === 'A' || topic.important;
  const isLowConf = topic.confidence !== null && topic.confidence <= 2;
  const isMidOrLowConf = topic.confidence !== null && topic.confidence <= 3;

  const raw: { type: SlotType; label: string }[] = [];

  if (studied <= 0) {
    raw.push({ type: 'first_study', label: 'Study' });
    for (let r = 1; r < target; r++) {
      raw.push({ type: 'revision', label: `R${r}` });
    }
    if (isHighValue) {
      raw.push({ type: 'pyq_drill', label: 'PYQ' });
    }
  } else if (studied < target) {
    const remaining = target - studied;
    for (let i = 0; i < remaining; i++) {
      raw.push({ type: 'revision', label: `R${studied + i}` });
    }
    if (isHighValue || isLowConf) {
      raw.push({ type: 'pyq_drill', label: 'PYQ' });
    }
  } else {
    if (isMidOrLowConf) {
      raw.push({ type: 'revision', label: 'Polish' });
      if (isHighValue || isLowConf) {
        raw.push({ type: 'pyq_drill', label: 'PYQ' });
      }
    } else if (isHighValue) {
      raw.push({ type: 'pyq_drill', label: 'PYQ' });
    }
  }

  if (raw.length === 0) {
    return [];
  }

  // Scale minimum spacing gaps cleanly so spaced passes fit inside the horizon.
  const maxTotalGap = Math.max(1, Math.floor(horizonDays * 0.78));
  const weights = raw.map((item, idx) => {
    if (idx === 0) return studied > 0 ? 1 : 0;
    if (item.type === 'pyq_drill') return 1.5;
    return Math.min(3.5, 0.8 + idx * 0.75);
  });
  const totalWeight = weights.reduce((sum, w) => sum + w, 0);

  return raw.map((item, idx) => {
    let minGapDays = 0;
    if (idx === 0) {
      minGapDays = studied > 0 ? Math.max(1, Math.min(4, Math.round(horizonDays * 0.06))) : 0;
    } else if (totalWeight > 0) {
      const ideal = Math.round((weights[idx] / totalWeight) * maxTotalGap);
      minGapDays = Math.max(1, Math.min(Math.max(2, Math.floor(horizonDays * 0.25)), ideal));
    } else {
      minGapDays = 1;
    }

    return {
      topicId: topic.id,
      paperId: topic.paperId,
      group: topic.group,
      paperKind,
      type: item.type,
      label: item.label,
      minGapDays,
      basePriority,
    };
  });
}

function scoreCandidate(
  session: PlannedSession,
  queue: TopicPlanQueue,
  dayIdx: number,
  horizonDays: number,
  prevKind: PaperKind | null
): number {
  let score = Math.max(0.5, session.basePriority);

  if (session.type === 'first_study') {
    score *= 1.18;
  } else if (session.type === 'revision') {
    score *= 1.05;
  } else {
    score *= 0.94;
  }

  if (prevKind !== null) {
    if (
      (prevKind === 'practical' && session.paperKind === 'theory') ||
      (prevKind === 'theory' && session.paperKind === 'practical')
    ) {
      score *= 1.32;
    } else if (prevKind === session.paperKind && session.paperKind !== 'mixed') {
      score *= 0.78;
    }
  }

  if (queue.lastDayIdx > -999) {
    const overdue = dayIdx - (queue.lastDayIdx + session.minGapDays);
    if (overdue > 0) {
      score *= 1 + Math.min(0.45, overdue * 0.045);
    }
  }

  const remainingSessions = queue.sessions.length - queue.cursor;
  const remainingDays = Math.max(1, horizonDays - dayIdx);
  if (remainingSessions / remainingDays > 0.45) {
    score *= 1.25;
  }

  return score;
}

/**
 * Generates a spaced-repetition, practical/theory-alternating CA exam timetable.
 */
export function generateTimetable(
  topics: Topic[],
  settings: StudySettings,
  existingSlots: TimetableSlot[] = [],
  preserveDone: boolean = true,
  todayStr: string = toLocalDateStr()
): TimetableSlot[] {
  const preservedDone = preserveDone ? existingSlots.filter((slot) => slot.done) : [];
  const usedIds = new Set<string>(preservedDone.map((slot) => slot.id));

  const topicMetrics = computeTopicMetrics(topics, settings, todayStr);
  if (topicMetrics.length === 0) {
    return preservedDone.slice().sort((a, b) => a.date.localeCompare(b.date));
  }

  const rawDaysToExam = diffDays(todayStr, settings.examDate);
  const horizonDays = rawDaysToExam < 14 ? 14 : Math.min(60, rawDaysToExam);

  const safeDailyHours = Number.isFinite(settings.dailyHours) && settings.dailyHours > 0 ? settings.dailyHours : 6;
  const safeSlotMinutes =
    Number.isFinite(settings.slotMinutes) && settings.slotMinutes >= 15
      ? Math.round(settings.slotMinutes)
      : 90;
  const slotsPerDay = Math.max(1, Math.min(12, Math.floor((safeDailyHours * 60) / safeSlotMinutes)));

  const paperKindMap = buildPaperKindMap();

  const queues: TopicPlanQueue[] = topicMetrics
    .map((tm) => {
      const kind = paperKindMap.get(tm.topic.paperId) ?? 'mixed';
      const sessions = buildSessionsForTopic(tm.topic, tm.priorityScore, kind, horizonDays);
      let lastDayIdx = -999;
      if (tm.topic.timesStudied > 0 && tm.topic.lastStudied) {
        const rel = diffDays(todayStr, tm.topic.lastStudied);
        lastDayIdx = rel > 0 ? 0 : rel;
      }
      return {
        topicId: tm.topic.id,
        sessions,
        cursor: 0,
        lastDayIdx,
      };
    })
    .filter((q) => q.sessions.length > 0);

  // If topics were already done today via preserved slots, respect that spacing & daily capacity.
  const doneCountByDate = new Map<string, number>();
  const doneTopicsByDate = new Map<string, Set<string>>();
  for (const slot of preservedDone) {
    doneCountByDate.set(slot.date, (doneCountByDate.get(slot.date) ?? 0) + 1);
    const topicSet = doneTopicsByDate.get(slot.date) ?? new Set<string>();
    topicSet.add(slot.topicId);
    doneTopicsByDate.set(slot.date, topicSet);

    const rel = diffDays(todayStr, slot.date);
    const q = queues.find((entry) => entry.topicId === slot.topicId);
    if (q && rel >= q.lastDayIdx && rel <= 0) {
      q.lastDayIdx = rel;
    }
  }

  const generated: TimetableSlot[] = [];

  for (let dayIdx = 0; dayIdx < horizonDays; dayIdx++) {
    const dateStr = addDays(todayStr, dayIdx);
    const alreadyDoneCount = doneCountByDate.get(dateStr) ?? 0;
    const capacity = Math.max(0, slotsPerDay - alreadyDoneCount);
    if (capacity === 0) {
      continue;
    }

    const scheduledToday = new Set<string>(doneTopicsByDate.get(dateStr) ?? []);
    let prevKind: PaperKind | null = null;

    // Seed prevKind from the last preserved slot on this day if any.
    if (alreadyDoneCount > 0) {
      const doneToday = preservedDone.filter((s) => s.date === dateStr);
      const lastDone = doneToday.length > 0 ? doneToday[doneToday.length - 1] : undefined;
      if (lastDone) {
        prevKind = paperKindMap.get(lastDone.paperId) ?? null;
      }
    }

    for (let slotIdx = 0; slotIdx < capacity; slotIdx++) {
      const pending = queues.filter((q) => q.cursor < q.sessions.length);
      if (pending.length === 0) {
        break;
      }

      const distinct = pending.filter((q) => !scheduledToday.has(q.topicId));
      const distinctGapMet = distinct.filter((q) => {
        const next = q.sessions[q.cursor];
        return q.lastDayIdx === -999 || dayIdx - q.lastDayIdx >= next.minGapDays;
      });

      let candidates: TopicPlanQueue[];
      if (distinctGapMet.length > 0) {
        candidates = distinctGapMet;
      } else if (distinct.length > 0) {
        // Prefer distinct topics even if gap is slightly compressed near exam cramming.
        const remainingDays = horizonDays - dayIdx;
        const tightTopicExists = distinct.some(
          (q) => q.sessions.length - q.cursor >= Math.max(1, Math.floor(remainingDays * 0.6))
        );
        if (tightTopicExists || remainingDays <= 7) {
          candidates = distinct;
        } else {
          // Relax gap gently to avoid idle days when syllabus is compact.
          candidates = distinct.filter((q) => {
            const next = q.sessions[q.cursor];
            return q.lastDayIdx === -999 || dayIdx - q.lastDayIdx >= Math.max(1, Math.floor(next.minGapDays * 0.5));
          });
          if (candidates.length === 0) {
            candidates = distinct;
          }
        }
      } else {
        // No other distinct topics are eligible; allow repeating only if no other topics remain
        // and we're close to running out of days (prevents cramming 1 topic 4x on Day 0).
        const remainingDays = horizonDays - dayIdx;
        const urgentRepeat = pending.filter((q) => q.sessions.length - q.cursor >= remainingDays);
        if (urgentRepeat.length === 0) {
          break;
        }
        candidates = urgentRepeat;
      }

      let bestQueue: TopicPlanQueue | null = null;
      let bestScore = -Infinity;

      for (const q of candidates) {
        const session = q.sessions[q.cursor];
        const score = scoreCandidate(session, q, dayIdx, horizonDays, prevKind);
        const tieBreak =
          score === bestScore &&
          bestQueue !== null &&
          q.topicId.localeCompare(bestQueue.topicId) < 0;
        if (score > bestScore || tieBreak) {
          bestScore = score;
          bestQueue = q;
        }
      }

      if (!bestQueue) {
        break;
      }

      const chosen = bestQueue.sessions[bestQueue.cursor];
      const baseId = `slot-${dateStr}-${slotIdx}-${chosen.topicId}-${chosen.label.toLowerCase()}`;
      let slotId = baseId;
      let suffix = 1;
      while (usedIds.has(slotId)) {
        slotId = `${baseId}-${suffix}`;
        suffix += 1;
      }
      usedIds.add(slotId);

      generated.push({
        id: slotId,
        date: dateStr,
        topicId: chosen.topicId,
        paperId: chosen.paperId,
        group: chosen.group,
        type: chosen.type,
        label: chosen.label,
        durationMins: safeSlotMinutes,
        done: false,
        doneAt: null,
      });

      bestQueue.cursor += 1;
      bestQueue.lastDayIdx = dayIdx;
      scheduledToday.add(chosen.topicId);
      prevKind = chosen.paperKind;
    }
  }

  return [...preservedDone, ...generated].sort((a, b) => {
    const dateCmp = a.date.localeCompare(b.date);
    if (dateCmp !== 0) return dateCmp;
    if (a.done !== b.done) return a.done ? -1 : 1;
    return a.id.localeCompare(b.id);
  });
}

/**
 * Returns a human-readable session type label for a timetable slot.
 */
export function getSlotTypeLabel(slot: TimetableSlot): string {
  if (slot.type === 'first_study') {
    return 'First Study';
  }
  if (slot.type === 'pyq_drill') {
    return 'PYQ Drill';
  }
  const match = /^R(\d+)$/i.exec(slot.label.trim());
  if (match) {
    return `Revision ${match[1]}`;
  }
  if (slot.label.trim().toLowerCase() === 'polish') {
    return 'Polish Revision';
  }
  return 'Revision';
}

/**
 * Summarizes daily, weekly, overall adherence, and practical vs theory balance.
 */
export function computeScheduleStats(
  slots: TimetableSlot[],
  todayStr: string
): ScheduleStats {
  const weekEndStr = addDays(todayStr, 6);
  const paperKindMap = buildPaperKindMap();

  let todayDone = 0;
  let todayTotal = 0;
  let weekDone = 0;
  let weekTotal = 0;
  let totalDone = 0;
  let dueTotal = 0;
  let dueDone = 0;
  let practicalMins = 0;
  let theoryMins = 0;

  for (const slot of slots) {
    if (slot.done) {
      totalDone += 1;
    }
    if (slot.date === todayStr) {
      todayTotal += 1;
      if (slot.done) todayDone += 1;
    }
    if (slot.date >= todayStr && slot.date <= weekEndStr) {
      weekTotal += 1;
      if (slot.done) weekDone += 1;
    }
    if (slot.date <= todayStr || slot.done) {
      dueTotal += 1;
      if (slot.done) dueDone += 1;
    }

    const mins = Number.isFinite(slot.durationMins) && slot.durationMins > 0 ? slot.durationMins : 60;
    const kind = paperKindMap.get(slot.paperId) ?? 'mixed';
    if (kind === 'practical') {
      practicalMins += mins;
    } else if (kind === 'theory') {
      theoryMins += mins;
    } else {
      practicalMins += mins * 0.5;
      theoryMins += mins * 0.5;
    }
  }

  const adherencePct = dueTotal > 0 ? Math.min(100, Math.round((dueDone / dueTotal) * 100)) : 0;
  const totalKindMins = practicalMins + theoryMins;
  const practicalPct = totalKindMins > 0 ? Math.round((practicalMins / totalKindMins) * 100) : 0;
  const theoryPct = totalKindMins > 0 ? 100 - practicalPct : 0;

  return {
    todayDone,
    todayTotal,
    weekDone,
    weekTotal,
    totalDone,
    totalSlots: slots.length,
    adherencePct,
    practicalPct,
    theoryPct,
  };
}
