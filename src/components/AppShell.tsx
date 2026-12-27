'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  Activity,
  BookOpen,
  CalendarClock,
  Database,
  SlidersHorizontal,
  X,
  Plus,
  Sparkles,
  Play,
  Pause,
  RotateCcw,
  MessageCircle,
} from 'lucide-react';
import type { CatMood } from '@/components/CatAvatar3D';
import { MisoGuidePanel } from '@/components/MisoGuidePanel';

const CatAvatar3D = dynamic(
  () => import('@/components/CatAvatar3D').then((m) => m.CatAvatar3D),
  { ssr: false }
);
import type {
  AbcTier,
  ActivityEvent,
  AppState,
  AppTab,
  ConfidenceScore,
  ExamLevel,
  GroupScope,
  SlotType,
  TimetableSlot,
  Topic,
} from '@/types/study';
import {
  ATTEMPT_LABELS,
  PAPERS,
  UPCOMING_ATTEMPTS,
  createPresetTopics,
  createSampleTopics,
} from '@/data';
import { toLocalDateStr, diffDays, addDays } from '@/lib/dates';
import {
  computeOverallMetrics,
  computePassDelta,
  formatPct,
  formatSignedPct,
} from '@/lib/scoring';
import { generateTimetable } from '@/lib/scheduler';
import { createInitialState, loadState, saveState } from '@/lib/storage';
import { ProgressRing, ThemePicker } from '@/components/ui/primitives';
import { OnboardingModal } from '@/components/OnboardingModal';
import { TopicDrawer } from '@/components/TopicDrawer';
import { PulseView } from '@/components/views/PulseView';
import { PapersView } from '@/components/views/PapersView';
import { PlanView, type QuickPlanAction } from '@/components/views/PlanView';
import { DataView } from '@/components/views/DataView';

interface ToastItem {
  id: string;
  label: string;
  delta?: number;
  tone: 'brand' | 'neutral' | 'rust';
}

const NAV_ITEMS: { id: AppTab; label: string; key: string; icon: typeof Activity }[] = [
  { id: 'pulse', label: 'Home', key: '1', icon: Activity },
  { id: 'papers', label: 'Syllabus', key: '2', icon: BookOpen },
  { id: 'plan', label: 'Timetable', key: '3', icon: CalendarClock },
  { id: 'data', label: 'Upload', key: '4', icon: Database },
];

const PET_QUIPS_HAPPY = [
  'Purr · keep pushing.',
  'Good focus today.',
  'Tier A next?',
  'Zero distractions.',
];

const PET_QUIPS_ANGRY = [
  'No pets until 1 pass.',
  'Bribe rejected. Open P1.',
  'Hiss. Study first.',
];

