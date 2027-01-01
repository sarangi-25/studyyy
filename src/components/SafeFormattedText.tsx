import type { ReactNode } from 'react';

interface SafeFormattedTextProps {
  text: string;
}

function renderInlineBold(line: string, keyPrefix: string): ReactNode[] {
  const parts = line.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={`${keyPrefix}-${idx}`} className="font-semibold text-[#10243E]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <span key={`${keyPrefix}-${idx}`}>{part}</span>;
  });
}

export function SafeFormattedText({ text }: SafeFormattedTextProps) {
  const lines = text.split('\n');
  const blocks: ReactNode[] = [];
  let listItems: { type: 'ul' | 'ol'; items: string[] } | null = null;

  const flushList = (keyIdx: number) => {
    if (!listItems) return;
    if (listItems.type === 'ul') {
      blocks.push(
        <ul key={`list-${keyIdx}`} className="my-3 list-disc space-y-2 pl-6">
          {listItems.items.map((item, idx) => (
            <li key={`li-${keyIdx}-${idx}`} className="leading-relaxed">
              {renderInlineBold(item, `ul-${keyIdx}-${idx}`)}
            </li>
          ))}
        </ul>
      );
    } else {
      blocks.push(
        <ol key={`list-${keyIdx}`} className="my-3 list-decimal space-y-2 pl-6">
          {listItems.items.map((item, idx) => (
            <li key={`li-${keyIdx}-${idx}`} className="leading-relaxed">
              {renderInlineBold(item, `ol-${keyIdx}-${idx}`)}
            </li>
          ))}
        </ol>
      );
    }
    listItems = null;
  };

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trim();
    if (!line) {
      flushList(idx);
      return;
    }

    const bulletMatch = line.match(/^[-*•]\s+(.+)/);
    const numberMatch = line.match(/^\d+[.)]\s+(.+)/);

    if (bulletMatch) {
      if (!listItems || listItems.type !== 'ul') {
        flushList(idx);
        listItems = { type: 'ul', items: [] };
      }
      listItems.items.push(bulletMatch[1]);
      return;
    }

    if (numberMatch) {
      if (!listItems || listItems.type !== 'ol') {
        flushList(idx);
        listItems = { type: 'ol', items: [] };
      }
      listItems.items.push(numberMatch[1]);
      return;
    }

    flushList(idx);
    const cleanHeading = line.replace(/^#{1,4}\s+/, '');
    const isHeading = line !== cleanHeading;

    if (isHeading) {
      blocks.push(
        <p key={`h-${idx}`} className="mt-4 mb-1.5 text-lg font-semibold text-[#10243E]">
          {renderInlineBold(cleanHeading, `h-${idx}`)}
        </p>
      );
    } else {
      blocks.push(
        <p key={`p-${idx}`} className="my-2.5 leading-relaxed">
          {renderInlineBold(line, `p-${idx}`)}
        </p>
      );
    }
  });

  flushList(lines.length);

  return <div className="space-y-1 text-lg text-[#10243E]">{blocks}</div>;
}
