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

interface SampleProgress {
  timesStudied: number;
  confidence: ConfidenceScore;
  lastStudied: string;
}

/**
 * Curated partial-progress maps (~38% studied, late Dec 2026 dates).
 * Deliberately leaves flagship Tier A chapters untouched (e.g., Consolidation,
 * ITC, FEMA, Marginal Cost, SA 315/330, SM Choices, Ind AS 103, Derivatives,
 * Quality Control, DTAA, Customs Val.) to showcase the Blindspot Radar.
 */
const SAMPLE_PROGRESS: Record<ExamLevel, Record<string, SampleProgress>> = {
  ca_inter: {
    // P1 Adv. A/c (5/12 studied — leaves Consolidation & Branch untouched!)
    'inter-p1-as-assets': { timesStudied: 3, confidence: 4, lastStudied: '2026-12-26' },
    'inter-p1-amalg': { timesStudied: 2, confidence: 3, lastStudied: '2026-12-22' },
    'inter-p1-as-rev': { timesStudied: 1, confidence: 2, lastStudied: '2026-12-18' },
    'inter-p1-fs': { timesStudied: 3, confidence: 5, lastStudied: '2026-12-24' },
    'inter-p1-buyback': { timesStudied: 2, confidence: 4, lastStudied: '2026-12-15' },

    // P2 Corp. Law (5/13 studied — leaves FEMA & LLP untouched!)
    'inter-p2-mgmt': { timesStudied: 4, confidence: 5, lastStudied: '2026-12-27' },
    'inter-p2-accounts': { timesStudied: 2, confidence: 4, lastStudied: '2026-12-23' },
    'inter-p2-audit': { timesStudied: 1, confidence: 2, lastStudied: '2026-12-19' },
    'inter-p2-share-cap': { timesStudied: 2, confidence: 3, lastStudied: '2026-12-17' },
    'inter-p2-incorp': { timesStudied: 2, confidence: 4, lastStudied: '2026-12-14' },

    // P3 Taxation (5/14 studied — leaves ITC & Supply/RCM untouched!)
    'inter-p3-pgbp': { timesStudied: 2, confidence: 3, lastStudied: '2026-12-26' },
    'inter-p3-sal': { timesStudied: 4, confidence: 5, lastStudied: '2026-12-25' },
    'inter-p3-cg': { timesStudied: 1, confidence: 2, lastStudied: '2026-12-20' },
    'inter-p3-ded': { timesStudied: 2, confidence: 4, lastStudied: '2026-12-16' },
    'inter-p3-hp': { timesStudied: 3, confidence: 4, lastStudied: '2026-12-13' },

    // P4 Costing (5/13 studied — leaves Marginal & Standard untouched!)
    'inter-p4-process': { timesStudied: 3, confidence: 4, lastStudied: '2026-12-25' },
    'inter-p4-overhead': { timesStudied: 2, confidence: 3, lastStudied: '2026-12-21' },
    'inter-p4-abc': { timesStudied: 3, confidence: 5, lastStudied: '2026-12-24' },
    'inter-p4-material': { timesStudied: 2, confidence: 4, lastStudied: '2026-12-18' },
    'inter-p4-cost-sheet': { timesStudied: 2, confidence: 4, lastStudied: '2026-12-12' },

    // P5 Audit (4/11 studied — leaves SA 315/330 & Audit Report untouched!)
    'inter-p5-evidence': { timesStudied: 2, confidence: 3, lastStudied: '2026-12-26' },
    'inter-p5-banks': { timesStudied: 1, confidence: 2, lastStudied: '2026-12-19' },
    'inter-p5-strategy': { timesStudied: 2, confidence: 4, lastStudied: '2026-12-15' },
    'inter-p5-doc': { timesStudied: 3, confidence: 5, lastStudied: '2026-12-22' },

    // P6 FM & SM (5/13 studied — leaves SM Choices & Working Capital untouched!)
    'inter-p6-sm-ext': { timesStudied: 3, confidence: 4, lastStudied: '2026-12-27' },
    'inter-p6-capbud': { timesStudied: 2, confidence: 3, lastStudied: '2026-12-23' },
    'inter-p6-coc': { timesStudied: 4, confidence: 5, lastStudied: '2026-12-26' },
    'inter-p6-ratio': { timesStudied: 2, confidence: 4, lastStudied: '2026-12-20' },
    'inter-p6-lev': { timesStudied: 2, confidence: 4, lastStudied: '2026-12-14' },
  },
  ca_final: {
    // P1 FR (4/11 studied — leaves Ind AS 103 & Ind AS 115 untouched!)
    'final-p1-consol': { timesStudied: 2, confidence: 3, lastStudied: '2026-12-26' },
    'final-p1-fin-inst': { timesStudied: 1, confidence: 2, lastStudied: '2026-12-20' },
    'final-p1-asset-as': { timesStudied: 3, confidence: 4, lastStudied: '2026-12-23' },
    'final-p1-indas102': { timesStudied: 2, confidence: 4, lastStudied: '2026-12-15' },

    // P2 AFM (4/11 studied — leaves Derivatives & M&A untouched!)
    'final-p2-forex': { timesStudied: 3, confidence: 4, lastStudied: '2026-12-27' },
    'final-p2-port': { timesStudied: 2, confidence: 3, lastStudied: '2026-12-22' },
    'final-p2-sec': { timesStudied: 4, confidence: 5, lastStudied: '2026-12-25' },
    'final-p2-mf': { timesStudied: 2, confidence: 4, lastStudied: '2026-12-16' },

    // P3 Audit (4/10 studied — leaves Quality Control & Group Audits untouched!)
    'final-p3-ethics': { timesStudied: 4, confidence: 5, lastStudied: '2026-12-26' },
    'final-p3-sa-core': { timesStudied: 2, confidence: 3, lastStudied: '2026-12-21' },
    'final-p3-report': { timesStudied: 2, confidence: 4, lastStudied: '2026-12-18' },
    'final-p3-esg': { timesStudied: 1, confidence: 2, lastStudied: '2026-12-14' },

    // P4 DT (4/11 studied — leaves DTAA & NR Taxation untouched!)
    'final-p4-pgbp': { timesStudied: 2, confidence: 3, lastStudied: '2026-12-27' },
    'final-p4-tp': { timesStudied: 3, confidence: 4, lastStudied: '2026-12-24' },
    'final-p4-trusts': { timesStudied: 2, confidence: 4, lastStudied: '2026-12-17' },
    'final-p4-appeals': { timesStudied: 1, confidence: 3, lastStudied: '2026-12-13' },

    // P5 IDT (4/11 studied — leaves Customs Val. & Valuation untouched!)
    'final-p5-itc': { timesStudied: 3, confidence: 4, lastStudied: '2026-12-25' },
    'final-p5-pos': { timesStudied: 2, confidence: 3, lastStudied: '2026-12-21' },
    'final-p5-refunds': { timesStudied: 2, confidence: 4, lastStudied: '2026-12-19' },
    'final-p5-reg-ret': { timesStudied: 2, confidence: 4, lastStudied: '2026-12-12' },

    // P6 IBS (3/8 studied — leaves AFM+M&A untouched!)
    'final-p6-fr-audit': { timesStudied: 2, confidence: 3, lastStudied: '2026-12-26' },
    'final-p6-dt-idt': { timesStudied: 1, confidence: 2, lastStudied: '2026-12-20' },
    'final-p6-law-ibc': { timesStudied: 2, confidence: 4, lastStudied: '2026-12-18' },
  },
};

export function createSampleTopics(exam: ExamLevel): Topic[] {
  const progressMap = SAMPLE_PROGRESS[exam];
  return PRESET_TOPICS[exam].map((topic) => {
    const cloned = cloneTopic(topic);
    const sample = progressMap[topic.id];
    if (!sample) return cloned;
    return {
      ...cloned,
      timesStudied: sample.timesStudied,
      confidence: sample.confidence,
      lastStudied: sample.lastStudied,
    };
  });
}
