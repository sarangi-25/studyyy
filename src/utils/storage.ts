import type {
  HelperMessage,
  StudyTask,
  SupabaseTaskRow,
  TaskDraft,
  TaskPriority,
  TaskStatus,
} from '../types';

const TASKS_STORAGE_KEY = 'steady_study_tasks_v2';
const LEGACY_TASKS_STORAGE_KEY = 'steady_study_tasks_v1';
const HELPER_STORAGE_KEY = 'steady_study_helper_v1';

export function getTodayIso(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addDaysIso(offsetDays: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatReadableDate(iso: string): string {
  if (!iso) return 'No due date';
  const today = getTodayIso();
  const tomorrow = addDaysIso(1);
  if (iso === today) return 'Due today';
  if (iso === tomorrow) return 'Due tomorrow';

  const parts = iso.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return iso;
  const dateObj = new Date(parts[0], parts[1] - 1, parts[2]);
  return dateObj.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

export function formatReadableTime(timeValue: string): string {
  if (!timeValue) return '';
  const parts = timeValue.split(':').map(Number);
  if (parts.length < 2 || Number.isNaN(parts[0]) || Number.isNaN(parts[1])) {
    return '';
  }
  const date = new Date();
  date.setHours(parts[0], parts[1], 0, 0);
  return date.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatMinutes(minutes: number | null): string {
  if (!minutes || minutes <= 0) return '';
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  if (remainder === 0) return `${hours} hr`;
  return `${hours} hr ${remainder} min`;
}

export function formatStatusLabel(status: TaskStatus): string {
  if (status === 'done') return 'Done';
  if (status === 'in progress') return 'In progress';
  return 'Not started';
}

export function isOverdue(task: StudyTask, todayIso: string): boolean {
  if (task.done || !task.dueDate) return false;
  return task.dueDate < todayIso;
}

export function normalizePriorityValue(value?: string | null): TaskPriority {
  const lower = (value || '').trim().toLowerCase();
  if (lower === 'high') return 'High';
  if (lower === 'low') return 'Low';
  return 'Normal';
}

export function normalizeStatusValue(value?: string | null): TaskStatus {
  const lower = (value || '').trim().toLowerCase();
  if (lower === 'done') return 'done';
  if (lower === 'in progress') return 'in progress';
  return 'not started';
}

export function toTimeInputValue(timeValue?: string | null): string {
  if (!timeValue) return '';
  const match = timeValue.trim().match(/^(\d{2}):(\d{2})/);
  return match ? `${match[1]}:${match[2]}` : '';
}

export function toApiTimeValue(timeInput: string): string | null {
  const cleaned = timeInput.trim();
  if (!cleaned) return null;
  const match = cleaned.match(/^(\d{2}):(\d{2})(?::(\d{2}))?$/);
  if (!match) return null;
  return `${match[1]}:${match[2]}:${match[3] || '00'}`;
}

export function mapRowToTask(row: SupabaseTaskRow, fallbackId?: string): StudyTask {
  const remoteId = row.id !== undefined && row.id !== null ? String(row.id) : undefined;
  const taskStatus = normalizeStatusValue(row.task_status);
  return {
    id: remoteId || fallbackId || `task-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    remoteId,
    title: (row.topic || '').trim() || 'Untitled task',
    subject: (row.subject || '').trim() || 'General',
    dueDate: (row.due_date || '').trim(),
    dueTime: toTimeInputValue(row.due_time),
    estimatedMinutes:
      typeof row.estimated_minutes === 'number' && row.estimated_minutes > 0
        ? Math.round(row.estimated_minutes)
        : null,
    priority: normalizePriorityValue(row.priority),
    notes: (row.notes || '').trim(),
    taskStatus,
    done: taskStatus === 'done',
    createdAt: (row.created_at || '').trim() || new Date().toISOString(),
  };
}

export function draftToSupabasePayload(draft: TaskDraft) {
  return {
    topic: draft.title.trim(),
    subject: draft.subject.trim(),
    due_date: draft.dueDate.trim(),
    due_time: toApiTimeValue(draft.dueTime),
    estimated_minutes:
      draft.estimatedMinutes && draft.estimatedMinutes > 0
        ? Math.round(draft.estimatedMinutes)
        : null,
    priority: draft.priority || null,
    notes: draft.notes.trim() || null,
    task_status: draft.taskStatus || 'not started',
  };
}

export function taskToDraft(task: StudyTask): TaskDraft {
  return {
    title: task.title,
    subject: task.subject,
    dueDate: task.dueDate || getTodayIso(),
    dueTime: task.dueTime || '',
    estimatedMinutes: task.estimatedMinutes ?? 30,
    priority: task.priority,
    notes: task.notes,
    taskStatus: task.taskStatus,
  };
}

function normalizeStoredTask(item: Record<string, unknown>): StudyTask {
  const taskStatus = normalizeStatusValue(
    typeof item.taskStatus === 'string'
      ? item.taskStatus
      : item.done
        ? 'done'
        : 'not started'
  );
  return {
    id: String(item.id),
    remoteId: typeof item.remoteId === 'string' ? item.remoteId : undefined,
    title: String(item.title),
    subject: typeof item.subject === 'string' && item.subject.trim() ? item.subject : 'General',
    dueDate: typeof item.dueDate === 'string' ? item.dueDate : '',
    dueTime: typeof item.dueTime === 'string' ? item.dueTime : '',
    estimatedMinutes:
      typeof item.estimatedMinutes === 'number' && item.estimatedMinutes > 0
        ? item.estimatedMinutes
        : null,
    priority: normalizePriorityValue(
      typeof item.priority === 'string' ? item.priority : 'Normal'
    ),
    notes: typeof item.notes === 'string' ? item.notes : '',
    taskStatus,
    done: taskStatus === 'done',
    createdAt:
      typeof item.createdAt === 'string'
        ? item.createdAt
        : new Date().toISOString(),
  };
}

function readTasksFromKey(key: string): StudyTask[] {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is Record<string, unknown> =>
          typeof item === 'object' &&
          item !== null &&
          typeof item.id === 'string' &&
          typeof item.title === 'string'
      )
      .map(normalizeStoredTask);
  } catch {
    return [];
  }
}

export function loadLocalTasks(): StudyTask[] {
  const v2 = readTasksFromKey(TASKS_STORAGE_KEY);
  const v1 = readTasksFromKey(LEGACY_TASKS_STORAGE_KEY);
  if (v2.length === 0 && v1.length > 0) {
    return v1;
  }
  if (v1.length === 0) return v2;

  const seenIds = new Set(v2.map((t) => t.id));
  const merged = [...v2];
  for (const oldTask of v1) {
    if (!seenIds.has(oldTask.id)) {
      merged.push(oldTask);
    }
  }
  return merged;
}

export function saveLocalTasks(tasks: StudyTask[]): void {
  try {
    window.localStorage.setItem(TASKS_STORAGE_KEY, JSON.stringify(tasks));
  } catch {
    // Ignore storage quota errors silently
  }
}

export function loadTasks(): StudyTask[] {
  return loadLocalTasks();
}

export function saveTasks(tasks: StudyTask[]): void {
  saveLocalTasks(tasks);
}

export function mergeRemoteAndLocalTasks(
  remoteTasks: StudyTask[],
  localTasks: StudyTask[]
): StudyTask[] {
  const localOnly = localTasks.filter((t) => !t.remoteId);
  return [...remoteTasks, ...localOnly];
}

export function loadHelperMessages(): HelperMessage[] {
  try {
    const raw = window.localStorage.getItem(HELPER_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is HelperMessage =>
        typeof item === 'object' &&
        item !== null &&
        typeof item.id === 'string' &&
        (item.role === 'user' || item.role === 'helper') &&
        typeof item.text === 'string'
    );
  } catch {
    return [];
  }
}

export function saveHelperMessages(messages: HelperMessage[]): void {
  try {
    window.localStorage.setItem(HELPER_STORAGE_KEY, JSON.stringify(messages.slice(-40)));
  } catch {
    // Ignore storage quota errors silently
  }
}
