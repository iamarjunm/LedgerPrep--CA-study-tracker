import type { ExamLevel } from '../types/study';

/**
 * Chronologically ordered last 10 attempt labels (index 0 oldest -> index 9 latest).
 * Historical breakdowns prior to the May '24 New Scheme rollout are calibrated
 * equivalents mapped onto New Scheme paper/chapter boundaries.
 */
export const ATTEMPT_LABELS: Record<ExamLevel, string[]> = {
  ca_inter: [
    "May '23",
    "Nov '23",
    "May '24",
    "Sep '24",
    "Jan '25",
    "May '25",
    "Sep '25",
    "Jan '26",
    "May '26",
    "Sep '26",
  ],
  ca_final: [
    "Nov '22",
    "May '23",
    "Nov '23",
    "May '24",
    "Nov '24",
    "May '25",
    "Sep '25",
    "Jan '26",
    "May '26",
    "Nov '26",
  ],
};

export interface UpcomingAttempt {
  label: string;
  examDate: string; // earliest exam date (local YYYY-MM-DD)
  groupDates: { G1: string; G2: string };
  paperDates: Record<string, string>;
}

export const UPCOMING_ATTEMPTS: Record<ExamLevel, UpcomingAttempt[]> = {
  ca_inter: [
    {
      label: "Jan '27",
      examDate: '2027-01-06',
      groupDates: { G1: '2027-01-06', G2: '2027-01-13' },
      paperDates: {
        'inter-p1': '2027-01-06',
        'inter-p2': '2027-01-08',
        'inter-p3': '2027-01-10',
        'inter-p4': '2027-01-13',
        'inter-p5': '2027-01-15',
        'inter-p6': '2027-01-17',
      },
    },
    {
      label: "May '27",
      examDate: '2027-05-03',
      groupDates: { G1: '2027-05-03', G2: '2027-05-11' },
      paperDates: {
        'inter-p1': '2027-05-03',
        'inter-p2': '2027-05-05',
        'inter-p3': '2027-05-07',
        'inter-p4': '2027-05-11',
        'inter-p5': '2027-05-13',
        'inter-p6': '2027-05-15',
      },
    },
    {
      label: "Sep '27",
      examDate: '2027-09-02',
      groupDates: { G1: '2027-09-02', G2: '2027-09-09' },
      paperDates: {
        'inter-p1': '2027-09-02',
        'inter-p2': '2027-09-04',
        'inter-p3': '2027-09-06',
        'inter-p4': '2027-09-09',
        'inter-p5': '2027-09-11',
        'inter-p6': '2027-09-13',
      },
    },
  ],
  ca_final: [
    {
      label: "May '27",
      examDate: '2027-05-02',
      groupDates: { G1: '2027-05-02', G2: '2027-05-10' },
      paperDates: {
        'final-p1': '2027-05-02',
        'final-p2': '2027-05-04',
        'final-p3': '2027-05-06',
        'final-p4': '2027-05-10',
        'final-p5': '2027-05-12',
        'final-p6': '2027-05-14',
      },
    },
    {
      label: "Nov '27",
      examDate: '2027-11-01',
      groupDates: { G1: '2027-11-01', G2: '2027-11-09' },
      paperDates: {
        'final-p1': '2027-11-01',
        'final-p2': '2027-11-03',
        'final-p3': '2027-11-05',
        'final-p4': '2027-11-09',
        'final-p5': '2027-11-11',
        'final-p6': '2027-11-13',
      },
    },
  ],
};
