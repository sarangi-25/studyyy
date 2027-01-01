import { Home, CheckSquare, MessageSquareText, Plus } from 'lucide-react';
import type { ScreenId } from '../types';

interface TopBarProps {
  activeScreen: ScreenId;
  onNavigate: (screen: ScreenId) => void;
  onOpenAddTask: () => void;
}

const NAV_ITEMS: Array<{ id: ScreenId; label: string }> = [
  { id: 'home', label: 'Home' },
  { id: 'tasks', label: 'My Tasks' },
  { id: 'helper', label: 'Ask the Helper' },
];

export function TopBar({ activeScreen, onNavigate, onOpenAddTask }: TopBarProps) {
  return (
    <>
      <header className="sticky top-0 z-30 border-b border-[#D4E2F0] bg-[#FFFFFF]/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-5 py-3.5 sm:px-8">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="whitespace-nowrap shrink-0 font-[Outfit,sans-serif] text-2xl font-bold tracking-tight text-[#10243E] transition-colors hover:text-[#1D5FA7]"
          >
            Steady Study
          </button>

          <nav
            aria-label="Main navigation"
            className="hidden items-center gap-8 md:flex"
          >
            {NAV_ITEMS.map((item) => {
              const isActive = activeScreen === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`relative whitespace-nowrap shrink-0 py-2 text-lg font-semibold transition-colors ${
                    isActive
                      ? 'text-[#1D5FA7]'
                      : 'text-[#455F7D] hover:text-[#10243E]'
                  }`}
                >
                  {item.label}
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute right-0 bottom-0 left-0 h-[3px] rounded-full bg-[#1D5FA7]"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={onOpenAddTask}
            className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#1D5FA7] px-5 py-2.5 text-base font-semibold text-white transition-colors hover:bg-[#164B86] active:scale-[0.99] sm:text-lg"
          >
            <Plus className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>Add Task</span>
          </button>
        </div>
      </header>

      <nav
        aria-label="Mobile navigation"
        className="fixed right-0 bottom-0 left-0 z-30 border-t border-[#D4E2F0] bg-[#FFFFFF] md:hidden"
      >
        <div className="mx-auto grid max-w-md grid-cols-3">
          {NAV_ITEMS.map((item) => {
            const isActive = activeScreen === item.id;
            const Icon =
              item.id === 'home'
                ? Home
                : item.id === 'tasks'
                  ? CheckSquare
                  : MessageSquareText;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`flex min-h-[60px] flex-col items-center justify-center gap-1 px-2 py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
                  isActive
                    ? 'text-[#1D5FA7]'
                    : 'text-[#455F7D] hover:text-[#10243E]'
                }`}
              >
                <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}
