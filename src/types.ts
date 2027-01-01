export type ScreenId = 'home' | 'tasks' | 'helper';

export type TaskPriority = 'Low' | 'Normal' | 'High';

export type TaskStatus = 'not started' | 'in progress' | 'done';

export type TaskFilter = 'all' | 'todo' | 'today' | 'done';

export interface StudyTask {
  id: string;
  title: string; // maps to Supabase `topic`
  subject: string;
  dueDate: string; // YYYY-MM-DD or '' -> maps to `due_date`
  dueTime: string; // HH:MM or '' -> maps to `due_time` (HH:MM:SS)
  estimatedMinutes: number | null; // maps to `estimated_minutes`
  priority: TaskPriority;
  notes: string;
  taskStatus: TaskStatus; // maps to `task_status`
  done: boolean;
  createdAt: string;
  remoteId?: string; // Supabase row id when synced
}

export interface SupabaseTaskRow {
  id?: string | number;
  topic?: string | null;
  subject?: string | null;
  due_date?: string | null;
  due_time?: string | null;
  estimated_minutes?: number | null;
  priority?: string | null;
  notes?: string | null;
  task_status?: string | null;
  created_at?: string | null;
}

export interface HelperMessage {
  id: string;
  role: 'user' | 'helper';
  text: string;
  createdAt: string;
}

export interface TaskDraft {
  title: string;
  subject: string;
  dueDate: string;
  dueTime: string;
  estimatedMinutes: number | null;
  priority: TaskPriority;
  notes: string;
  taskStatus: TaskStatus;
}
