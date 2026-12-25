import React from 'react';

/**
 * Converts common LaTeX math snippets into clean, human-readable unicode text
 * so students see "P = 1 / f" or "V = I × R" instead of raw \frac or $ markers.
 */
function humanizeMath(expr: string): string {
  return expr
    .replace(/\\text\{([^}]*)\}/g, '$1')
    .replace(/\\mathrm\{([^}]*)\}/g, '$1')
    .replace(/\\frac\{([^}]*)\}\{([^}]*)\}/g, '($1) / ($2)')
    .replace(/\\sqrt\{([^}]*)\}/g, '√($1)')
    .replace(/\\times/g, '×')
    .replace(/\\cdot/g, '·')
    .replace(/\\div/g, '÷')
    .replace(/\\pm/g, '±')
    .replace(/\\neq/g, '≠')
    .replace(/\\leq/g, '≤')
    .replace(/\\geq/g, '≥')
    .replace(/\\approx/g, '≈')
    .replace(/\\rightarrow|\\to/g, '→')
    .replace(/\\rightleftharpoons/g, '⇌')
    .replace(/\\Delta/g, 'Δ')
    .replace(/\\theta/g, 'θ')
    .replace(/\\pi/g, 'π')
    .replace(/\\Omega/g, 'Ω')
    .replace(/\\mu/g, 'μ')
    .replace(/\\lambda/g, 'λ')
    .replace(/\\degree|\^\\circ/g, '°')
    .replace(/\^2/g, '²')
    .replace(/\^3/g, '³')
    .replace(/\^{-1}/g, '⁻¹')
    .replace(/\s+/g, ' ')
    .trim();
}

function renderInline(text: string): React.ReactNode[] {
  const tokenRegex = /(\$\$[^$]+\$\$|\$[^$\n]+\$|\*\*[^*\n]+\*\*|`[^`\n]+`|\*[^*\n]+\*)/g;
  const parts = text.split(tokenRegex);

  return parts.map((part, idx) => {
    if (!part) return null;

    if (part.startsWith('$$') && part.endsWith('$$')) {
      const inner = humanizeMath(part.slice(2, -2));
      return (
        <span
          key={idx}
          className="inline-block my-1 px-2.5 py-0.5 rounded-md bg-electric-purple/10 dark:bg-electric-purple/20 font-mono text-label-md text-light-primary dark:text-dark-primary"
        >
          {inner}
        </span>
      );
    }

    if (part.startsWith('$') && part.endsWith('$') && part.length > 2) {
      const inner = humanizeMath(part.slice(1, -1));
      return (
        <span
          key={idx}
          className="px-1.5 py-0.5 rounded bg-electric-purple/10 dark:bg-electric-purple/20 font-mono text-[0.92em] text-light-primary dark:text-dark-primary"
        >
          {inner}
        </span>
      );
    }

    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={idx} className="font-semibold text-light-on-surface dark:text-dark-on-surface">
          {part.slice(2, -2)}
        </strong>
      );
    }

    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code
          key={idx}
          className="px-1.5 py-0.5 rounded bg-light-surface-container-highest/80 dark:bg-dark-surface-container-highest font-mono text-[0.9em]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }

    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return (
        <em key={idx} className="italic">
          {part.slice(1, -1)}
        </em>
      );
    }

    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

interface FormattedTextProps {
  text: string;
  className?: string;
}

export function FormattedText({ text, className = '' }: FormattedTextProps) {
  const lines = (text || '').replace(/\r\n/g, '\n').split('\n');
  const blocks: React.ReactNode[] = [];
  let listItems: { ordered: boolean; content: string }[] = [];

  const flushList = (keyBase: number) => {
    if (listItems.length === 0) return;
    const isOrdered = listItems[0].ordered;
    const Tag = isOrdered ? 'ol' : 'ul';
    blocks.push(
      <Tag
        key={`list-${keyBase}`}
        className={`pl-5 space-y-1.5 ${isOrdered ? 'list-decimal' : 'list-disc'} marker:text-electric-purple dark:marker:text-dark-primary`}
      >
        {listItems.map((item, i) => (
          <li key={i} className="leading-relaxed">
            {renderInline(item.content)}
          </li>
        ))}
      </Tag>
    );
    listItems = [];
  };

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trim();

    if (!line) {
      flushList(idx);
      return;
    }

    if (/^---+$/.test(line)) {
      flushList(idx);
      blocks.push(
        <hr
          key={`hr-${idx}`}
          className="my-2 border-light-outline-variant/40 dark:border-dark-outline-variant/50"
        />
      );
      return;
    }

    const headingMatch = line.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      flushList(idx);
      const level = headingMatch[1].length;
      const titleText = headingMatch[2].replace(/\*\*/g, '');
      blocks.push(
        <h4
          key={`h-${idx}`}
          className={`font-headline text-light-primary dark:text-dark-primary pt-2 ${
            level <= 2 ? 'text-headline-sm font-bold' : 'text-label-lg font-semibold'
          }`}
        >
          {renderInline(titleText)}
        </h4>
      );
      return;
    }

    const unorderedMatch = line.match(/^(?:[-*•])\s+(.+)$/);
    if (unorderedMatch) {
      if (listItems.length > 0 && listItems[0].ordered) flushList(idx);
      listItems.push({ ordered: false, content: unorderedMatch[1] });
      return;
    }

    const orderedMatch = line.match(/^\d+[.)]\s+(.+)$/);
    if (orderedMatch) {
      if (listItems.length > 0 && !listItems[0].ordered) flushList(idx);
      listItems.push({ ordered: true, content: orderedMatch[1] });
      return;
    }

    flushList(idx);
    blocks.push(
      <p key={`p-${idx}`} className="leading-relaxed">
        {renderInline(line)}
      </p>
    );
  });

  flushList(lines.length);

  return <div className={`flex flex-col gap-2 text-pretty ${className}`}>{blocks}</div>;
}
