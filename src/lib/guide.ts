import type {
  AppTab,
  OverallMetrics,
  StudySettings,
  TimetableSlot,
  TopicMetrics,
} from '@/types/study';
import { diffDays } from '@/lib/dates';
import { formatPct, formatSignedPct } from '@/lib/scoring';

export interface GuideCard {
  label: string;
  value: string;
  sublabel?: string;
  tone?: 'brand' | 'amber' | 'rust' | 'neutral';
  action?: {
    label: string;
    kind: 'open_topic' | 'study_topic' | 'open_paper' | 'navigate';
    target: string;
  };
}

export interface GuideAnswer {
  id: string;
  query: string;
  headline: string;
  cards: GuideCard[];
  quickFollowUps?: string[];
}

export const QUICK_GUIDE_PROMPTS: { id: string; label: string; query: string }[] = [
  { id: 'next', label: 'What next?', query: 'What should I study next?' },
  { id: 'compliance', label: 'Compliance', query: 'Show chapter compliance' },
  { id: 'weak', label: 'Weak spots', query: 'Show my weak Tier A topics' },
  { id: 'today', label: 'Today', query: "What's on my plan today?" },
  { id: 'ready', label: 'Am I ready?', query: 'Am I ready for the exam?' },
];

export function buildGuideAnswer(
  rawQuery: string,
  overall: OverallMetrics,
  settings: StudySettings,
  timetable: TimetableSlot[],
  todayStr: string
): GuideAnswer {
  const q = rawQuery.trim().toLowerCase();
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const daysLeft = Math.max(0, diffDays(todayStr, settings.examDate));

  // Paper-specific lookup (e.g. "p1", "p3", "tax", "audit", "law", "cost", "fm", "sm", "fr", "afm", "dt", "idt", "ibs", "accounts")
  const matchedPaper = overall.papers.find((pm) => {
    const code = pm.paper.code.toLowerCase();
    const short = pm.paper.shortName.toLowerCase();
    const full = pm.paper.name.toLowerCase();
    if (new RegExp(`\\b${code}\\b`).test(q)) return true;
    if (q.includes('tax') && (full.includes('tax') || short.includes('tax'))) return true;
    if (q.includes('law') && full.includes('law')) return true;
    if (q.includes('audit') && full.includes('audit')) return true;
    if (q.includes('cost') && full.includes('cost')) return true;
    if (q.includes('fm') && short.includes('fm')) return true;
    if (q.includes('sm') && short.includes('sm')) return true;
    if (q.includes('acc') && full.includes('account')) return true;
    if (q.includes('gst') && full.includes('gst')) return true;
    if (q.includes('fr') && code === 'p1' && settings.exam === 'ca_final') return true;
    if (q.includes('afm') && short.includes('afm')) return true;
    if (q.includes('dt') && short.includes('dt')) return true;
    if (q.includes('idt') && short.includes('idt')) return true;
    if (q.includes('ibs') && short.includes('ibs')) return true;
    return false;
  });

  if (matchedPaper) {
    const topWeak = [...matchedPaper.topics]
      .sort((a, b) => b.priorityScore - a.priorityScore)
      .slice(0, 3);
    return {
      id,
      query: rawQuery,
      headline: `${matchedPaper.paper.code} · ${matchedPaper.paper.shortName} is at ${formatPct(matchedPaper.readinessPct)}`,
      cards: topWeak.map((tm) => ({
        label: tm.topic.shortName,
        value: formatSignedPct(tm.nextPassDeltaPct),
        sublabel: `${tm.topic.abcTier} · ${tm.topic.timesStudied}× · ${tm.frequency}/10 att`,
        tone: tm.topic.abcTier === 'A' ? 'rust' : tm.topic.abcTier === 'B' ? 'amber' : 'neutral',
        action: {
          label: 'Open',
          kind: 'open_topic',
          target: tm.topic.id,
        },
      })),
      quickFollowUps: ['What next?', 'Weak spots'],
    };
  }

  // Chapter-wise compliance summary
  if (q.includes('complian') || q.includes('chapter')) {
    return {
      id,
      query: rawQuery,
      headline: `Chapter compliance: ${overall.chapterCompliant}/${overall.chapterTotal} (${formatPct(overall.compliancePct)})`,
      cards: overall.papers.map((pm) => ({
        label: `${pm.paper.code} · ${pm.paper.shortName}`,
        value: `${pm.chapterCompliant}/${pm.chapterTotal}`,
        sublabel: `${pm.chapterTouched} started · ${formatPct(pm.compliancePct)} compliant`,
        tone: pm.compliancePct >= 70 ? 'brand' : pm.compliancePct >= 30 ? 'amber' : 'neutral',
        action: { label: 'Open', kind: 'open_paper', target: pm.paper.id },
      })),
      quickFollowUps: ['What next?', 'Weak spots'],
    };
  }

  // How scoring / percentage works
  if (q.includes('score') || q.includes('calc') || q.includes('math') || q.includes('how') || q.includes('%') || q.includes('confidence')) {
    return {
      id,
      query: rawQuery,
      headline:
        settings.trackingMode === 'confidence'
          ? 'Mode: PYQ × Passes × Confidence'
          : 'Mode: Pure PYQ × Passes',
      cards: [
        {
          label: '1st → 4th Pass',
          value: '55% → 100%',
          sublabel: '0× = 0 · 1× = 55 · 2× = 78 · 3× = 92 · 4× = 100',
          tone: 'brand',
        },
        {
          label: 'Confidence Scale',
          value: '0.55× → 1.0×',
          sublabel:
            settings.trackingMode === 'confidence'
              ? 'Active · 1/5 dims mastery, 5/5 unlocks full credit'
              : 'Paused · toggle Conf + PYQ in header anytime',
          tone: 'amber',
        },
        {
          label: 'Weight Share',
          value: `${formatPct(overall.completionPct)} vs ${formatPct(overall.confidenceReadinessPct)}`,
          sublabel: 'Pure PYQ coverage vs Confidence-weighted score',
          tone: 'neutral',
        },
      ],
      quickFollowUps: ['What next?', 'Weak spots'],
    };
  }

  // Today's timetable / when to study
  if (q.includes('today') || q.includes('plan') || q.includes('schedule') || q.includes('when') || q.includes('timetable')) {
    const todaySlots = timetable.filter((s) => s.date === todayStr);
    const pending = todaySlots.filter((s) => !s.done);
    const topicMap = buildTopicMetricMap(overall);

    if (todaySlots.length === 0) {
      return {
        id,
        query: rawQuery,
        headline: 'No slots scheduled today.',
        cards: [
          {
            label: 'Fix',
            value: 'Rebuild Plan',
            sublabel: `${settings.dailyHours}h/day · ${settings.slotMinutes}m blocks`,
            tone: 'amber',
            action: { label: 'Open Plan', kind: 'navigate', target: 'plan' },
          },
        ],
        quickFollowUps: ['What next?', 'Am I ready?'],
      };
    }

    return {
      id,
      query: rawQuery,
      headline: `${todaySlots.length - pending.length}/${todaySlots.length} blocks done today.`,
      cards: (pending.length > 0 ? pending : todaySlots).slice(0, 3).map((s) => {
        const tm = topicMap.get(s.topicId);
        return {
          label: tm?.topic.shortName ?? s.label,
          value: s.done ? 'Done' : tm ? formatSignedPct(tm.nextPassDeltaPct) : s.label,
          sublabel: `${s.label} · ${s.durationMins}m · ${tm?.paperCode ?? ''}`,
          tone: s.done ? 'brand' : 'neutral',
          action: { label: 'Plan', kind: 'navigate', target: 'plan' },
        };
      }),
      quickFollowUps: ['Weak spots', 'Am I ready?'],
    };
  }

  // Readiness / exam countdown / groups
  if (q.includes('ready') || q.includes('exam') || q.includes('day') || q.includes('group') || q.includes('g1') || q.includes('g2') || q.includes('pass')) {
    const g1 = overall.papers.filter((p) => p.paper.group === 'G1');
    const g2 = overall.papers.filter((p) => p.paper.group === 'G2');
    const avg = (arr: typeof g1) =>
      arr.length ? arr.reduce((sum, p) => sum + p.readinessPct, 0) / arr.length : 0;
    const remaining = Math.max(0, 100 - overall.readinessPct);
    const pacePerDay = daysLeft > 0 ? remaining / daysLeft : remaining;

    const cards: GuideCard[] = [
      {
        label: `${settings.targetAttemptLabel} Countdown`,
        value: `${daysLeft}d left`,
        sublabel: `Need ${formatPct(pacePerDay, 1)}/day to hit 100%`,
        tone: daysLeft < 45 && overall.readinessPct < 60 ? 'rust' : 'brand',
      },
    ];
    if (g1.length > 0) {
      cards.push({
        label: 'Group I Readiness',
        value: formatPct(avg(g1)),
        sublabel: `${g1.reduce((a, b) => a + b.tierADone, 0)}/${g1.reduce((a, b) => a + b.tierATotal, 0)} Tier A done`,
        tone: avg(g1) >= 60 ? 'brand' : 'amber',
      });
    }
    if (g2.length > 0) {
      cards.push({
        label: 'Group II Readiness',
        value: formatPct(avg(g2)),
        sublabel: `${g2.reduce((a, b) => a + b.tierADone, 0)}/${g2.reduce((a, b) => a + b.tierATotal, 0)} Tier A done`,
        tone: avg(g2) >= 60 ? 'brand' : 'amber',
      });
    }
    return {
      id,
      query: rawQuery,
      headline: `Overall readiness: ${formatPct(overall.readinessPct)} · Tier A ${overall.tierADone}/${overall.tierATotal}`,
      cards,
      quickFollowUps: ['Weak spots', 'What next?'],
    };
  }

  // Weak spots / blindspots / important
  if (q.includes('weak') || q.includes('blind') || q.includes('miss') || q.includes('imp') || q.includes('risk') || q.includes('low')) {
    const spots = overall.blindspots.slice(0, 3);
    if (spots.length === 0) {
      return {
        id,
        query: rawQuery,
        headline: 'Zero Tier A blindspots right now.',
        cards: [
          {
            label: 'Nice',
            value: `${overall.tierADone}/${overall.tierATotal} A-Tier`,
            sublabel: 'Push revisions to lock 4/5+ confidence',
            tone: 'brand',
            action: { label: 'Papers', kind: 'navigate', target: 'papers' },
          },
        ],
      };
    }
    return {
      id,
      query: rawQuery,
      headline: `Top ${spots.length} high-weight gaps:`,
      cards: spots.map((tm) => ({
        label: tm.topic.shortName,
        value: formatSignedPct(tm.nextPassDeltaPct),
        sublabel: `${tm.frequency}/10 att · ${tm.topic.timesStudied}×${tm.topic.confidence ? ` · conf ${tm.topic.confidence}/5` : ''}`,
        tone: 'rust',
        action: { label: '+1 Pass', kind: 'study_topic', target: tm.topic.id },
      })),
      quickFollowUps: ['Today', 'Am I ready?'],
    };
  }

  // Default: Next best ROI action
  const next = overall.nextBestAction;
  if (!next) {
    return {
      id,
      query: rawQuery,
      headline: 'Upload syllabus or pick a group to start.',
      cards: [
        {
          label: 'Data Hub',
          value: 'CSV / JSON',
          sublabel: 'Import custom 10-attempt weights',
          tone: 'neutral',
          action: { label: 'Open Data', kind: 'navigate', target: 'data' },
        },
      ],
    };
  }

  const nextPaper = overall.papers.find((p) => p.paper.id === next.topic.paperId)?.paper;
  return {
    id,
    query: rawQuery,
    headline: `Highest ROI right now: ${next.topic.shortName}`,
    cards: [
      {
        label: `${nextPaper?.code ?? ''} · ${next.topic.shortName}`,
        value: formatSignedPct(next.nextPassDeltaPct),
        sublabel: `Tier ${next.topic.abcTier} · ${next.frequency}/10 att · ${next.topic.avgMarks}m avg`,
        tone: 'brand',
        action: { label: 'Log +1', kind: 'study_topic', target: next.topic.id },
      },
      {
        label: 'Status',
        value: `${next.topic.timesStudied}/${next.topic.targetPasses} passes`,
        sublabel: next.topic.confidence
          ? `Confidence ${next.topic.confidence}/5`
          : 'Unrated confidence',
        tone: next.topic.confidence !== null && next.topic.confidence <= 2 ? 'amber' : 'neutral',
        action: { label: 'Details', kind: 'open_topic', target: next.topic.id },
      },
    ],
    quickFollowUps: ['Weak spots', 'Today', 'Am I ready?'],
  };
}

function buildTopicMetricMap(overall: OverallMetrics): Map<string, TopicMetrics & { paperCode: string }> {
  const map = new Map<string, TopicMetrics & { paperCode: string }>();
  for (const pm of overall.papers) {
    for (const tm of pm.topics) {
      map.set(tm.topic.id, { ...tm, paperCode: pm.paper.code });
    }
  }
  return map;
}

export type GuideNavigateTarget = AppTab;