export function AppShell() {
  const [state, setState] = useState<AppState | null>(null);
  const [activeTab, setActiveTab] = useState<AppTab>('pulse');
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [openTopicId, setOpenTopicId] = useState<string | null>(null);
  const [addTopicPaperId, setAddTopicPaperId] = useState<string | null>(null);
  const [guideOpen, setGuideOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [todayStr, setTodayStr] = useState<string>('');
  const [celebrationSeq, setCelebrationSeq] = useState(0);
  const [celebrationText, setCelebrationText] = useState<string | null>(null);
  const [petReply, setPetReply] = useState<string | null>(null);
  const [petIndex, setPetIndex] = useState(0);
  const toastTimers = useRef<number[]>([]);
  const celebrationTimer = useRef<number | null>(null);
  const petTimer = useRef<number | null>(null);

  // Initial client hydration from localStorage
  useEffect(() => {
    const timers = toastTimers.current;
    const initTimer = window.setTimeout(() => {
      setTodayStr(toLocalDateStr());
      const saved = loadState();
      if (saved) {
        setState(saved);
        if (!saved.settings.onboardingCompleted) {
          setOnboardingOpen(true);
        }
      } else {
        const initial = createInitialState('ca_inter');
        setState(initial);
        setOnboardingOpen(true);
      }
    }, 0);

    return () => {
      window.clearTimeout(initTimer);
      for (const id of timers) {
        window.clearTimeout(id);
      }
      if (celebrationTimer.current !== null) {
        window.clearTimeout(celebrationTimer.current);
      }
      if (petTimer.current !== null) {
        window.clearTimeout(petTimer.current);
      }
    };
  }, []);

  // Persist changes
  useEffect(() => {
    if (!state) return;
    saveState(state);
  }, [state]);

  // Apply one of 5 distraction-free color themes cleanly
  const activeTheme = state?.settings.theme ?? null;
  useEffect(() => {
    if (!activeTheme) return;
    const root = document.documentElement;
    root.dataset.theme = activeTheme;
    root.classList.toggle('dark', activeTheme === 'graphite' || activeTheme === 'espresso');
  }, [activeTheme]);

  // Crisp 1-4 keyboard shortcuts to jump between views
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (onboardingOpen || openTopicId || addTopicPaperId) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === '?') {
        setGuideOpen((open) => !open);
        return;
      }
      const found = NAV_ITEMS.find((item) => item.key === e.key);
      if (found) setActiveTab(found.id);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onboardingOpen, openTopicId, addTopicPaperId]);

  const triggerCelebration = useCallback((label: string, deltaPct?: number) => {
    setCelebrationSeq((n) => n + 1);
    const prefix =
      deltaPct !== undefined && deltaPct >= 0.05
        ? `${formatSignedPct(deltaPct)} locked · `
        : '';
    setCelebrationText(`${prefix}${label}`);
    if (celebrationTimer.current !== null) {
      window.clearTimeout(celebrationTimer.current);
    }
    celebrationTimer.current = window.setTimeout(() => {
      setCelebrationText(null);
      celebrationTimer.current = null;
    }, 3500);
  }, []);

  const pushToast = useCallback(
    (label: string, delta?: number, tone: ToastItem['tone'] = 'brand') => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-2), { id, label, delta, tone }]);
      const timer = window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 2400);
      toastTimers.current.push(timer);
    },
    []
  );

  const activeTopics = useMemo(
    () => (state ? state.topics[state.settings.exam] : []),
    [state]
  );

  const activeTimetable = useMemo(
    () => (state ? state.timetable[state.settings.exam] : []),
    [state]
  );

  const overall = useMemo(() => {
    if (!state || !todayStr) return null;
    return computeOverallMetrics(
      state.topics[state.settings.exam],
      state.settings,
      state.activity,
      todayStr
    );
  }, [state, todayStr]);

  const openMetric = useMemo(() => {
    if (!overall || !openTopicId) return null;
    for (const pm of overall.papers) {
      const match = pm.topics.find((t) => t.topic.id === openTopicId);
      if (match) return match;
    }
    return null;
  }, [overall, openTopicId]);

  const updateSettings = useCallback(
    (patch: Partial<AppState['settings']>) => {
      setState((prev) => {
        if (!prev) return prev;
        const nextSettings = { ...prev.settings, ...patch };
        if (patch.exam && patch.exam !== prev.settings.exam) {
          const papers = PAPERS[patch.exam];
          nextSettings.selectedPaperId = papers[0]?.id ?? '';
          const upcoming =
            UPCOMING_ATTEMPTS[patch.exam].find((a) => a.label === "May '27") ??
            UPCOMING_ATTEMPTS[patch.exam][0];
          if (upcoming) {
            nextSettings.targetAttemptLabel = upcoming.label;
            nextSettings.examDate = upcoming.examDate;
            nextSettings.groupDates = { ...upcoming.groupDates };
            nextSettings.paperDates = { ...upcoming.paperDates };
          }
        }
        return { ...prev, settings: nextSettings };
      });
    },
    []
  );

  const appendActivity = useCallback(
    (
      prev: AppState,
      topic: Topic,
      deltaPct: number,
      action: ActivityEvent['action']
    ): ActivityEvent[] => {
      if (Math.abs(deltaPct) < 0.01) return prev.activity;
      const paper = PAPERS[prev.settings.exam].find((p) => p.id === topic.paperId);
      const entry: ActivityEvent = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        date: todayStr,
        timestamp: Date.now(),
        topicId: topic.id,
        topicName: topic.shortName,
        paperCode: paper?.code ?? 'P?',
        deltaPct,
        action,
      };
      return [entry, ...prev.activity].slice(0, 60);
    },
    [todayStr]
  );

  const handleUpdateTopic = useCallback(
    (topicId: string, patch: Partial<Topic>) => {
      let toastPayload: { label: string; delta?: number; celebrate: boolean } | null = null;
      setState((prev) => {
        if (!prev) return prev;
        const exam = prev.settings.exam;
        const list = prev.topics[exam];
        const target = list.find((t) => t.id === topicId);
        if (!target) return prev;

        const nextTimes =
          patch.timesStudied !== undefined
            ? Math.max(0, Math.min(12, patch.timesStudied))
            : target.timesStudied;
        const nextConf =
          patch.confidence !== undefined ? patch.confidence : target.confidence;

        const touchesProgress =
          patch.timesStudied !== undefined || patch.confidence !== undefined;
        const delta = touchesProgress
          ? computePassDelta(target, list, prev.settings, nextTimes, nextConf)
          : 0;

        const updated: Topic = {
          ...target,
          ...patch,
          timesStudied: nextTimes,
          confidence: nextConf,
          lastStudied:
            patch.timesStudied !== undefined && nextTimes > target.timesStudied
              ? todayStr
              : target.lastStudied,
        };

        const increasedStudy =
          patch.timesStudied !== undefined && nextTimes > target.timesStudied;
        const increasedConf =
          patch.confidence !== undefined &&
          nextConf !== null &&
          (target.confidence === null || nextConf > target.confidence);

        const action: ActivityEvent['action'] = increasedStudy
          ? target.timesStudied === 0
            ? 'study'
            : 'revise'
          : patch.confidence !== undefined
          ? 'confidence'
          : 'reset';

        if (Math.abs(delta) >= 0.05 || increasedStudy) {
          toastPayload = {
            label: updated.shortName,
            delta: Math.abs(delta) >= 0.05 ? delta : undefined,
            celebrate: increasedStudy || increasedConf,
          };
        }

        return {
          ...prev,
          topics: {
            ...prev.topics,
            [exam]: list.map((t) => (t.id === topicId ? updated : t)),
          },
          activity: touchesProgress
            ? appendActivity(prev, updated, delta, action)
            : prev.activity,
        };
      });
      if (toastPayload) {
        const tp = toastPayload as { label: string; delta?: number; celebrate: boolean };
        pushToast(
          tp.label,
          tp.delta,
          tp.delta === undefined || tp.delta >= 0 ? 'brand' : 'neutral'
        );
        if (tp.celebrate) {
          triggerCelebration(tp.label, tp.delta);
        }
      }
    },
    [appendActivity, pushToast, todayStr, triggerCelebration]
  );

  const handleStudyTopic = useCallback(
    (topicId: string) => {
      const target = activeTopics.find((t) => t.id === topicId);
      if (!target) return;
      handleUpdateTopic(topicId, {
        timesStudied: target.timesStudied + 1,
        lastStudied: todayStr,
      });
    },
    [activeTopics, handleUpdateTopic, todayStr]
  );

  const handleDeleteTopic = useCallback(
    (topicId: string) => {
      setState((prev) => {
        if (!prev) return prev;
        const exam = prev.settings.exam;
        const nextTopics = prev.topics[exam].filter((t) => t.id !== topicId);
        const nextSlots = prev.timetable[exam].filter((s) => s.topicId !== topicId);
        return {
          ...prev,
          topics: { ...prev.topics, [exam]: nextTopics },
          timetable: { ...prev.timetable, [exam]: nextSlots },
        };
      });
      setOpenTopicId((curr) => (curr === topicId ? null : curr));
      pushToast('Topic removed', undefined, 'neutral');
    },
    [pushToast]
  );

  const handleToggleSlot = useCallback(
    (slotId: string) => {
      let toastPayload: { label: string; delta?: number; celebrate: boolean } | null = null;
      setState((prev) => {
        if (!prev) return prev;
        const exam = prev.settings.exam;
        const slots = prev.timetable[exam];
        const slot = slots.find((s) => s.id === slotId);
        if (!slot) return prev;

        const nextDone = !slot.done;
        const list = prev.topics[exam];
        const topic = list.find((t) => t.id === slot.topicId);
        if (!topic) return prev;

        const nextTimes = nextDone
          ? topic.timesStudied + 1
          : Math.max(0, topic.timesStudied - 1);
        const delta = computePassDelta(
          topic,
          list,
          prev.settings,
          nextTimes,
          topic.confidence
        );

        const updatedTopic: Topic = {
          ...topic,
          timesStudied: nextTimes,
          lastStudied: nextDone ? todayStr : topic.lastStudied,
        };

        if (Math.abs(delta) >= 0.05 || nextDone) {
          toastPayload = {
            label: `${slot.label} · ${topic.shortName}`,
            delta: Math.abs(delta) >= 0.05 ? delta : undefined,
            celebrate: nextDone,
          };
        }

        return {
          ...prev,
          topics: {
            ...prev.topics,
            [exam]: list.map((t) => (t.id === topic.id ? updatedTopic : t)),
          },
          timetable: {
            ...prev.timetable,
            [exam]: slots.map((s) =>
              s.id === slotId
                ? { ...s, done: nextDone, doneAt: nextDone ? todayStr : null }
                : s
            ),
          },
          activity: appendActivity(
            prev,
            updatedTopic,
            delta,
            slot.type === 'first_study' ? 'study' : 'revise'
          ),
        };
      });
      if (toastPayload) {
        const tp = toastPayload as { label: string; delta?: number; celebrate: boolean };
        pushToast(
          tp.label,
          tp.delta,
          tp.delta === undefined || tp.delta >= 0 ? 'brand' : 'neutral'
        );
        if (tp.celebrate) {
          triggerCelebration(tp.label, tp.delta);
        }
      }
    },
    [appendActivity, pushToast, todayStr, triggerCelebration]
  );

  const handleRegenerate = useCallback(() => {
    setState((prev) => {
      if (!prev) return prev;
      const exam = prev.settings.exam;
      const nextSlots = generateTimetable(
        prev.topics[exam],
        prev.settings,
        prev.timetable[exam],
        true,
        todayStr
      );
      return {
        ...prev,
        timetable: { ...prev.timetable, [exam]: nextSlots },
      };
    });
    pushToast('Timetable rebuilt', undefined, 'brand');
  }, [pushToast, todayStr]);

  const handleAddSlot = useCallback(
    (payload: {
      date: string;
      topicId: string;
      type: SlotType;
      durationMins: number;
    }) => {
      setState((prev) => {
        if (!prev) return prev;
        const exam = prev.settings.exam;
        const topic = prev.topics[exam].find((t) => t.id === payload.topicId);
        if (!topic) return prev;
        const label =
          payload.type === 'first_study'
            ? 'Study'
            : payload.type === 'pyq_drill'
            ? 'PYQ'
            : `R${Math.max(1, topic.timesStudied)}`;
        const newSlot: TimetableSlot = {
          id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          date: payload.date,
          topicId: topic.id,
          paperId: topic.paperId,
          group: topic.group,
          type: payload.type,
          label,
          durationMins: payload.durationMins,
          done: false,
          doneAt: null,
          isOverride: true,
        };
        const nextSlots = [...prev.timetable[exam], newSlot].sort((a, b) =>
          a.date.localeCompare(b.date)
        );
        return {
          ...prev,
          timetable: { ...prev.timetable, [exam]: nextSlots },
        };
      });
      pushToast('Added to timetable', undefined, 'brand');
    },
    [pushToast]
  );

  const handleSwapSlot = useCallback(
    (slotId: string, newTopicId: string) => {
      let swappedName = '';
      setState((prev) => {
        if (!prev) return prev;
        const exam = prev.settings.exam;
        const newTopic = prev.topics[exam].find((t) => t.id === newTopicId);
        if (!newTopic) return prev;
        swappedName = newTopic.shortName;
        const nextSlots = prev.timetable[exam].map((slot) =>
          slot.id === slotId
            ? {
                ...slot,
                topicId: newTopic.id,
                paperId: newTopic.paperId,
                group: newTopic.group,
                isOverride: true,
                originalTopicId: slot.originalTopicId ?? slot.topicId,
              }
            : slot
        );
        return {
          ...prev,
          timetable: { ...prev.timetable, [exam]: nextSlots },
        };
      });
      if (swappedName) {
        pushToast(`Swapped to ${swappedName}`, undefined, 'brand');
      }
    },
    [pushToast]
  );

  const handleRemoveSlot = useCallback(
    (slotId: string) => {
      setState((prev) => {
        if (!prev) return prev;
        const exam = prev.settings.exam;
        return {
          ...prev,
          timetable: {
            ...prev.timetable,
            [exam]: prev.timetable[exam].filter((s) => s.id !== slotId),
          },
        };
      });
      pushToast('Slot removed', undefined, 'neutral');
    },
    [pushToast]
  );

  const handleQuickPlanAction = useCallback(
    (action: QuickPlanAction) => {
      let toastMsg = '';
      setState((prev) => {
        if (!prev) return prev;
        const exam = prev.settings.exam;
        if (action === 'clear_open') {
          toastMsg = 'Open slots cleared';
          return {
            ...prev,
            timetable: {
              ...prev.timetable,
              [exam]: prev.timetable[exam].filter((s) => s.done),
            },
          };
        }

        const metrics = computeOverallMetrics(
          prev.topics[exam],
          prev.settings,
          prev.activity,
          todayStr
        );
        const allRanked = metrics.papers
          .flatMap((pm) => pm.topics)
          .sort((a, b) => b.priorityScore - a.priorityScore);
        const paperKindMap = new Map(
          PAPERS[exam].map((p) => [p.id, p.kind])
        );

        const existingToday = prev.timetable[exam].filter(
          (s) => s.date === todayStr
        );
        const usedIds = new Set(existingToday.map((s) => s.topicId));
        const toAdd: TimetableSlot[] = [];

        const makeSlot = (topic: Topic): TimetableSlot => ({
          id: `auto-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          date: todayStr,
          topicId: topic.id,
          paperId: topic.paperId,
          group: topic.group,
          type: topic.timesStudied === 0 ? 'first_study' : 'revision',
          label: topic.timesStudied === 0 ? 'Study' : `R${topic.timesStudied}`,
          durationMins: prev.settings.slotMinutes,
          done: false,
          doneAt: null,
          isOverride: true,
        });

        if (action === 'fill_tier_a') {
          const picks = allRanked
            .filter((tm) => tm.topic.abcTier === 'A' && !usedIds.has(tm.topic.id))
            .slice(0, 2);
          for (const tm of picks) toAdd.push(makeSlot(tm.topic));
          toastMsg =
            toAdd.length > 0
              ? `Added ${toAdd.length} Must-Do topic${toAdd.length > 1 ? 's' : ''}`
              : 'Top Must-Do topics already scheduled';
        } else if (action === 'balanced_pair') {
          const prac = allRanked.find(
            (tm) =>
              !usedIds.has(tm.topic.id) &&
              paperKindMap.get(tm.topic.paperId) !== 'theory'
          );
          const theo = allRanked.find(
            (tm) =>
              !usedIds.has(tm.topic.id) &&
              tm.topic.id !== prac?.topic.id &&
              paperKindMap.get(tm.topic.paperId) !== 'practical'
          );
          if (prac) toAdd.push(makeSlot(prac.topic));
          if (theo) toAdd.push(makeSlot(theo.topic));
          toastMsg =
            toAdd.length > 0
              ? 'Added Practical + Theory pair'
              : 'Balanced pair already scheduled';
        } else if (action === 'fill_today') {
          const targetSlots = Math.max(
            1,
            Math.floor((prev.settings.dailyHours * 60) / prev.settings.slotMinutes)
          );
          const needed = Math.max(1, targetSlots - existingToday.length);
          const picks = allRanked
            .filter((tm) => !usedIds.has(tm.topic.id))
            .slice(0, needed);
          for (const tm of picks) toAdd.push(makeSlot(tm.topic));
          toastMsg =
            toAdd.length > 0
              ? `Auto-filled ${toAdd.length} block${toAdd.length > 1 ? 's' : ''} today`
              : 'Today is full';
        }

        if (toAdd.length === 0) return prev;
        return {
          ...prev,
          timetable: {
            ...prev.timetable,
            [exam]: [...prev.timetable[exam], ...toAdd].sort((a, b) =>
              a.date.localeCompare(b.date)
            ),
          },
        };
      });
      if (toastMsg) pushToast(toastMsg, undefined, 'brand');
    },
    [pushToast, todayStr]
  );

  const handleOnboardingComplete = useCallback(
    (payload: {
      settings: AppState['settings'];
      calibratedTopics: Topic[];
      useSampleData?: boolean;
    }) => {
      setState((prev) => {
        if (!prev) return prev;
        const exam = payload.settings.exam;
        const finalTopics = payload.useSampleData
          ? createSampleTopics(exam)
          : payload.calibratedTopics;
        const completedSettings: AppState['settings'] = {
          ...payload.settings,
          onboardingCompleted: true,
          selectedPaperId:
            PAPERS[exam].find((p) =>
              payload.settings.groupScope === 'both'
                ? true
                : p.group === payload.settings.groupScope
            )?.id ?? PAPERS[exam][0].id,
        };
        const nextTimetable = generateTimetable(
          finalTopics,
          completedSettings,
          [],
          false,
          todayStr
        );
        return {
          ...prev,
          settings: completedSettings,
          topics: { ...prev.topics, [exam]: finalTopics },
          timetable: { ...prev.timetable, [exam]: nextTimetable },
        };
      });
      setOnboardingOpen(false);
      setActiveTab('pulse');
      pushToast(
        payload.useSampleData ? 'Demo data loaded' : 'Plan calibrated',
        undefined,
        'brand'
      );
    },
    [pushToast, todayStr]
  );

  const handleImportTopics = useCallback(
    (incoming: Topic[], mode: 'replace' | 'merge') => {
      setState((prev) => {
        if (!prev) return prev;
        const exam = prev.settings.exam;
        const nextList =
          mode === 'replace'
            ? incoming
            : [
                ...prev.topics[exam],
                ...incoming.filter(
                  (n) =>
                    !prev.topics[exam].some(
                      (e) =>
                        e.paperId === n.paperId &&
                        e.name.toLowerCase() === n.name.toLowerCase()
                    )
                ),
              ];
        const nextTimetable = generateTimetable(
          nextList,
          prev.settings,
          prev.timetable[exam],
          mode === 'merge',
          todayStr
        );
        return {
          ...prev,
          topics: { ...prev.topics, [exam]: nextList },
          timetable: { ...prev.timetable, [exam]: nextTimetable },
        };
      });
      pushToast(
        `${incoming.length} topics ${mode === 'replace' ? 'imported' : 'merged'}`,
        undefined,
        'brand'
      );
      setActiveTab('papers');
    },
    [pushToast, todayStr]
  );

  const handleRestoreBackup = useCallback(
    (backup: AppState) => {
      setState(backup);
      pushToast('Backup restored', undefined, 'brand');
      setActiveTab('pulse');
    },
    [pushToast]
  );

  const handleLoadPreset = useCallback(
    (exam: ExamLevel, mode: 'blank' | 'sample') => {
      setState((prev) => {
        if (!prev) return prev;
        const topics =
          mode === 'sample' ? createSampleTopics(exam) : createPresetTopics(exam);
        const nextSettings = { ...prev.settings, exam };
        const nextTimetable = generateTimetable(
          topics,
          nextSettings,
          [],
          false,
          todayStr
        );
        return {
          ...prev,
          settings: nextSettings,
          topics: { ...prev.topics, [exam]: topics },
          timetable: { ...prev.timetable, [exam]: nextTimetable },
          activity: mode === 'blank' ? [] : prev.activity,
        };
      });
      pushToast(
        mode === 'sample' ? 'Sample progress loaded' : 'Reset to 0%',
        undefined,
        'neutral'
      );
    },
    [pushToast, todayStr]
  );

  const handleCreateCustomTopic = useCallback(
    (topic: Topic) => {
      setState((prev) => {
        if (!prev) return prev;
        const exam = prev.settings.exam;
        const nextTopics = [...prev.topics[exam], topic];
        return {
          ...prev,
          topics: { ...prev.topics, [exam]: nextTopics },
        };
      });
      setAddTopicPaperId(null);
      pushToast(`Added ${topic.shortName}`, undefined, 'brand');
    },
    [pushToast]
  );

  const studyStats = useMemo(() => {
    if (!todayStr) {
      return { streakDays: 0, daysSinceLastStudy: null };
    }
    const studiedDates = new Set<string>();
    for (const ev of state?.activity ?? []) {
      if (ev.action === 'study' || ev.action === 'revise') {
        studiedDates.add(ev.date);
      }
    }
    for (const topic of activeTopics) {
      if (topic.lastStudied) studiedDates.add(topic.lastStudied);
    }

    let latestStudyDate: string | null = null;
    for (const d of studiedDates) {
      if (!latestStudyDate || d > latestStudyDate) latestStudyDate = d;
    }

    const daysSinceLastStudy = latestStudyDate
      ? Math.max(0, diffDays(latestStudyDate, todayStr))
      : null;

    let streakDays = 0;
    let cursor = studiedDates.has(todayStr) ? todayStr : addDays(todayStr, -1);
    while (studiedDates.has(cursor)) {
      streakDays += 1;
      cursor = addDays(cursor, -1);
    }

    return { streakDays, daysSinceLastStudy };
  }, [state?.activity, activeTopics, todayStr]);

  const catMood: CatMood = useMemo(() => {
    if (celebrationText) return 'celebrating';
    if (!overall) return 'idle';
    if (overall.todayDeltaPct > 0 || studyStats.streakDays >= 2) return 'happy';
    if (
      studyStats.daysSinceLastStudy !== null &&
      studyStats.daysSinceLastStudy >= 2
    ) {
      return 'angry';
    }
    if (studyStats.daysSinceLastStudy === 1 && overall.todayDeltaPct <= 0) {
      return 'annoyed';
    }
    return 'idle';
  }, [celebrationText, overall, studyStats]);

  const catMessage = useMemo(() => {
    if (celebrationText) return celebrationText;
    if (petReply) return petReply;
    const nextTopic = overall?.nextBestAction?.topic.shortName ?? 'Tier A';
    if (catMood === 'happy') {
      return overall && overall.todayDeltaPct > 0
        ? `Steady pace · ${formatSignedPct(overall.todayDeltaPct)} today`
        : `${studyStats.streakDays}d streak · hit ${nextTopic}`;
    }
    if (catMood === 'angry') {
      return `${studyStats.daysSinceLastStudy}d idle. Open ${nextTopic}.`;
    }
    if (catMood === 'annoyed') {
      return `0 passes today · hit ${nextTopic}.`;
    }
    return 'Log a Tier A topic to wake me.';
  }, [celebrationText, petReply, catMood, overall, studyStats]);

  const handlePetCat = useCallback(() => {
    const pool = catMood === 'angry' ? PET_QUIPS_ANGRY : PET_QUIPS_HAPPY;
    const line = pool[petIndex % pool.length];
    setPetIndex((i) => i + 1);
    setPetReply(line);
    if (petTimer.current !== null) {
      window.clearTimeout(petTimer.current);
    }
    petTimer.current = window.setTimeout(() => {
      setPetReply(null);
      petTimer.current = null;
    }, 2600);
  }, [catMood, petIndex]);

  if (!state || !overall || !todayStr) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-bg">
        <div className="flex items-center gap-3 text-ink-muted text-sm font-mono">
          <span className="h-2 w-2 rounded-full bg-brand animate-pulse" />
          Loading LedgerPrep
        </div>
      </div>
    );
  }

  const daysLeft = Math.max(0, diffDays(todayStr, state.settings.examDate));

  return (
    <div className="min-h-screen bg-bg text-ink flex flex-col lg:flex-row">
      {/* Desktop Slim Editorial Rail */}
      <aside className="hidden lg:flex lg:w-56 xl:w-60 lg:flex-col lg:fixed lg:inset-y-0 lg:left-0 bg-surface border-r border-border z-20 px-4 py-5 justify-between">
        <div className="space-y-6">
          {/* Brand Wordmark */}
          <div className="flex items-center gap-2.5 px-2">
            <div className="h-7 w-7 rounded-md bg-brand text-brand-fg flex items-center justify-center font-mono text-xs font-bold tracking-tight">
              LP
            </div>
            <div className="min-w-0">
              <div className="text-sm font-semibold tracking-tight leading-none">
                LedgerPrep
              </div>
              <div className="text-[11px] font-mono text-ink-muted mt-1 leading-none">
                CA PYQ · 10 Attempts
              </div>
            </div>
          </div>

          {/* Primary Readiness Chip */}
          <div className="rounded-xl bg-surface-subtle border border-border p-3 flex items-center gap-3">
            <ProgressRing
              value={overall.readinessPct}
              size={46}
              strokeWidth={4}
              label={`${Math.round(overall.readinessPct)}`}
            />
            <div className="min-w-0">
              <div className="text-[11px] uppercase tracking-wider text-ink-muted font-mono">
                Readiness
              </div>
              <div className="text-base font-mono font-semibold tabular-nums leading-tight">
                {formatPct(overall.readinessPct)}
              </div>
              <div className="text-[11px] font-mono text-brand tabular-nums mt-0.5">
                {overall.todayDeltaPct !== 0
                  ? `${formatSignedPct(overall.todayDeltaPct)} today`
                  : `${daysLeft}d left`}
              </div>
            </div>
          </div>

          {/* Nav Links */}
          <nav className="space-y-1">
            {NAV_ITEMS.map(({ id, label, key, icon: Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  onClick={() => setActiveTab(id)}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm font-medium transition-all ${
                    active
                      ? 'bg-brand-soft text-brand'
                      : 'text-ink-secondary hover:bg-surface-subtle hover:text-ink'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="h-4 w-4" strokeWidth={1.75} />
                    {label}
                  </span>
                  <span
                    className={`font-mono text-[10px] px-1.5 py-0.5 rounded border ${
                      active
                        ? 'border-brand/25 text-brand'
                        : 'border-border text-ink-muted'
                    }`}
                  >
                    {key}
                  </span>
                </button>
              );
            })}
          </nav>
        </div>

          {/* Bottom Controls */}
          <div className="space-y-2 pt-4 border-t border-border">
            <FocusTimerPill />
            <button
              onClick={() => setOnboardingOpen(true)}
              className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-ink-secondary hover:bg-surface-subtle hover:text-ink transition-colors"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" strokeWidth={1.75} />
              Setup & Baseline
            </button>
          </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col lg:pl-56 xl:pl-60 min-w-0">
        {/* Top Utility Header */}
        <header className="sticky top-0 z-10 bg-bg/85 backdrop-blur-md border-b border-border px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-3">
          {/* Left: Mobile Wordmark + Exam Switcher */}
          <div className="flex items-center gap-2.5 min-w-0 overflow-x-auto no-scrollbar">
            <div className="lg:hidden h-6 w-6 shrink-0 rounded bg-brand text-brand-fg flex items-center justify-center font-mono text-[10px] font-bold">
              LP
            </div>

            {/* Exam Level Segmented Control */}
            <div className="inline-flex shrink-0 items-center bg-surface-subtle border border-border rounded-lg p-0.5">
              {(['ca_inter', 'ca_final'] as ExamLevel[]).map((ex) => {
                const active = state.settings.exam === ex;
                return (
                  <button
                    key={ex}
                    onClick={() => updateSettings({ exam: ex })}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium transition-all whitespace-nowrap ${
                      active
                        ? 'bg-surface text-ink shadow-xs border border-border'
                        : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    {ex === 'ca_inter' ? 'CA Inter' : 'CA Final'}
                  </button>
                );
              })}
            </div>

            {/* Group Scope Pills */}
            <div className="hidden sm:inline-flex shrink-0 items-center bg-surface-subtle border border-border rounded-lg p-0.5">
              {(
                [
                  { id: 'both', label: 'Both' },
                  { id: 'G1', label: 'G1' },
                  { id: 'G2', label: 'G2' },
                ] as { id: GroupScope; label: string }[]
              ).map((g) => {
                const active = state.settings.groupScope === g.id;
                return (
                  <button
                    key={g.id}
                    onClick={() => updateSettings({ groupScope: g.id })}
                    className={`px-2 py-1 rounded-md text-xs font-mono transition-all whitespace-nowrap ${
                      active
                        ? 'bg-surface text-ink shadow-xs border border-border font-medium'
                        : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    {g.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Scoring Mode + Theme Swatches + Guide */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() =>
                updateSettings({
                  trackingMode:
                    state.settings.trackingMode === 'confidence'
                      ? 'completion'
                      : 'confidence',
                })
              }
              title="Switch between Confidence-weighted readiness and pure PYQ completion"
              className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-all whitespace-nowrap ${
                state.settings.trackingMode === 'confidence'
                  ? 'bg-brand-soft border-brand/25 text-brand'
                  : 'bg-surface border-border text-ink-secondary hover:text-ink'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" strokeWidth={1.75} />
              {state.settings.trackingMode === 'confidence' ? 'Conf + PYQ' : 'PYQ Only'}
            </button>

            <ThemePicker
              theme={state.settings.theme}
              onChange={(t) => updateSettings({ theme: t })}
            />

            <button
              onClick={() => setGuideOpen((open) => !open)}
              title="Ask Miso Study Guide (?)"
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-all whitespace-nowrap ${
                guideOpen
                  ? 'bg-brand text-brand-fg border-brand'
                  : 'bg-surface border-border text-ink-secondary hover:text-ink'
              }`}
            >
              <MessageCircle className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span className="hidden sm:inline">Ask Miso</span>
            </button>

            <button
              onClick={() => setOnboardingOpen(true)}
              className="lg:hidden p-1.5 rounded-lg border border-border bg-surface text-ink-secondary hover:text-ink"
              title="Setup & Baseline"
            >
              <SlidersHorizontal className="h-4 w-4" strokeWidth={1.75} />
            </button>
          </div>
        </header>

        {/* Active View Content */}
        <main className="flex-1 w-full max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 lg:pb-10">
          <div key={`${activeTab}-${state.settings.exam}`} className="animate-pop-in">
            {activeTab === 'pulse' ? (
              <PulseView
                overall={overall}
                settings={state.settings}
                timetable={activeTimetable}
                activity={state.activity}
                todayStr={todayStr}
                onStudyTopic={handleStudyTopic}
                onSelectPaper={(paperId) => {
                  updateSettings({ selectedPaperId: paperId });
                  setActiveTab('papers');
                }}
                onOpenTopic={(id) => setOpenTopicId(id)}
                onToggleSlot={handleToggleSlot}
                onNavigate={setActiveTab}
              />
            ) : activeTab === 'papers' ? (
              <PapersView
                overall={overall}
                settings={state.settings}
                selectedPaperId={state.settings.selectedPaperId}
                onSelectPaper={(paperId) =>
                  updateSettings({ selectedPaperId: paperId })
                }
                onUpdateTopic={handleUpdateTopic}
                onStudyTopic={handleStudyTopic}
                onOpenTopic={(id) => setOpenTopicId(id)}
                onAddTopic={(paperId) => setAddTopicPaperId(paperId)}
              />
            ) : activeTab === 'plan' ? (
              <PlanView
                timetable={activeTimetable}
                overall={overall}
                settings={state.settings}
                todayStr={todayStr}
                onToggleSlot={handleToggleSlot}
                onUpdateConfidence={(topicId, conf: ConfidenceScore | null) =>
                  handleUpdateTopic(topicId, { confidence: conf })
                }
                onUpdateSettings={updateSettings}
                onRegenerate={handleRegenerate}
                onAddSlot={handleAddSlot}
                onSwapSlot={handleSwapSlot}
                onRemoveSlot={handleRemoveSlot}
                onQuickAction={handleQuickPlanAction}
                onOpenTopic={(id) => setOpenTopicId(id)}
              />
            ) : (
              <DataView
                state={state}
                overall={overall}
                onImportTopics={handleImportTopics}
                onRestoreBackup={handleRestoreBackup}
                onLoadPreset={handleLoadPreset}
                onOpenOnboarding={() => setOnboardingOpen(true)}
              />
            )}
          </div>
        </main>
      </div>

      {/* Mobile Bottom Nav Bar */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-20 bg-surface/95 backdrop-blur-md border-t border-border px-2 py-1.5 flex items-center justify-around">
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              onClick={() => setActiveTab(id)}
              className={`flex flex-col items-center gap-0.5 px-4 py-1 rounded-lg text-[11px] font-medium transition-colors ${
                active ? 'text-brand bg-brand-soft' : 'text-ink-muted'
              }`}
            >
              <Icon className="h-4 w-4" strokeWidth={1.75} />
              <span>{label}</span>
            </button>
          );
        })}
      </nav>

      {/* Onboarding & Calibration Modal */}
      <OnboardingModal
        open={onboardingOpen}
        initialSettings={state.settings}
        topicsByExam={state.topics}
        onClose={() => {
          if (!state.settings.onboardingCompleted) {
            updateSettings({ onboardingCompleted: true });
          }
          setOnboardingOpen(false);
        }}
        onComplete={handleOnboardingComplete}
      />

      {/* Slide-over Topic Drawer */}
      <TopicDrawer
        metric={openMetric}
        attemptLabels={ATTEMPT_LABELS[state.settings.exam]}
        trackingMode={state.settings.trackingMode}
        onClose={() => setOpenTopicId(null)}
        onUpdate={handleUpdateTopic}
        onDelete={handleDeleteTopic}
      />

      {/* Add Custom Topic Modal */}
      {addTopicPaperId ? (
        <AddTopicModal
          exam={state.settings.exam}
          paperId={addTopicPaperId}
          nextChapterNo={
            state.topics[state.settings.exam]
              .filter((t) => t.paperId === addTopicPaperId)
              .reduce((max, t) => Math.max(max, t.chapterNo), 0) + 1
          }
          onClose={() => setAddTopicPaperId(null)}
          onCreate={handleCreateCustomTopic}
        />
      ) : null}

      {/* Miso 3D Study Companion & Smart Study Guide */}
      <MisoGuidePanel
        open={guideOpen}
        overall={overall}
        settings={state.settings}
        timetable={activeTimetable}
        todayStr={todayStr}
        onClose={() => setGuideOpen(false)}
        onOpenTopic={(id) => {
          setOpenTopicId(id);
          setGuideOpen(false);
        }}
        onStudyTopic={handleStudyTopic}
        onOpenPaper={(paperId) => {
          updateSettings({ selectedPaperId: paperId });
          setActiveTab('papers');
          setGuideOpen(false);
        }}
        onNavigate={(tab) => {
          setActiveTab(tab);
          setGuideOpen(false);
        }}
      />

      <CatAvatar3D
        mood={catMood}
        message={catMessage}
        todayDeltaPct={overall.todayDeltaPct}
        streakDays={studyStats.streakDays}
        daysSinceLastStudy={studyStats.daysSinceLastStudy}
        celebrationSeq={celebrationSeq}
        onPet={handlePetCat}
      />

      {/* Floating Delta Toasts (top-right so they never overlap Miso) */}
      <div className="fixed top-16 right-4 sm:right-6 z-40 flex flex-col items-end gap-2 pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`animate-delta-float flex items-center gap-2.5 px-3.5 py-2 rounded-full border text-xs font-medium shadow-md ${
              t.tone === 'brand'
                ? 'bg-surface border-brand/30 text-ink'
                : 'bg-surface border-border text-ink-secondary'
            }`}
          >
            <span className="truncate max-w-[180px]">{t.label}</span>
            {t.delta !== undefined ? (
              <span
                className={`font-mono font-semibold tabular-nums px-1.5 py-0.5 rounded ${
                  t.delta >= 0
                    ? 'bg-brand-soft text-brand'
                    : 'bg-rust-soft text-rust'
                }`}
              >
                {formatSignedPct(t.delta)}
              </span>
            ) : null}
          </div>
        ))}
      </div>
    </div>
  );
}

function FocusTimerPill() {
  const [presetMins, setPresetMins] = useState<25 | 50>(25);
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running]);

  const togglePreset = () => {
    const next = presetMins === 25 ? 50 : 25;
    setPresetMins(next);
    setSecondsLeft(next * 60);
    setRunning(false);
  };

  const reset = () => {
    setRunning(false);
    setSecondsLeft(presetMins * 60);
  };

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');
  const isDirty = secondsLeft !== presetMins * 60;

  return (
    <div className="w-full flex items-center justify-between gap-2 bg-surface-subtle border border-border rounded-lg px-2.5 py-1.5 text-xs font-mono tabular-nums">
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => {
            if (secondsLeft === 0) setSecondsLeft(presetMins * 60);
            setRunning((r) => !r);
          }}
          title={running ? 'Pause focus timer' : 'Start focus timer'}
          className={`p-1 rounded transition-colors ${
            running
              ? 'bg-brand-soft text-brand'
              : 'text-ink-secondary hover:bg-surface-hover hover:text-ink'
          }`}
        >
          {running ? (
            <Pause className="h-3 w-3" strokeWidth={2} />
          ) : (
            <Play className="h-3 w-3" strokeWidth={2} />
          )}
        </button>
        <button
          type="button"
          onClick={togglePreset}
          title="Switch 25m / 50m session"
          className={`leading-none transition-colors ${
            running ? 'text-brand font-semibold' : 'text-ink-secondary hover:text-ink'
          }`}
        >
          {mm}:{ss}
        </button>
      </div>
      <div className="flex items-center gap-1">
        {isDirty ? (
          <button
            type="button"
            onClick={reset}
            title="Reset timer"
            className="p-0.5 rounded text-ink-muted hover:text-ink hover:bg-surface-hover transition-colors"
          >
            <RotateCcw className="h-3 w-3" strokeWidth={1.75} />
          </button>
        ) : (
          <span className="text-[10px] text-ink-muted">Focus</span>
        )}
      </div>
    </div>
  );
}

interface AddTopicModalProps {
  exam: ExamLevel;
  paperId: string;
  nextChapterNo: number;
  onClose: () => void;
  onCreate: (topic: Topic) => void;
}

function AddTopicModal({ exam, paperId, nextChapterNo, onClose, onCreate }: AddTopicModalProps) {
  const paper = PAPERS[exam].find((p) => p.id === paperId) ?? PAPERS[exam][0];
  const [name, setName] = useState('');
  const [moduleName, setModuleName] = useState('Custom');
  const [avgMarks, setAvgMarks] = useState(6);
  const [tier, setTier] = useState<AbcTier>('B');
  const [times, setTimes] = useState(0);
  const [notes, setNotes] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) return;
    const avg = Math.max(1, Math.min(30, Number(avgMarks) || 5));
    const marksArr = Array.from({ length: 10 }, (_, idx) =>
      idx % 2 === 0 ? Math.round(avg) : Math.max(0, Math.round(avg * 0.9))
    );
    const shortName =
      cleanName.length > 22 ? `${cleanName.slice(0, 20).trim()}…` : cleanName;
    const topic: Topic = {
      id: `custom-${paper.id}-${Date.now()}`,
      exam,
      paperId: paper.id,
      group: paper.group,
      module: moduleName.trim() || 'Custom',
      chapterNo: Math.max(1, nextChapterNo),
      name: cleanName,
      shortName,
      last10Marks: marksArr,
      avgMarks: Math.round((marksArr.reduce((a, b) => a + b, 0) / 10) * 10) / 10,
      weightPct: avg,
      abcTier: tier,
      important: tier === 'A',
      timesStudied: Math.max(0, times),
      confidence: null,
      targetPasses: tier === 'A' ? 4 : tier === 'B' ? 3 : 2,
      lastStudied: times > 0 ? toLocalDateStr() : null,
      notes: notes.trim(),
      isPreset: false,
    };
    onCreate(topic);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/30 backdrop-blur-xs">
      <div className="card-surface rounded-2xl w-full max-w-md p-5 animate-pop-in">
        <div className="flex items-center justify-between pb-3 border-b border-border">
          <div>
            <div className="text-xs font-mono text-ink-muted">{paper.code} · {paper.shortName}</div>
            <h2 className="text-base font-semibold tracking-tight">Add Topic</h2>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-surface-subtle text-ink-muted"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          <div>
            <label className="block text-[11px] font-mono uppercase tracking-wider text-ink-muted mb-1">
              Chapter / Topic Name
            </label>
            <input
              autoFocus
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. AS 19 Leases"
              className="w-full px-3 py-2 rounded-lg border border-border bg-bg text-sm focus:outline-none focus:border-brand"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-mono uppercase tracking-wider text-ink-muted mb-1">
                Module
              </label>
              <input
                value={moduleName}
                onChange={(e) => setModuleName(e.target.value)}
                placeholder="AS / GST"
                className="w-full px-3 py-2 rounded-lg border border-border bg-bg text-sm focus:outline-none focus:border-brand"
              />
            </div>
            <div>
              <label className="block text-[11px] font-mono uppercase tracking-wider text-ink-muted mb-1">
                Avg Marks (10 att.)
              </label>
              <input
                type="number"
                min={1}
                max={30}
                step={0.5}
                value={avgMarks}
                onChange={(e) => setAvgMarks(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg border border-border bg-bg text-sm font-mono tabular-nums focus:outline-none focus:border-brand"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-mono uppercase tracking-wider text-ink-muted mb-1">
                ABC Tier
              </label>
              <div className="flex gap-1.5">
                {(['A', 'B', 'C'] as AbcTier[]).map((t) => (
                  <button
                    type="button"
                    key={t}
                    onClick={() => setTier(t)}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-mono font-semibold border transition-colors ${
                      tier === t
                        ? t === 'A'
                          ? 'bg-rust-soft border-rust/30 text-rust'
                          : t === 'B'
                          ? 'bg-amber-soft border-amber/30 text-amber'
                          : 'bg-surface-subtle border-border-strong text-ink'
                        : 'bg-surface border-border text-ink-muted'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-mono uppercase tracking-wider text-ink-muted mb-1">
                Times Studied
              </label>
              <input
                type="number"
                min={0}
                max={10}
                value={times}
                onChange={(e) => setTimes(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg border border-border bg-bg text-sm font-mono tabular-nums focus:outline-none focus:border-brand"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-mono uppercase tracking-wider text-ink-muted mb-1">
              Quick Cue (optional)
            </label>
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Case MCQs · Sec 16"
              className="w-full px-3 py-2 rounded-lg border border-border bg-bg text-sm focus:outline-none focus:border-brand"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-lg text-xs font-medium text-ink-secondary hover:bg-surface-subtle"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-brand text-brand-fg hover:bg-brand-hover transition-colors"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Topic
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
