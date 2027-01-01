import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { BookOpen, Loader2, Send, Trash2 } from 'lucide-react';
import type { HelperMessage, StudyTask } from '../types';
import { getTodayIso } from '../utils/storage';
import { SafeFormattedText } from './SafeFormattedText';

interface AskHelperScreenProps {
  tasks: StudyTask[];
  messages: HelperMessage[];
  onAddMessage: (message: HelperMessage) => void;
  onClearMessages: () => void;
}

const HELPER_MARK_SRC = '/src/assets/images/helper_calm_mark_1798775683580.jpg';

const STARTER_PROMPTS = [
  'Help me plan my study time for today.',
  'Break my next task into small, easy steps.',
  'How can I focus for 25 minutes without getting distracted?',
  'Give me a calm evening review checklist.',
];

export function AskHelperScreen({
  tasks,
  messages,
  onAddMessage,
  onClearMessages,
}: AskHelperScreenProps) {
  const [question, setQuestion] = useState('');
  const [includeTasks, setIncludeTasks] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [markFailed, setMarkFailed] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  const threadEndRef = useRef<HTMLDivElement | null>(null);
  const openTaskCount = tasks.filter((t) => !t.done).length;

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, isLoading]);

  const sendQuestion = async (rawText: string) => {
    const cleaned = rawText.trim();
    if (!cleaned || isLoading) return;

    setError('');
    setConfirmClear(false);

    const userMsg: HelperMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: cleaned,
      createdAt: new Date().toISOString(),
    };
    onAddMessage(userMsg);
    setQuestion('');
    setIsLoading(true);

    try {
      const response = await fetch('/api/helper', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: cleaned,
          includeTasks,
          today: getTodayIso(),
          history: messages.slice(-8).map((m) => ({
            role: m.role,
            text: m.text,
          })),
          tasks: includeTasks
            ? tasks.map((t) => ({
                title: t.title,
                subject: t.subject,
                dueDate: t.dueDate,
                dueTime: t.dueTime,
                estimatedMinutes: t.estimatedMinutes,
                priority: t.priority,
                taskStatus: t.taskStatus,
                done: t.done,
              }))
            : [],
        }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        reply?: string;
        error?: string;
      };

      if (!response.ok || !data.reply) {
        setError(
          data.error ||
            'The study helper could not answer right now. Please try again.'
        );
        return;
      }

      const helperMsg: HelperMessage = {
        id: `h-${Date.now()}`,
        role: 'helper',
        text: data.reply,
        createdAt: new Date().toISOString(),
      };
      onAddMessage(helperMsg);
    } catch {
      setError(
        'Could not reach the study helper. Please check your connection and try again.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendQuestion(question);
  };

  return (
    <div className="mx-auto max-w-4xl space-y-8 px-5 pt-8 pb-24 sm:px-8 sm:pt-12 md:pb-16">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <div className="h-16 w-16 shrink-0 overflow-hidden rounded-2xl border border-[#D4E2F0] bg-[#EAF2FA]">
            {!markFailed ? (
              <img
                src={HELPER_MARK_SRC}
                alt="Calm open blue notebook illustration"
                referrerPolicy="no-referrer"
                onError={() => setMarkFailed(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-[#1D5FA7]">
                <BookOpen className="h-8 w-8" aria-hidden="true" />
              </div>
            )}
          </div>
          <div>
            <h1 className="text-4xl font-bold tracking-tight text-[#10243E]">
              Ask the Helper
            </h1>
            <p className="mt-1 text-lg text-[#455F7D]">
              Get a calm plan, break down a big task, or ask a study question.
            </p>
          </div>
        </div>

        {messages.length > 0 && (
          <div className="flex items-center gap-2 shrink-0">
            {confirmClear ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    onClearMessages();
                    setConfirmClear(false);
                    setError('');
                  }}
                  className="min-h-[48px] whitespace-nowrap rounded-xl bg-[#B42318] px-4 py-2 text-base font-semibold text-white transition-colors hover:bg-[#912018]"
                >
                  Clear All
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="min-h-[48px] whitespace-nowrap rounded-xl border border-[#D4E2F0] bg-white px-4 py-2 text-base font-semibold text-[#455F7D] hover:bg-[#EAF2FA]"
                >
                  Cancel
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="inline-flex min-h-[48px] items-center gap-2 whitespace-nowrap rounded-xl border border-[#D4E2F0] bg-white px-4 py-2 text-base font-semibold text-[#455F7D] transition-colors hover:bg-[#EAF2FA] hover:text-[#10243E]"
              >
                <Trash2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Clear</span>
              </button>
            )}
          </div>
        )}
      </div>

      <section className="rounded-2xl border border-[#D4E2F0] bg-[#FFFFFF] p-5 sm:p-8">
        {messages.length === 0 ? (
          <div className="space-y-6">
            <div>
              <h2 className="text-2xl font-bold text-[#10243E]">
                Quick ideas to start
              </h2>
              <p className="mt-1 text-lg text-[#455F7D]">
                Tap any question below, or type your own at the bottom.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {STARTER_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={isLoading}
                  onClick={() => void sendQuestion(prompt)}
                  className="flex min-h-[68px] items-center rounded-xl border border-[#D4E2F0] bg-[#F4F8FC] px-5 py-4 text-left text-lg font-medium leading-snug text-[#10243E] transition-colors hover:border-[#1D5FA7] hover:bg-[#E6F0FA] disabled:opacity-60"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={
                  msg.role === 'user' ? 'flex justify-end' : 'flex justify-start'
                }
              >
                <div
                  className={
                    msg.role === 'user'
                      ? 'max-w-[85%] rounded-2xl bg-[#1D5FA7] px-5 py-4 text-lg leading-relaxed text-white'
                      : 'w-full rounded-2xl bg-[#F4F8FC] px-5 py-5 sm:px-6'
                  }
                >
                  {msg.role === 'user' ? (
                    <p className="whitespace-pre-wrap">{msg.text}</p>
                  ) : (
                    <div>
                      <p className="mb-2 text-sm font-semibold text-[#1D5FA7]">
                        Study Helper
                      </p>
                      <SafeFormattedText text={msg.text} />
                    </div>
                  )}
                </div>
              </div>
            ))}

            {isLoading && (
              <div className="flex items-center gap-3 rounded-2xl bg-[#F4F8FC] px-5 py-5 text-lg font-medium text-[#455F7D]">
                <Loader2 className="h-5 w-5 animate-spin text-[#1D5FA7]" aria-hidden="true" />
                <span>Thinking through a calm plan for you...</span>
              </div>
            )}

            <div ref={threadEndRef} />
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mt-6 rounded-xl border border-[#F0B4AE] bg-[#FCECEB] px-5 py-4 text-base font-medium text-[#B42318]"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-8 space-y-4 border-t border-[#D4E2F0] pt-6">
          <div className="flex items-center justify-between gap-4">
            <label
              htmlFor="helper-question-input"
              className="text-lg font-semibold text-[#10243E]"
            >
              Your question
            </label>

            <button
              type="button"
              role="switch"
              aria-checked={includeTasks}
              onClick={() => setIncludeTasks((prev) => !prev)}
              className={`min-h-[44px] whitespace-nowrap rounded-xl border px-4 py-2 text-sm font-semibold transition-colors sm:text-base ${
                includeTasks
                  ? 'border-[#1D5FA7] bg-[#E6F0FA] text-[#144A85]'
                  : 'border-[#D4E2F0] bg-white text-[#455F7D] hover:bg-[#EAF2FA]'
              }`}
            >
              {includeTasks
                ? `Using my ${openTaskCount} open ${openTaskCount === 1 ? 'task' : 'tasks'}`
                : 'Not using my tasks'}
            </button>
          </div>

          <textarea
            id="helper-question-input"
            rows={3}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void sendQuestion(question);
              }
            }}
            placeholder="Ask anything about planning your study time or understanding a topic..."
            maxLength={1200}
            className="w-full resize-none rounded-xl border border-[#B2CBE4] bg-[#F4F8FC] px-4 py-3.5 text-lg leading-relaxed text-[#10243E] placeholder:text-[#5A7491] focus:border-[#1D5FA7] focus:bg-white focus:outline-none"
          />

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-[#5A7491]">
              Press Enter to send, or Shift + Enter for a new line.
            </p>
            <button
              type="submit"
              disabled={isLoading || !question.trim()}
              className="inline-flex min-h-[54px] shrink-0 items-center justify-center gap-2.5 whitespace-nowrap rounded-xl bg-[#1D5FA7] px-8 py-3.5 text-lg font-semibold text-white transition-colors hover:bg-[#164B86] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Send className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span>{isLoading ? 'Sending...' : 'Send Question'}</span>
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
