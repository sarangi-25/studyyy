import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { X } from 'lucide-react';
import type { StudyTask, TaskDraft, TaskPriority, TaskStatus } from '../types';
import { addDaysIso, getTodayIso } from '../utils/storage';

interface TaskFormModalProps {
  isOpen: boolean;
  editingTask: StudyTask | null;
  isSaving?: boolean;
  saveError?: string;
  canSaveLocalFallback?: boolean;
  onClose: () => void;
  onSave: (draft: TaskDraft, editingId?: string) => Promise<boolean> | boolean;
  onSaveLocalOnly?: (draft: TaskDraft, editingId?: string) => void;
}

const SUGGESTED_SUBJECTS = [
  'Math',
  'Biology',
  'History',
  'English',
  'Chemistry',
  'Reading',
  'Computer Science',
];

const QUICK_MINUTES = [15, 30, 45, 60];

const PRIORITY_OPTIONS: TaskPriority[] = ['Low', 'Normal', 'High'];

const STATUS_OPTIONS: Array<{ value: TaskStatus; label: string }> = [
  { value: 'not started', label: 'Not started' },
  { value: 'in progress', label: 'In progress' },
  { value: 'done', label: 'Done' },
];

export function TaskFormModal({
  isOpen,
  editingTask,
  isSaving = false,
  saveError = '',
  canSaveLocalFallback = false,
  onClose,
  onSave,
  onSaveLocalOnly,
}: TaskFormModalProps) {
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('');
  const [dueDate, setDueDate] = useState(getTodayIso());
  const [dueTime, setDueTime] = useState('18:00');
  const [estimatedMinutes, setEstimatedMinutes] = useState('45');
  const [priority, setPriority] = useState<TaskPriority>('Normal');
  const [taskStatus, setTaskStatus] = useState<TaskStatus>('not started');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    if (editingTask) {
      setTitle(editingTask.title);
      setSubject(editingTask.subject);
      setDueDate(editingTask.dueDate || getTodayIso());
      setDueTime(editingTask.dueTime);
      setEstimatedMinutes(
        editingTask.estimatedMinutes ? String(editingTask.estimatedMinutes) : '30'
      );
      setPriority(editingTask.priority);
      setTaskStatus(editingTask.taskStatus);
      setNotes(editingTask.notes);
    } else {
      setTitle('');
      setSubject('');
      setDueDate(getTodayIso());
      setDueTime('18:00');
      setEstimatedMinutes('45');
      setPriority('Normal');
      setTaskStatus('not started');
      setNotes('');
    }
    setError('');
  }, [isOpen, editingTask]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSaving) onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, isSaving, onClose]);

  if (!isOpen) return null;

  const today = getTodayIso();
  const tomorrow = addDaysIso(1);

  const validateAndBuildDraft = (): TaskDraft | null => {
    const cleanedTitle = title.trim();
    if (!cleanedTitle) {
      setError('Topic is required. Please write what you need to work on.');
      return null;
    }

    const cleanedSubject = subject.trim();
    if (!cleanedSubject) {
      setError('Subject is required. Please enter a subject (for example Math or History).');
      return null;
    }

    const cleanedDueDate = dueDate.trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanedDueDate)) {
      setError('Due date is required. Please pick a valid date.');
      return null;
    }

    const rawMinutes = estimatedMinutes.trim();
    const parsedNum = Number(rawMinutes);
    if (!rawMinutes || !Number.isFinite(parsedNum) || !Number.isInteger(parsedNum) || parsedNum < 1 || parsedNum > 600) {
      setError('Estimated minutes is required and must be a whole number between 1 and 600.');
      return null;
    }

    setError('');
    return {
      title: cleanedTitle.slice(0, 200),
      subject: cleanedSubject.slice(0, 100),
      dueDate: cleanedDueDate,
      dueTime,
      estimatedMinutes: parsedNum,
      priority,
      notes: notes.trim().slice(0, 1000),
      taskStatus,
    };
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const draft = validateAndBuildDraft();
    if (!draft) return;

    const ok = await onSave(draft, editingTask?.id);
    if (ok) {
      onClose();
    }
  };

  const handleLocalSave = () => {
    if (!onSaveLocalOnly) return;
    const draft = validateAndBuildDraft();
    if (!draft) return;
    onSaveLocalOnly(draft, editingTask?.id);
    onClose();
  };

  const displayError = error || saveError;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#10243E]/40 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="task-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSaving) onClose();
      }}
    >
      <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-[#D4E2F0] bg-[#FFFFFF] p-6 shadow-xl sm:p-8">
        <div className="flex items-start justify-between gap-4">
          <h2
            id="task-modal-title"
            className="text-3xl font-bold tracking-tight text-[#10243E]"
          >
            {editingTask ? 'Edit Task' : 'Add a New Task'}
          </h2>
          <button
            type="button"
            disabled={isSaving}
            onClick={onClose}
            aria-label="Close form"
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#D4E2F0] text-[#455F7D] transition-colors hover:bg-[#EAF2FA] hover:text-[#10243E] disabled:opacity-50"
          >
            <X className="h-6 w-6" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} noValidate className="mt-6 space-y-5">
          <div>
            <label
              htmlFor="task-title-input"
              className="mb-2 block text-lg font-semibold text-[#10243E]"
            >
              Topic <span className="font-normal text-[#5A7491]">(required)</span>
            </label>
            <input
              id="task-title-input"
              type="text"
              autoFocus
              required
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (error) setError('');
              }}
              placeholder="Example: Finish 8 practice problems on fractions"
              maxLength={200}
              className="min-h-[54px] w-full rounded-xl border border-[#B2CBE4] bg-[#F4F8FC] px-4 py-3 text-lg text-[#10243E] placeholder:text-[#5A7491] focus:border-[#1D5FA7] focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="task-subject-input"
              className="mb-2 block text-lg font-semibold text-[#10243E]"
            >
              Subject <span className="font-normal text-[#5A7491]">(required)</span>
            </label>
            <input
              id="task-subject-input"
              type="text"
              required
              list="subject-suggestions"
              value={subject}
              onChange={(e) => {
                setSubject(e.target.value);
                if (error) setError('');
              }}
              placeholder="Example: Math, History, Biology"
              maxLength={100}
              className="min-h-[54px] w-full rounded-xl border border-[#B2CBE4] bg-[#F4F8FC] px-4 py-3 text-lg text-[#10243E] placeholder:text-[#5A7491] focus:border-[#1D5FA7] focus:bg-white focus:outline-none"
            />
            <datalist id="subject-suggestions">
              {SUGGESTED_SUBJECTS.map((subj) => (
                <option key={subj} value={subj} />
              ))}
            </datalist>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="task-due-input"
                className="mb-2 block text-lg font-semibold text-[#10243E]"
              >
                Due date <span className="font-normal text-[#5A7491]">(required)</span>
              </label>
              <input
                id="task-due-input"
                type="date"
                required
                value={dueDate}
                onChange={(e) => {
                  setDueDate(e.target.value);
                  if (error) setError('');
                }}
                className="min-h-[54px] w-full rounded-xl border border-[#B2CBE4] bg-[#F4F8FC] px-4 py-3 text-lg tabular-nums text-[#10243E] focus:border-[#1D5FA7] focus:bg-white focus:outline-none"
              />
              <div className="mt-2 flex gap-2">
                <button
                  type="button"
                  onClick={() => setDueDate(today)}
                  className={`min-h-[42px] flex-1 whitespace-nowrap rounded-lg border px-3 text-sm font-semibold transition-colors ${
                    dueDate === today
                      ? 'border-[#1D5FA7] bg-[#E6F0FA] text-[#144A85]'
                      : 'border-[#D4E2F0] bg-white text-[#455F7D] hover:bg-[#EAF2FA]'
                  }`}
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => setDueDate(tomorrow)}
                  className={`min-h-[42px] flex-1 whitespace-nowrap rounded-lg border px-3 text-sm font-semibold transition-colors ${
                    dueDate === tomorrow
                      ? 'border-[#1D5FA7] bg-[#E6F0FA] text-[#144A85]'
                      : 'border-[#D4E2F0] bg-white text-[#455F7D] hover:bg-[#EAF2FA]'
                  }`}
                >
                  Tomorrow
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="task-time-input"
                className="mb-2 block text-lg font-semibold text-[#10243E]"
              >
                Due time <span className="font-normal text-[#5A7491]">(optional)</span>
              </label>
              <input
                id="task-time-input"
                type="time"
                value={dueTime}
                onChange={(e) => setDueTime(e.target.value)}
                className="min-h-[54px] w-full rounded-xl border border-[#B2CBE4] bg-[#F4F8FC] px-4 py-3 text-lg tabular-nums text-[#10243E] focus:border-[#1D5FA7] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="task-minutes-input"
              className="mb-2 block text-lg font-semibold text-[#10243E]"
            >
              Estimated minutes <span className="font-normal text-[#5A7491]">(required)</span>
            </label>
            <div className="flex flex-wrap gap-2">
              <input
                id="task-minutes-input"
                type="number"
                required
                min={1}
                max={600}
                step={1}
                value={estimatedMinutes}
                onChange={(e) => {
                  setEstimatedMinutes(e.target.value);
                  if (error) setError('');
                }}
                placeholder="45"
                className="min-h-[52px] w-28 rounded-xl border border-[#B2CBE4] bg-[#F4F8FC] px-4 py-2.5 text-lg tabular-nums text-[#10243E] placeholder:text-[#5A7491] focus:border-[#1D5FA7] focus:bg-white focus:outline-none"
              />
              {QUICK_MINUTES.map((mins) => {
                const selected = estimatedMinutes === String(mins);
                return (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => {
                      setEstimatedMinutes(String(mins));
                      if (error) setError('');
                    }}
                    className={`min-h-[52px] whitespace-nowrap rounded-xl border px-4 text-base font-semibold tabular-nums transition-colors ${
                      selected
                        ? 'border-[#1D5FA7] bg-[#E6F0FA] text-[#144A85]'
                        : 'border-[#D4E2F0] bg-white text-[#455F7D] hover:bg-[#EAF2FA]'
                    }`}
                  >
                    {mins}m
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <span className="mb-2 block text-lg font-semibold text-[#10243E]">
              Priority <span className="font-normal text-[#5A7491]">(optional)</span>
            </span>
            <div className="grid grid-cols-3 gap-2 rounded-xl bg-[#EAF2FA] p-1.5">
              {PRIORITY_OPTIONS.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setPriority(opt)}
                  className={`min-h-[48px] whitespace-nowrap rounded-lg px-3 text-base font-semibold transition-colors ${
                    priority === opt
                      ? opt === 'High'
                        ? 'bg-white text-[#925306] shadow-sm'
                        : 'bg-white text-[#10243E] shadow-sm'
                      : 'text-[#455F7D] hover:text-[#10243E]'
                  }`}
                >
                  {opt}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="mb-2 block text-lg font-semibold text-[#10243E]">
              Status
            </span>
            <div className="grid grid-cols-3 gap-2 rounded-xl bg-[#EAF2FA] p-1.5">
              {STATUS_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setTaskStatus(opt.value)}
                  className={`min-h-[48px] whitespace-nowrap rounded-lg px-2 text-sm font-semibold transition-colors sm:px-3 sm:text-base ${
                    taskStatus === opt.value
                      ? opt.value === 'done'
                        ? 'bg-white text-[#156B45] shadow-sm'
                        : opt.value === 'in progress'
                          ? 'bg-white text-[#1D5FA7] shadow-sm'
                          : 'bg-white text-[#10243E] shadow-sm'
                      : 'text-[#455F7D] hover:text-[#10243E]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label
              htmlFor="task-notes-input"
              className="mb-2 block text-lg font-semibold text-[#10243E]"
            >
              Notes <span className="font-normal text-[#5A7491]">(optional)</span>
            </label>
            <textarea
              id="task-notes-input"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Show each step clearly and check the last two answers."
              maxLength={1000}
              className="w-full resize-none rounded-xl border border-[#B2CBE4] bg-[#F4F8FC] px-4 py-3 text-lg leading-relaxed text-[#10243E] placeholder:text-[#5A7491] focus:border-[#1D5FA7] focus:bg-white focus:outline-none"
            />
          </div>

          {displayError && (
            <div
              className="space-y-3 rounded-xl border border-[#F0B4AE] bg-[#FCECEB] px-4 py-3.5 text-base font-medium text-[#B42318]"
              role="alert"
            >
              <p>{displayError}</p>
              {canSaveLocalFallback && saveError && onSaveLocalOnly && (
                <button
                  type="button"
                  onClick={handleLocalSave}
                  className="min-h-[44px] whitespace-nowrap rounded-lg border border-[#D99B95] bg-white px-4 py-2 text-sm font-semibold text-[#912018] transition-colors hover:bg-[#FFF5F5]"
                >
                  Keep on this device for now
                </button>
              )}
            </div>
          )}

          <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              disabled={isSaving}
              onClick={onClose}
              className="min-h-[54px] whitespace-nowrap rounded-xl border border-[#D4E2F0] bg-white px-7 py-3 text-lg font-semibold text-[#455F7D] transition-colors hover:bg-[#EAF2FA] hover:text-[#10243E] disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="min-h-[54px] whitespace-nowrap rounded-xl bg-[#1D5FA7] px-8 py-3 text-lg font-semibold text-white transition-colors hover:bg-[#164B86] active:scale-[0.99] disabled:opacity-60"
            >
              {isSaving
                ? 'Saving to Supabase...'
                : editingTask
                  ? 'Save Changes'
                  : 'Save Task'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
