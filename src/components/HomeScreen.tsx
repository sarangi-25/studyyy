import { useState } from 'react';
import { ArrowRight, Check, BookOpen, Plus, MessageSquareText } from 'lucide-react';
import type { ScreenId, StudyTask } from '../types';
import {
  formatMinutes,
  formatReadableDate,
  formatReadableTime,
  formatStatusLabel,
  getTodayIso,
  isOverdue,
} from '../utils/storage';

interface HomeScreenProps {
  tasks: StudyTask[];
  onToggleDone: (id: string) => void;
  onNavigate: (screen: ScreenId) => void;
  onOpenAddTask: () => void;
}

const BANNER_SRC = '/src/assets/images/study_calm_banner_1798775682877.jpg';

export function HomeScreen({
  tasks,
  onToggleDone,
  onNavigate,
  onOpenAddTask,
}: HomeScreenProps) {
  const [bannerFailed, setBannerFailed] = useState(false);

  const todayIso = getTodayIso();
  const formattedToday = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });

  const dueTodayTasks = tasks.filter((t) => !t.done && t.dueDate === todayIso);
  const overdueTasks = tasks.filter((t) => isOverdue(t, todayIso));
  const upcomingTasks = tasks.filter((t) => !t.done && (!t.dueDate || t.dueDate > todayIso));
  const doneTasks = tasks.filter((t) => t.done);

  const priorityRank = (priority: StudyTask['priority']) =>
    priority === 'High' ? 0 : priority === 'Normal' ? 1 : 2;

  const nextUp = [...tasks]
    .filter((t) => !t.done)
    .sort((a, b) => {
      const dateA = a.dueDate || '9999-12-31';
      const dateB = b.dueDate || '9999-12-31';
      if (dateA !== dateB) return dateA.localeCompare(dateB);
      const timeA = a.dueTime || '23:59';
      const timeB = b.dueTime || '23:59';
      if (timeA !== timeB) return timeA.localeCompare(timeB);
      if (a.priority !== b.priority) return priorityRank(a.priority) - priorityRank(b.priority);
      return a.createdAt.localeCompare(b.createdAt);
    })
    .slice(0, 4);

  const todaySummary =
    dueTodayTasks.length + overdueTasks.length === 0
      ? 'You are all caught up for today. Take a calm breath or plan ahead.'
      : overdueTasks.length > 0
        ? `You have ${overdueTasks.length} overdue and ${dueTodayTasks.length} due today. Start with one small step.`
        : dueTodayTasks.length === 1
          ? 'You have 1 task due today. Focus on finishing that one step.'
          : `You have ${dueTodayTasks.length} tasks due today. Take them one at a time.`;

  return (
    <div className="mx-auto max-w-6xl space-y-10 px-5 pt-8 pb-24 sm:px-8 sm:pt-12 md:pb-16">
      <section className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
        <div className="flex flex-col justify-center lg:col-span-7">
          <p className="text-lg font-medium text-[#455F7D]">{formattedToday}</p>
          <h1 className="mt-2 text-4xl leading-tight font-bold tracking-tight text-[#10243E] sm:text-5xl">
            Stay steady and on track.
          </h1>
          <p className="mt-4 max-w-xl text-xl leading-relaxed text-[#455F7D]">
            {todaySummary}
          </p>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            <button
              type="button"
              onClick={onOpenAddTask}
              className="inline-flex min-h-[56px] items-center justify-center gap-2.5 whitespace-nowrap rounded-xl bg-[#1D5FA7] px-7 py-3.5 text-lg font-semibold text-white transition-colors hover:bg-[#164B86] active:scale-[0.99]"
            >
              <Plus className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span>Add a Task</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('helper')}
              className="inline-flex min-h-[56px] items-center justify-center gap-2.5 whitespace-nowrap rounded-xl border border-[#B2CBE4] bg-[#FFFFFF] px-7 py-3.5 text-lg font-semibold text-[#144A85] transition-colors hover:bg-[#E6F0FA] active:scale-[0.99]"
            >
              <MessageSquareText className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span>Ask the Helper</span>
            </button>
          </div>
        </div>

        <div className="overflow-hidden rounded-2xl border border-[#D4E2F0] bg-[#EAF2FA] lg:col-span-5">
          {!bannerFailed ? (
            <img
              src={BANNER_SRC}
              alt="A calm sunlit study desk with an open notebook, navy pen, and warm mug beside a window"
              referrerPolicy="no-referrer"
              onError={() => setBannerFailed(true)}
              className="h-64 w-full object-cover lg:h-full"
            />
          ) : (
            <div className="flex h-64 flex-col items-center justify-center gap-3 bg-gradient-to-br from-[#EAF2FA] to-[#D4E2F0] p-8 text-center lg:h-full">
              <BookOpen className="h-12 w-12 text-[#1D5FA7]" aria-hidden="true" />
              <p className="text-lg font-semibold text-[#10243E]">Quiet Space to Focus</p>
            </div>
          )}
        </div>
      </section>

      <section
        aria-label="Study progress summary"
        className="grid grid-cols-1 gap-4 sm:grid-cols-3 sm:gap-6"
      >
        <button
          type="button"
          onClick={() => onNavigate('tasks')}
          className="flex flex-col items-start rounded-2xl border border-[#D4E2F0] bg-[#FFFFFF] p-6 text-left transition-colors hover:border-[#1D5FA7] hover:bg-[#FBFDFF]"
        >
          <span className="text-lg font-medium text-[#455F7D]">Due today</span>
          <span className="mt-2 font-[Outfit,sans-serif] text-5xl font-bold tabular-nums text-[#1D5FA7]">
            {dueTodayTasks.length}
          </span>
          <span className="mt-2 text-base text-[#5A7491]">
            {overdueTasks.length > 0
              ? `${overdueTasks.length} overdue`
              : 'No overdue tasks'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('tasks')}
          className="flex flex-col items-start rounded-2xl border border-[#D4E2F0] bg-[#FFFFFF] p-6 text-left transition-colors hover:border-[#1D5FA7] hover:bg-[#FBFDFF]"
        >
          <span className="text-lg font-medium text-[#455F7D]">Coming up</span>
          <span className="mt-2 font-[Outfit,sans-serif] text-5xl font-bold tabular-nums text-[#10243E]">
            {upcomingTasks.length}
          </span>
          <span className="mt-2 text-base text-[#5A7491]">
            Scheduled after today
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('tasks')}
          className="flex flex-col items-start rounded-2xl border border-[#D4E2F0] bg-[#FFFFFF] p-6 text-left transition-colors hover:border-[#1D5FA7] hover:bg-[#FBFDFF]"
        >
          <span className="text-lg font-medium text-[#455F7D]">Done</span>
          <span className="mt-2 font-[Outfit,sans-serif] text-5xl font-bold tabular-nums text-[#156B45]">
            {doneTasks.length}
          </span>
          <span className="mt-2 text-base text-[#5A7491]">
            {tasks.length === 0
              ? 'Ready to begin'
              : `Out of ${tasks.length} total`}
          </span>
        </button>
      </section>

      <section aria-labelledby="next-up-heading">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
          <h2
            id="next-up-heading"
            className="text-3xl font-bold tracking-tight text-[#10243E]"
          >
            Next Up
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('tasks')}
            className="inline-flex min-h-[48px] items-center gap-2 whitespace-nowrap rounded-xl px-4 py-2 text-lg font-semibold text-[#1D5FA7] transition-colors hover:bg-[#E6F0FA]"
          >
            <span>See all tasks</span>
            <ArrowRight className="h-5 w-5 shrink-0" aria-hidden="true" />
          </button>
        </div>

        {nextUp.length === 0 ? (
          <div className="rounded-2xl border border-[#D4E2F0] bg-[#FFFFFF] p-8 text-center sm:p-12">
            <h3 className="text-2xl font-semibold text-[#10243E]">
              Everything on your list is finished
            </h3>
            <p className="mx-auto mt-2 max-w-md text-lg text-[#455F7D]">
              Enjoy the calm moment, or add your next assignment whenever you are ready.
            </p>
            <button
              type="button"
              onClick={onOpenAddTask}
              className="mt-6 inline-flex min-h-[54px] items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#1D5FA7] px-7 py-3 text-lg font-semibold text-white transition-colors hover:bg-[#164B86]"
            >
              <Plus className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span>Add a Task</span>
            </button>
          </div>
        ) : (
          <div className="divide-y divide-[#D4E2F0] overflow-hidden rounded-2xl border border-[#D4E2F0] bg-[#FFFFFF]">
            {nextUp.map((task) => {
              const overdue = isOverdue(task, todayIso);
              const timeText = formatReadableTime(task.dueTime);
              const datePart = overdue ? 'Overdue' : formatReadableDate(task.dueDate);
              const dueLabel = timeText ? `${datePart} at ${timeText}` : datePart;
              const estLabel = formatMinutes(task.estimatedMinutes);

              return (
                <div
                  key={task.id}
                  className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6"
                >
                  <div className="min-w-0 flex-1">
                    <h3 className="text-xl font-semibold text-[#10243E]">
                      {task.title}
                    </h3>
                    <p className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-base text-[#455F7D]">
                      <span>{task.subject || 'General'}</span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={
                          overdue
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
                      {task.priority === 'High' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-[#925306]">
                            High priority
                          </span>
                        </>
                      )}
                      {task.taskStatus === 'in progress' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-[#1D5FA7]">
                            {formatStatusLabel(task.taskStatus)}
                          </span>
                        </>
                      )}
                      {!task.remoteId && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#5A7491]">Saved locally</span>
                        </>
                      )}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onToggleDone(task.id)}
                    className="inline-flex min-h-[52px] shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-[#B2CBE4] bg-[#F4F8FC] px-6 py-3 text-base font-semibold text-[#144A85] transition-colors hover:border-[#1D5FA7] hover:bg-[#E6F0FA]"
                  >
                    <Check className="h-5 w-5 shrink-0" aria-hidden="true" />
                    <span>Mark Done</span>
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
