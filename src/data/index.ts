import type { ConfidenceScore, ExamLevel, PaperMeta, Topic } from '../types/study';
import { ATTEMPT_LABELS, UPCOMING_ATTEMPTS } from './attempts';
import { CA_FINAL_TOPICS } from './ca-final';
import { CA_INTER_TOPICS } from './ca-inter';
import { PAPER_ACCENT_COLORS, PAPERS } from './papers';

export { ATTEMPT_LABELS, UPCOMING_ATTEMPTS, PAPER_ACCENT_COLORS, PAPERS };

const PRESET_TOPICS: Record<ExamLevel, Topic[]> = {
  ca_inter: CA_INTER_TOPICS,
  ca_final: CA_FINAL_TOPICS,
};

function cloneTopic(topic: Topic): Topic {
  return {
    ...topic,
    last10Marks: [...topic.last10Marks],
  };
}

export function getPaperById(exam: ExamLevel, paperId: string): PaperMeta | undefined {
  return PAPERS[exam].find((paper) => paper.id === paperId);
}

export function createPresetTopics(exam: ExamLevel): Topic[] {
  return PRESET_TOPICS[exam].map(cloneTopic);
}

/**
 * Flagship high-weightage chapters intentionally kept untouched in sample data
 * so the priority gap radar & "+X%" jump badges immediately shine.
 */
const SAMPLE_BLINDSPOT_IDS = new Set<string>([
  'inter-p1-as-c10',
  'inter-p1-compan-c15',
  'inter-p2-otherl-c15',
  'inter-p2-llp-c12',
  'inter-p3-gst-c8',
  'inter-p3-gst-c3',
  'inter-p4-costin-c14',
  'inter-p4-costin-c13',
  'inter-p5-standa-c3',
  'inter-p5-report-c8',
  'inter-p6-sm-c4',
  'inter-p6-fm-c9',
  'final-p1-groupf-c12',
  'final-p1-indas-c5',
  'final-p2-deriva-c9',
  'final-p2-restru-c14',
  'final-p3-standa-c1',
  'final-p3-specia-c13',
  'final-p4-intlt-c22',
  'final-p4-intlt-c21',
  'final-p5-custom-c4',
  'final-p5-gst-c6',
  'final-p6-casecl-c3',
]);

const SAMPLE_DATES = [
  '2026-12-27',
  '2026-12-26',
  '2026-12-25',
  '2026-12-24',
  '2026-12-22',
  '2026-12-20',
  '2026-12-18',
  '2026-12-15',
] as const;

export function createSampleTopics(exam: ExamLevel): Topic[] {
  return PRESET_TOPICS[exam].map((topic, idx) => {
    const cloned = cloneTopic(topic);
    if (SAMPLE_BLINDSPOT_IDS.has(cloned.id)) {
      return cloned;
    }

    const bucket = (idx * 7 + cloned.chapterNo * 3 + (cloned.unitNo ?? 0)) % 13;
    if (bucket >= 5) {
      return cloned;
    }

    const isFullyCompliant = bucket === 0 || bucket === 1;
    const timesStudied = isFullyCompliant
      ? cloned.targetPasses
      : Math.max(1, Math.min(cloned.targetPasses - 1, bucket));
    const confidence: ConfidenceScore = isFullyCompliant
      ? bucket === 0
        ? 5
        : 4
      : bucket === 2
        ? 4
        : bucket === 3
          ? 3
          : 2;

    return {
      ...cloned,
      timesStudied,
      confidence,
      lastStudied: SAMPLE_DATES[idx % SAMPLE_DATES.length],
    };
  });
}
