import { useMemo, useState } from 'react';
import { Check, CloudUpload, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import type { StudyTask, TaskFilter } from '../types';
import {
  formatMinutes,
  formatReadableDate,
  formatReadableTime,
  formatStatusLabel,
  getTodayIso,
  isOverdue,
} from '../utils/storage';

interface MyTasksScreenProps {
  tasks: StudyTask[];
  isLoading?: boolean;
  syncingTaskId?: string | null;
  onToggleDone: (id: string) => void;
  onEditTask: (task: StudyTask) => void;
  onDeleteTask: (id: string) => void;
  onSyncLocalTask: (task: StudyTask) => void;
  onOpenAddTask: () => void;
}

const FILTER_OPTIONS: Array<{ id: TaskFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'todo', label: 'To Do' },
  { id: 'today', label: 'Due Today' },
  { id: 'done', label: 'Done' },
];

export function MyTasksScreen({
  tasks,
  isLoading = false,
  syncingTaskId = null,
  onToggleDone,
  onEditTask,
  onDeleteTask,
  onSyncLocalTask,
  onOpenAddTask,
}: MyTasksScreenProps) {
  const [filter, setFilter] = useState<TaskFilter>('all');
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const todayIso = getTodayIso();

  const subjects = useMemo(() => {
    const set = new Set<string>();
    tasks.forEach((t) => {
      if (t.subject) set.add(t.subject);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [tasks]);

  const counts = useMemo(() => {
    return {
      all: tasks.length,
      todo: tasks.filter((t) => !t.done).length,
      today: tasks.filter((t) => !t.done && t.dueDate === todayIso).length,
      done: tasks.filter((t) => t.done).length,
    };
  }, [tasks, todayIso]);

  const priorityRank = (priority: StudyTask['priority']) =>
    priority === 'High' ? 0 : priority === 'Normal' ? 1 : 2;

  const visibleTasks = useMemo(() => {
    const q = query.trim().toLowerCase();
    return tasks
      .filter((t) => {
        if (filter === 'todo' && t.done) return false;
        if (filter === 'today' && (t.done || t.dueDate !== todayIso)) return false;
        if (filter === 'done' && !t.done) return false;
        if (subjectFilter !== 'all' && t.subject !== subjectFilter) return false;
        if (q) {
          const haystack = `${t.title} ${t.subject} ${t.notes}`.toLowerCase();
          if (!haystack.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (a.done !== b.done) return a.done ? 1 : -1;
        const dateA = a.dueDate || '9999-12-31';
        const dateB = b.dueDate || '9999-12-31';
        if (dateA !== dateB) return dateA.localeCompare(dateB);
        const timeA = a.dueTime || '23:59';
        const timeB = b.dueTime || '23:59';
        if (timeA !== timeB) return timeA.localeCompare(timeB);
        if (a.priority !== b.priority) return priorityRank(a.priority) - priorityRank(b.priority);
        return b.createdAt.localeCompare(a.createdAt);
      });
  }, [tasks, filter, subjectFilter, query, todayIso]);

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-5 pt-8 pb-24 sm:px-8 sm:pt-12 md:pb-16">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-4xl font-bold tracking-tight text-[#10243E]">
            My Tasks
          </h1>
          <p className="mt-2 text-lg text-[#455F7D]">
            Check off each task as you finish. Track due times, minutes, and priority in one calm place.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenAddTask}
          className="inline-flex min-h-[54px] shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#1D5FA7] px-7 py-3 text-lg font-semibold text-white transition-colors hover:bg-[#164B86] active:scale-[0.99]"
        >
          <Plus className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span>Add New Task</span>
        </button>
      </div>

      <section
        aria-label="Filter tasks"
        className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between"
      >
        <div
          role="group"
          aria-label="Task status filter"
          className="flex flex-wrap gap-1.5 rounded-xl bg-[#EAF2FA] p-1.5"
        >
          {FILTER_OPTIONS.map((opt) => {
            const active = filter === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFilter(opt.id)}
                className={`min-h-[48px] whitespace-nowrap rounded-lg px-4 py-2 text-base font-semibold transition-colors sm:px-5 ${
                  active
                    ? 'bg-white text-[#1D5FA7] shadow-sm'
                    : 'text-[#455F7D] hover:text-[#10243E]'
                }`}
              >
                {opt.label}{' '}
                <span className="tabular-nums opacity-75">({counts[opt.id]})</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1 sm:w-64">
            <Search
              className="pointer-events-none absolute top-1/2 left-4 h-5 w-5 -translate-y-1/2 text-[#5A7491]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search tasks..."
              aria-label="Search tasks"
              className="min-h-[52px] w-full rounded-xl border border-[#B2CBE4] bg-white pr-4 pl-12 text-base text-[#10243E] placeholder:text-[#5A7491] focus:border-[#1D5FA7] focus:outline-none"
            />
          </div>

          <select
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
            aria-label="Filter by subject"
            className="min-h-[52px] rounded-xl border border-[#B2CBE4] bg-white px-4 text-base font-medium text-[#10243E] focus:border-[#1D5FA7] focus:outline-none"
          >
            <option value="all">All subjects</option>
            {subjects.map((subj) => (
              <option key={subj} value={subj}>
                {subj}
              </option>
            ))}
          </select>
        </div>
      </section>

      {isLoading ? (
        <div className="divide-y divide-[#D4E2F0] overflow-hidden rounded-2xl border border-[#D4E2F0] bg-[#FFFFFF]">
          {[1, 2, 3].map((row) => (
            <div key={row} className="flex items-center gap-4 p-6">
              <div className="h-12 w-12 shrink-0 animate-pulse rounded-xl bg-[#EAF2FA]" />
              <div className="flex-1 space-y-2.5">
                <div className="h-5 w-2/3 animate-pulse rounded bg-[#EAF2FA]" />
                <div className="h-4 w-1/2 animate-pulse rounded bg-[#F0F5FB]" />
              </div>
            </div>
          ))}
        </div>
      ) : visibleTasks.length === 0 ? (
        <div className="rounded-2xl border border-[#D4E2F0] bg-[#FFFFFF] p-10 text-center sm:p-14">
          <h2 className="text-2xl font-bold text-[#10243E]">
            {tasks.length === 0
              ? 'Your study list is empty'
              : 'No tasks match this view'}
          </h2>
          <p className="mx-auto mt-2 max-w-md text-lg text-[#455F7D]">
            {tasks.length === 0
              ? 'Add your first homework task, quiz, or reading goal to get started.'
              : 'Try choosing a different filter or clear your search box.'}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            {tasks.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setFilter('all');
                  setSubjectFilter('all');
                  setQuery('');
                }}
                className="min-h-[52px] whitespace-nowrap rounded-xl border border-[#B2CBE4] bg-white px-6 py-3 text-lg font-semibold text-[#144A85] transition-colors hover:bg-[#E6F0FA]"
              >
                Show All Tasks
              </button>
            )}
            <button
              type="button"
              onClick={onOpenAddTask}
              className="inline-flex min-h-[52px] items-center gap-2 whitespace-nowrap rounded-xl bg-[#1D5FA7] px-7 py-3 text-lg font-semibold text-white transition-colors hover:bg-[#164B86]"
            >
              <Plus className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span>Add a Task</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="divide-y divide-[#D4E2F0] overflow-hidden rounded-2xl border border-[#D4E2F0] bg-[#FFFFFF]">
          {visibleTasks.map((task) => {
            const overdue = isOverdue(task, todayIso);
            const isConfirming = confirmDeleteId === task.id;
            const isSyncingThis = syncingTaskId === task.id;
            const timeText = formatReadableTime(task.dueTime);
            const datePart = task.done
              ? 'Done'
              : overdue
                ? 'Overdue'
                : formatReadableDate(task.dueDate);
            const dueLabel = !task.done && timeText ? `${datePart} at ${timeText}` : datePart;
            const estLabel = formatMinutes(task.estimatedMinutes);

            return (
              <article
                key={task.id}
                className={`p-5 transition-colors sm:p-6 ${
                  task.done ? 'bg-[#F8FBFE]' : 'bg-[#FFFFFF]'
                }`}
              >
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  <div className="flex min-w-0 flex-1 items-start gap-4">
                    <button
                      type="button"
                      onClick={() => onToggleDone(task.id)}
                      aria-label={
                        task.done
                          ? `Mark "${task.title}" as not started`
                          : `Mark "${task.title}" as done`
                      }
                      aria-pressed={task.done}
                      className={`mt-0.5 flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border-2 transition-colors ${
                        task.done
                          ? 'border-[#156B45] bg-[#156B45] text-white'
                          : 'border-[#9BB7D4] bg-[#F4F8FC] text-transparent hover:border-[#1D5FA7] hover:bg-[#E6F0FA] hover:text-[#1D5FA7]'
                      }`}
                    >
                      <Check className="h-6 w-6" aria-hidden="true" />
                    </button>

                    <div className="min-w-0 flex-1">
                      <h2
                        className={`text-xl font-semibold ${
                          task.done
                            ? 'text-[#5A7491] line-through'
                            : 'text-[#10243E]'
                        }`}
                      >
                        {task.title}
                      </h2>

                      <p className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-base text-[#455F7D]">
                        <span>{task.subject || 'General'}</span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={
                            task.done
                              ? 'font-semibold text-[#156B45]'
                              : overdue
                                ? 'font-semibold text-[#B42318]'
                                : task.dueDate === todayIso
                                  ? 'font-semibold text-[#925306]'
                                  : ''
                          }
                        >
                          {dueLabel}
                        </span>
                        {estLabel && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">{estLabel}</span>
                          </>
                        )}
                        {!task.done && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span
                              className={
                                task.priority === 'High'
                                  ? 'font-semibold text-[#925306]'
                                  : ''
                              }
                            >
                              {task.priority} priority
                            </span>
                            <span aria-hidden="true">·</span>
                            <span
                              className={
                                task.taskStatus === 'in progress'
                                  ? 'font-semibold text-[#1D5FA7]'
                                  : ''
                              }
                            >
                              {formatStatusLabel(task.taskStatus)}
                            </span>
                          </>
                        )}
                        {!task.remoteId && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-medium text-[#5A7491]">
                              Saved locally
                            </span>
                          </>
                        )}
                      </p>

                      {task.notes && (
                        <p className="mt-2 max-w-2xl text-base leading-relaxed text-[#455F7D]">
                          {task.notes}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 pl-16 lg:shrink-0 lg:pl-0">
                    {isConfirming ? (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteTask(task.id);
                            setConfirmDeleteId(null);
                          }}
                          className="min-h-[48px] whitespace-nowrap rounded-xl bg-[#B42318] px-5 py-2.5 text-base font-semibold text-white transition-colors hover:bg-[#912018]"
                        >
                          Confirm Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="min-h-[48px] whitespace-nowrap rounded-xl border border-[#D4E2F0] bg-white px-5 py-2.5 text-base font-semibold text-[#455F7D] transition-colors hover:bg-[#EAF2FA]"
                        >
                          Keep
                        </button>
                      </>
                    ) : (
                      <>
                        {!task.remoteId && (
                          <button
                            type="button"
                            disabled={isSyncingThis}
                            onClick={() => onSyncLocalTask(task)}
                            className="inline-flex min-h-[48px] items-center gap-2 whitespace-nowrap rounded-xl border border-[#1D5FA7] bg-[#E6F0FA] px-4 py-2.5 text-base font-semibold text-[#144A85] transition-colors hover:bg-[#D5E6F7] disabled:opacity-60"
                          >
                            <CloudUpload className="h-4 w-4 shrink-0" aria-hidden="true" />
                            <span>{isSyncingThis ? 'Syncing...' : 'Save to Supabase'}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onEditTask(task)}
                          className="inline-flex min-h-[48px] items-center gap-2 whitespace-nowrap rounded-xl border border-[#D4E2F0] bg-white px-4 py-2.5 text-base font-semibold text-[#144A85] transition-colors hover:border-[#1D5FA7] hover:bg-[#E6F0FA]"
                        >
                          <Pencil className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(task.id)}
                          aria-label={`Delete "${task.title}"`}
                          className="inline-flex min-h-[48px] items-center gap-2 whitespace-nowrap rounded-xl border border-[#D4E2F0] bg-white px-4 py-2.5 text-base font-semibold text-[#455F7D] transition-colors hover:border-[#F0B4AE] hover:bg-[#FCECEB] hover:text-[#B42318]"
                        >
                          <Trash2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span>Delete</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
