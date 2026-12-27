import { createPresetTopics, PAPERS, UPCOMING_ATTEMPTS } from '@/data';
import type {
  ActivityEvent,
  AppState,
  ColorThemeId,
  ExamLevel,
  StudySettings,
  TimetableSlot,
  Topic,
} from '@/types/study';
import { toLocalDateStr } from './dates';
import { generateTimetable } from './scheduler';

export const STORAGE_KEY = 'ca_pyq_tracker_v1';
const APP_STATE_VERSION = 1;

function resolveDefaultAttempt(exam: ExamLevel) {
  const attempts = UPCOMING_ATTEMPTS[exam] ?? [];
  return (
    attempts.find((attempt) => attempt.label === "May '27") ??
    attempts[0] ?? {
      label: "May '27",
      examDate: '2027-05-03',
      groupDates: { G1: '2027-05-03', G2: '2027-05-11' },
      paperDates: {},
    }
  );
}

function defaultSelectedPaperId(exam: ExamLevel): string {
  return PAPERS[exam]?.[0]?.id ?? (exam === 'ca_inter' ? 'inter-p1' : 'final-p1');
}

/**
 * Builds the default initial AppState populated with calibrated presets and timetables for both exams.
 */
export function createInitialState(exam: ExamLevel = 'ca_inter'): AppState {
  const todayStr = toLocalDateStr();
  const attempt = resolveDefaultAttempt(exam);

  const settings: StudySettings = {
    exam,
    groupScope: 'both',
    trackingMode: 'confidence',
    targetAttemptLabel: attempt.label,
    examDate: attempt.examDate,
    groupDates: { ...attempt.groupDates },
    paperDates: { ...attempt.paperDates },
    dailyHours: 6,
    slotMinutes: 90,
    scheduleMode: 'hybrid',
    onboardingCompleted: false,
    theme: 'paper',
    selectedPaperId: defaultSelectedPaperId(exam),
  };

  const interTopics = createPresetTopics('ca_inter');
  const finalTopics = createPresetTopics('ca_final');

  const interAttempt = resolveDefaultAttempt('ca_inter');
  const finalAttempt = resolveDefaultAttempt('ca_final');

  const interSettings: StudySettings = {
    ...settings,
    exam: 'ca_inter',
    targetAttemptLabel: exam === 'ca_inter' ? attempt.label : interAttempt.label,
    examDate: exam === 'ca_inter' ? attempt.examDate : interAttempt.examDate,
    selectedPaperId: defaultSelectedPaperId('ca_inter'),
  };
  const finalSettings: StudySettings = {
    ...settings,
    exam: 'ca_final',
    targetAttemptLabel: exam === 'ca_final' ? attempt.label : finalAttempt.label,
    examDate: exam === 'ca_final' ? attempt.examDate : finalAttempt.examDate,
    selectedPaperId: defaultSelectedPaperId('ca_final'),
  };

  return {
    version: APP_STATE_VERSION,
    settings,
    topics: {
      ca_inter: interTopics,
      ca_final: finalTopics,
    },
    timetable: {
      ca_inter: generateTimetable(interTopics, interSettings, [], false, todayStr),
      ca_final: generateTimetable(finalTopics, finalSettings, [], false, todayStr),
    },
    activity: [],
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isValidExam(value: unknown): value is ExamLevel {
  return value === 'ca_inter' || value === 'ca_final';
}

function isValidTopicArray(value: unknown): value is Topic[] {
  if (!Array.isArray(value)) return false;
  return value.every(
    (item) =>
      isRecord(item) &&
      typeof item.id === 'string' &&
      typeof item.paperId === 'string' &&
      typeof item.name === 'string' &&
      typeof item.weightPct === 'number' &&
      typeof item.timesStudied === 'number' &&
      Array.isArray(item.last10Marks)
  );
}

function isValidSlotArray(value: unknown): value is TimetableSlot[] {
  if (!Array.isArray(value)) return false;
  return value.every(
    (item) =>
      isRecord(item) &&
      typeof item.id === 'string' &&
      typeof item.date === 'string' &&
      typeof item.topicId === 'string' &&
      typeof item.paperId === 'string' &&
      typeof item.done === 'boolean'
  );
}

function isValidActivityArray(value: unknown): value is ActivityEvent[] {
  if (!Array.isArray(value)) return false;
  return value.every(
    (item) =>
      isRecord(item) &&
      typeof item.id === 'string' &&
      typeof item.date === 'string' &&
      typeof item.topicId === 'string' &&
      typeof item.deltaPct === 'number'
  );
}

const VALID_THEMES: ReadonlyArray<ColorThemeId> = [
  'paper',
  'sand',
  'nord',
  'graphite',
  'espresso',
];

function normalizeTheme(raw: unknown): ColorThemeId | null {
  if (raw === 'light' || raw === 'system') return 'paper';
  if (raw === 'dark') return 'graphite';
  if (typeof raw === 'string' && (VALID_THEMES as ReadonlyArray<string>).includes(raw)) {
    return raw as ColorThemeId;
  }
  return null;
}

function isValidSettings(value: unknown): value is StudySettings {
  if (!isRecord(value)) return false;
  return (
    isValidExam(value.exam) &&
    (value.groupScope === 'both' || value.groupScope === 'G1' || value.groupScope === 'G2') &&
    (value.trackingMode === 'confidence' || value.trackingMode === 'completion') &&
    typeof value.targetAttemptLabel === 'string' &&
    typeof value.examDate === 'string' &&
    typeof value.dailyHours === 'number' &&
    Number.isFinite(value.dailyHours) &&
    typeof value.slotMinutes === 'number' &&
    Number.isFinite(value.slotMinutes) &&
    typeof value.onboardingCompleted === 'boolean' &&
    normalizeTheme(value.theme) !== null &&
    typeof value.selectedPaperId === 'string'
  );
}

/**
 * Safely loads and validates persisted AppState from localStorage.
 */
export function loadState(): AppState | null {
  if (typeof window === 'undefined') {
    return null;
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return null;
    }
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed) || parsed.version !== APP_STATE_VERSION) {
      return null;
    }
    if (!isValidSettings(parsed.settings)) {
      return null;
    }
    if (
      !isRecord(parsed.topics) ||
      !isValidTopicArray(parsed.topics.ca_inter) ||
      !isValidTopicArray(parsed.topics.ca_final)
    ) {
      return null;
    }
    if (
      !isRecord(parsed.timetable) ||
      !isValidSlotArray(parsed.timetable.ca_inter) ||
      !isValidSlotArray(parsed.timetable.ca_final)
    ) {
      return null;
    }
    if (!isValidActivityArray(parsed.activity)) {
      return null;
    }

    const normalizedTheme = normalizeTheme(parsed.settings.theme) ?? 'paper';
    const scheduleMode =
      parsed.settings.scheduleMode === 'auto' ||
      parsed.settings.scheduleMode === 'hybrid' ||
      parsed.settings.scheduleMode === 'manual'
        ? parsed.settings.scheduleMode
        : 'hybrid';

    return {
      version: APP_STATE_VERSION,
      settings: {
        ...parsed.settings,
        theme: normalizedTheme,
        scheduleMode,
      },
      topics: {
        ca_inter: parsed.topics.ca_inter,
        ca_final: parsed.topics.ca_final,
      },
      timetable: {
        ca_inter: parsed.timetable.ca_inter,
        ca_final: parsed.timetable.ca_final,
      },
      activity: parsed.activity,
    };
  } catch {
    return null;
  }
}

/**
 * Safely serializes and persists AppState to localStorage.
 */
export function saveState(state: AppState): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota or restricted-context errors silently.
  }
}

/**
 * Removes persisted AppState from localStorage.
 */
export function clearState(): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore restricted-context errors silently.
  }
}
