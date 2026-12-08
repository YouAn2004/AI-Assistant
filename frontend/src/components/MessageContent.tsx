import React from "react";

function renderInline(text: string): React.ReactNode[] {
  const tokens = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return tokens.map((token, idx) => {
    if (token.startsWith("**") && token.endsWith("**") && token.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-[#18181B]">
          {token.slice(2, -2)}
        </strong>
      );
    }
    if (token.startsWith("`") && token.endsWith("`") && token.length > 2) {
      return (
        <code
          key={idx}
          className="rounded bg-[#ECEAE4] px-1.5 py-0.5 text-[12px] font-medium text-[#18181B]"
        >
          {token.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{token}</React.Fragment>;
  });
}

export function MessageContent({ content }: { content: string }) {
  const blocks = content.split(/\n\n+/);

  return (
    <div className="space-y-2.5 text-[14px] leading-[1.6] text-[#18181B]">
      {blocks.map((block, bIdx) => {
        const lines = block.split("\n").filter((l) => l.trim().length > 0);
        if (lines.length === 0) return null;

        if (lines.every((l) => l.trim().startsWith(">"))) {
          const quoteText = lines.map((l) => l.trim().replace(/^>\s?/, "")).join(" ");
          return (
            <blockquote
              key={bIdx}
              className="rounded-r-lg border-l-2 border-[#1D4ED8] bg-white px-3.5 py-2.5 text-[13px] leading-relaxed text-[#52525B]"
            >
              {renderInline(quoteText)}
            </blockquote>
          );
        }

        if (lines.every((l) => /^[-*]\s+/.test(l.trim()))) {
          return (
            <ul key={bIdx} className="space-y-1.5 pl-4 text-[#18181B] list-disc">
              {lines.map((l, lIdx) => (
                <li key={lIdx} className="leading-relaxed">
                  {renderInline(l.trim().replace(/^[-*]\s+/, ""))}
                </li>
              ))}
            </ul>
          );
        }

        return (
          <p key={bIdx} className="leading-relaxed">
            {lines.map((l, lIdx) => (
              <React.Fragment key={lIdx}>
                {lIdx > 0 && <br />}
                {renderInline(l)}
              </React.Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
}
