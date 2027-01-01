import { useCallback, useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type {
  HelperMessage,
  ScreenId,
  StudyTask,
  SupabaseTaskRow,
  TaskDraft,
  TaskStatus,
} from './types';
import {
  draftToSupabasePayload,
  loadHelperMessages,
  loadLocalTasks,
  mapRowToTask,
  mergeRemoteAndLocalTasks,
  saveHelperMessages,
  saveLocalTasks,
  taskToDraft,
} from './utils/storage';
import { TopBar } from './components/TopBar';
import { HomeScreen } from './components/HomeScreen';
import { MyTasksScreen } from './components/MyTasksScreen';
import { AskHelperScreen } from './components/AskHelperScreen';
import { TaskFormModal } from './components/TaskFormModal';

interface NoticeState {
  tone: 'success' | 'info' | 'error';
  text: string;
}

export default function App() {
  const [activeScreen, setActiveScreen] = useState<ScreenId>('home');
  const [tasks, setTasks] = useState<StudyTask[]>(() => loadLocalTasks());
  const [isLoadingTasks, setIsLoadingTasks] = useState(false);
  const [notice, setNotice] = useState<NoticeState | null>(null);
  const [isSavingTask, setIsSavingTask] = useState(false);
  const [saveTaskError, setSaveTaskError] = useState('');
  const [syncingTaskId, setSyncingTaskId] = useState<string | null>(null);
  const [helperMessages, setHelperMessages] = useState<HelperMessage[]>(() =>
    loadHelperMessages()
  );
  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<StudyTask | null>(null);

  const persistLocalOnlyTasks = useCallback((nextAllTasks: StudyTask[]) => {
    const localOnly = nextAllTasks.filter((t) => !t.remoteId);
    saveLocalTasks(localOnly);
  }, []);

  const fetchSupabaseTasks = useCallback(
    async (options?: { silentSuccess?: boolean }): Promise<boolean> => {
      setIsLoadingTasks(true);
      try {
        const response = await fetch('/api/tasks');
        const data = (await response.json().catch(() => ({}))) as {
          configured?: boolean;
          tasks?: SupabaseTaskRow[];
          error?: string;
        };

        if (response.status === 503 && data.configured === false) {
          setNotice({
            tone: 'info',
            text:
              data.error ||
              'Add SUPABASE_PUBLISHABLE_KEY in Settings > Secrets to sync with Supabase.',
          });
          return false;
        }

        if (!response.ok) {
          setNotice({
            tone: 'error',
            text:
              data.error ||
              'Could not load tasks from Supabase. Existing local tasks have been preserved.',
          });
          return false;
        }

        const remoteTasks = (Array.isArray(data.tasks) ? data.tasks : []).map((row) =>
          mapRowToTask(row)
        );
        const storedLocal = loadLocalTasks();
        setTasks(mergeRemoteAndLocalTasks(remoteTasks, storedLocal));

        if (!options?.silentSuccess) {
          setNotice(null);
        }
        return true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Network error';
        setNotice({
          tone: 'error',
          text: `Could not reach the server to load tasks (${msg}). Existing local tasks have been preserved.`,
        });
        return false;
      } finally {
        setIsLoadingTasks(false);
      }
    },
    []
  );

  useEffect(() => {
    void fetchSupabaseTasks();
  }, [fetchSupabaseTasks]);

  useEffect(() => {
    saveHelperMessages(helperMessages);
  }, [helperMessages]);

  const handleNavigate = (screen: ScreenId) => {
    setActiveScreen(screen);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenAddTask = () => {
    setEditingTask(null);
    setSaveTaskError('');
    setIsTaskModalOpen(true);
  };

  const handleOpenEditTask = (task: StudyTask) => {
    setEditingTask(task);
    setSaveTaskError('');
    setIsTaskModalOpen(true);
  };

  const handleSaveLocalOnly = (draft: TaskDraft, editingId?: string) => {
    if (editingId) {
      setTasks((prev) => {
        const updated = prev.map((item) =>
          item.id === editingId
            ? {
                ...item,
                title: draft.title,
                subject: draft.subject,
                dueDate: draft.dueDate,
                dueTime: draft.dueTime,
                estimatedMinutes: draft.estimatedMinutes,
                priority: draft.priority,
                notes: draft.notes,
                taskStatus: draft.taskStatus,
                done: draft.taskStatus === 'done',
              }
            : item
        );
        persistLocalOnlyTasks(updated);
        return updated;
      });
      setNotice({
        tone: 'info',
        text: 'Task updated locally on this device (not yet saved to Supabase).',
      });
      return;
    }

    const newLocalTask: StudyTask = {
      id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      title: draft.title,
      subject: draft.subject,
      dueDate: draft.dueDate,
      dueTime: draft.dueTime,
      estimatedMinutes: draft.estimatedMinutes,
      priority: draft.priority,
      notes: draft.notes,
      taskStatus: draft.taskStatus,
      done: draft.taskStatus === 'done',
      createdAt: new Date().toISOString(),
    };
    setTasks((prev) => {
      const updated = [newLocalTask, ...prev];
      persistLocalOnlyTasks(updated);
      return updated;
    });
    setNotice({
      tone: 'info',
      text: 'Task saved on this device only. Click "Save to Supabase" once your key is configured.',
    });
  };

  const handleSaveTask = async (
    draft: TaskDraft,
    editingId?: string
  ): Promise<boolean> => {
    setSaveTaskError('');
    const payload = draftToSupabasePayload(draft);

    if (editingId) {
      const existing = tasks.find((item) => item.id === editingId);
      if (existing && !existing.remoteId) {
        // Local-only task: editing stays local unless user clicks Save to Supabase
        handleSaveLocalOnly(draft, editingId);
        return true;
      }

      if (existing?.remoteId) {
        setIsSavingTask(true);
        try {
          const response = await fetch(
            `/api/tasks/${encodeURIComponent(existing.remoteId)}`,
            {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(payload),
            }
          );
          const data = (await response.json().catch(() => ({}))) as {
            task?: SupabaseTaskRow;
            error?: string;
          };

          if (!response.ok || !data.task) {
            setSaveTaskError(
              data.error ||
                'Could not update this task in Supabase. Check table permissions and RLS policies.'
            );
            return false;
          }

          await fetchSupabaseTasks({ silentSuccess: true });
          setNotice({
            tone: 'success',
            text: `Updated "${draft.title}" in Supabase and refreshed your task list.`,
          });
          return true;
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Network error';
          setSaveTaskError(`Could not reach the server to save changes: ${msg}`);
          return false;
        } finally {
          setIsSavingTask(false);
        }
      }
    }

    // Creating a new task: ALWAYS call POST /api/tasks directly.
    setIsSavingTask(true);
    try {
      const response = await fetch('/api/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await response.json().catch(() => ({}))) as {
        configured?: boolean;
        task?: SupabaseTaskRow;
        error?: string;
      };

      if (!response.ok || !data.task || data.task.id === undefined || data.task.id === null) {
        const message =
          data.error ||
          'Supabase did not confirm the new task. Please check your key, required fields, and RLS policies.';
        setSaveTaskError(message);
        setNotice({ tone: response.status === 503 ? 'info' : 'error', text: message });
        return false;
      }

      const refreshed = await fetchSupabaseTasks({ silentSuccess: true });
      if (!refreshed) {
        const confirmedTask = mapRowToTask(data.task);
        setTasks((prev) => [confirmedTask, ...prev]);
      }

      setNotice({
        tone: 'success',
        text: `Saved "${draft.title}" to Supabase and refreshed your task list.`,
      });
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Network error';
      const errorText = `Could not reach the server to save this task: ${msg}`;
      setSaveTaskError(errorText);
      setNotice({ tone: 'error', text: errorText });
      return false;
    } finally {
      setIsSavingTask(false);
    }
  };

  const handleSyncLocalTask = async (localTask: StudyTask) => {
    if (localTask.remoteId || syncingTaskId) return;
    setSyncingTaskId(localTask.id);
    try {
      const draft = taskToDraft(localTask);
      const payload = draftToSupabasePayload(draft);
      const response = await fetch('/api/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await response.json().catch(() => ({}))) as {
        task?: SupabaseTaskRow;
        error?: string;
      };

      if (!response.ok || !data.task || data.task.id === undefined || data.task.id === null) {
        setNotice({
          tone: response.status === 503 ? 'info' : 'error',
          text:
            data.error ||
            'Could not save this local task to Supabase. Your local copy has been kept.',
        });
        return;
      }

      // Only remove the local copy AFTER Supabase confirmed insertion with a real id
      const remainingLocal = loadLocalTasks().filter((t) => t.id !== localTask.id);
      saveLocalTasks(remainingLocal);
      const refreshed = await fetchSupabaseTasks({ silentSuccess: true });
      if (!refreshed) {
        const synced = mapRowToTask(data.task);
        setTasks((prev) => [synced, ...prev.filter((t) => t.id !== localTask.id)]);
      }

      setNotice({
        tone: 'success',
        text: `Saved "${localTask.title}" to Supabase and refreshed your task list.`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Network error';
      setNotice({
        tone: 'error',
        text: `Could not reach the server to sync "${localTask.title}" (${msg}). Your local copy has been kept.`,
      });
    } finally {
      setSyncingTaskId(null);
    }
  };

  const handleToggleDone = (id: string) => {
    const existing = tasks.find((item) => item.id === id);
    if (!existing) return;

    const nextDone = !existing.done;
    const nextStatus: TaskStatus = nextDone ? 'done' : 'not started';

    if (!existing.remoteId) {
      setTasks((prev) => {
        const updated = prev.map((item) =>
          item.id === id ? { ...item, done: nextDone, taskStatus: nextStatus } : item
        );
        persistLocalOnlyTasks(updated);
        return updated;
      });
      return;
    }

    setTasks((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, done: nextDone, taskStatus: nextStatus } : item
      )
    );

    void (async () => {
      try {
        const response = await fetch(
          `/api/tasks/${encodeURIComponent(existing.remoteId!)}`,
          {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ task_status: nextStatus }),
          }
        );
        const data = (await response.json().catch(() => ({}))) as {
          task?: SupabaseTaskRow;
          error?: string;
        };
        if (!response.ok || !data.task) {
          setTasks((prev) =>
            prev.map((item) => (item.id === id ? existing : item))
          );
          setNotice({
            tone: 'error',
            text:
              data.error ||
              'Could not update task status in Supabase. Reverted to previous state.',
          });
          return;
        }
        setNotice({
          tone: 'success',
          text: nextDone
            ? `Marked "${existing.title}" as done in Supabase.`
            : `Moved "${existing.title}" back to not started in Supabase.`,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Network error';
        setTasks((prev) =>
          prev.map((item) => (item.id === id ? existing : item))
        );
        setNotice({
          tone: 'error',
          text: `Could not reach Supabase to update task status (${msg}).`,
        });
      }
    })();
  };

  const handleDeleteTask = (id: string) => {
    const existing = tasks.find((item) => item.id === id);
    if (!existing) return;

    if (!existing.remoteId) {
      setTasks((prev) => {
        const updated = prev.filter((item) => item.id !== id);
        persistLocalOnlyTasks(updated);
        return updated;
      });
      setNotice({
        tone: 'info',
        text: `Removed local task "${existing.title}".`,
      });
      return;
    }

    setTasks((prev) => prev.filter((item) => item.id !== id));

    void (async () => {
      try {
        const response = await fetch(
          `/api/tasks/${encodeURIComponent(existing.remoteId!)}`,
          { method: 'DELETE' }
        );
        const data = (await response.json().catch(() => ({}))) as {
          deleted?: boolean;
          error?: string;
        };
        if (!response.ok || !data.deleted) {
          setTasks((prev) => [existing, ...prev]);
          setNotice({
            tone: 'error',
            text:
              data.error ||
              'Could not delete this task from Supabase. Restored to your list.',
          });
          return;
        }
        setNotice({
          tone: 'success',
          text: `Deleted "${existing.title}" from Supabase.`,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Network error';
        setTasks((prev) => [existing, ...prev]);
        setNotice({
          tone: 'error',
          text: `Could not reach Supabase to delete this task (${msg}).`,
        });
      }
    })();
  };

  const handleAddHelperMessage = (message: HelperMessage) => {
    setHelperMessages((prev) => [...prev, message]);
  };

  const handleClearHelperMessages = () => {
    setHelperMessages([]);
  };

  const noticeClass =
    notice?.tone === 'success'
      ? 'border-[#B7DEC9] bg-[#E7F4ED] text-[#156B45]'
      : notice?.tone === 'error'
        ? 'border-[#F0B4AE] bg-[#FCECEB] text-[#B42318]'
        : 'border-[#D4E2F0] bg-[#EAF2FA] text-[#144A85]';

  return (
    <div className="min-h-screen bg-[#F4F8FC] text-[#10243E]">
      <TopBar
        activeScreen={activeScreen}
        onNavigate={handleNavigate}
        onOpenAddTask={handleOpenAddTask}
      />

      {notice && (
        <div role="status" className={`border-b px-5 py-3 sm:px-8 ${noticeClass}`}>
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
            <p className="text-base font-medium">{notice.text}</p>
            <div className="flex items-center gap-2 shrink-0">
              {notice.tone !== 'success' && (
                <button
                  type="button"
                  onClick={() => void fetchSupabaseTasks()}
                  className="min-h-[40px] whitespace-nowrap rounded-lg border border-current/25 bg-white px-4 py-1.5 text-sm font-semibold transition-opacity hover:opacity-90"
                >
                  Retry Sync
                </button>
              )}
              <button
                type="button"
                aria-label="Dismiss message"
                onClick={() => setNotice(null)}
                className="flex h-10 w-10 items-center justify-center rounded-lg transition-colors hover:bg-black/5"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      )}

      <main>
        {activeScreen === 'home' && (
          <HomeScreen
            tasks={tasks}
            onToggleDone={handleToggleDone}
            onNavigate={handleNavigate}
            onOpenAddTask={handleOpenAddTask}
          />
        )}

        {activeScreen === 'tasks' && (
          <MyTasksScreen
            tasks={tasks}
            isLoading={isLoadingTasks && tasks.length === 0}
            syncingTaskId={syncingTaskId}
            onToggleDone={handleToggleDone}
            onEditTask={handleOpenEditTask}
            onDeleteTask={handleDeleteTask}
            onSyncLocalTask={(task) => void handleSyncLocalTask(task)}
            onOpenAddTask={handleOpenAddTask}
          />
        )}

        {activeScreen === 'helper' && (
          <AskHelperScreen
            tasks={tasks}
            messages={helperMessages}
            onAddMessage={handleAddHelperMessage}
            onClearMessages={handleClearHelperMessages}
          />
        )}
      </main>

      <TaskFormModal
        isOpen={isTaskModalOpen}
        editingTask={editingTask}
        isSaving={isSavingTask}
        saveError={saveTaskError}
        canSaveLocalFallback
        onClose={() => {
          setIsTaskModalOpen(false);
          setEditingTask(null);
          setSaveTaskError('');
        }}
        onSave={handleSaveTask}
        onSaveLocalOnly={handleSaveLocalOnly}
      />
    </div>
  );
}
