import type { Topic } from '@/types/study';

/** "Ch 4", "Ch 3.2" (unit of a split chapter). */
export function formatChapterRef(topic: Pick<Topic, 'chapterNo' | 'unitNo'>): string {
  const n = Number.isFinite(topic.chapterNo) && topic.chapterNo > 0 ? topic.chapterNo : null;
  if (n === null) return '';
  return topic.unitNo ? `Ch ${n}.${topic.unitNo}` : `Ch ${n}`;
}

/** Compact tile label for the chapter compliance map: "4" or "3.2". */
export function formatChapterTile(topic: Pick<Topic, 'chapterNo' | 'unitNo'>): string {
  const n = Number.isFinite(topic.chapterNo) && topic.chapterNo > 0 ? topic.chapterNo : null;
  if (n === null) return '·';
  return topic.unitNo ? `${n}.${topic.unitNo}` : String(n);
}

/** Stable official-order comparator: module groups keep first-seen order, then chapter, then unit. */
export function compareChapterOrder(
  a: Pick<Topic, 'chapterNo' | 'unitNo' | 'module'>,
  b: Pick<Topic, 'chapterNo' | 'unitNo' | 'module'>,
  moduleOrder: ReadonlyMap<string, number>
): number {
  const ma = moduleOrder.get(a.module) ?? 0;
  const mb = moduleOrder.get(b.module) ?? 0;
  if (ma !== mb) return ma - mb;
  if (a.chapterNo !== b.chapterNo) return a.chapterNo - b.chapterNo;
  return (a.unitNo ?? 0) - (b.unitNo ?? 0);
}

export type ChapterStatus = 'untouched' | 'started' | 'compliant';

/**
 * Chapter compliance: a chapter is compliant once it has reached its target number of passes
 * and, if the user rated it, confidence is at least 3/5.
 */
export function chapterStatus(
  topic: Pick<Topic, 'timesStudied' | 'targetPasses' | 'confidence'>
): ChapterStatus {
  if (topic.timesStudied <= 0) return 'untouched';
  const target = Math.max(1, topic.targetPasses);
  const confidenceOk = topic.confidence === null || topic.confidence >= 3;
  return topic.timesStudied >= target && confidenceOk ? 'compliant' : 'started';
}
