import React, { useMemo } from 'react';
import katex from 'katex';

/**
 * RichMathContent - Hiển thị văn bản kết hợp công thức Toán/Lý/Hóa (LaTeX qua KaTeX),
 * mã nguồn inline (`code`) cho Tin học và giữ nguyên ngắt dòng cho Ngữ Văn.
 *
 * Cú pháp hỗ trợ:
 *   - $$...$$ : Công thức toán học hiển thị căn giữa (display mode)
 *   - $...$   : Công thức toán học cùng dòng (inline mode)
 *   - `...`   : Đoạn mã ngắn inline (Tin học)
 */
const TOKEN_REGEX = /(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$|`[^`\n]+?`)/g;

export function RichMathContent({ content, inline = false, className = '', style = {} }) {
  const segments = useMemo(() => {
    if (content === null || content === undefined) return [];
    const text = String(content);
    if (!text) return [];

    const parts = [];
    let lastIndex = 0;
    const regex = new RegExp(TOKEN_REGEX.source, 'g');
    let match;

    while ((match = regex.exec(text)) !== null) {
      if (match.index > lastIndex) {
        parts.push({ type: 'text', value: text.slice(lastIndex, match.index) });
      }

      const token = match[0];
      if (token.startsWith('$$') && token.endsWith('$$')) {
        const expr = token.slice(2, -2).trim();
        parts.push({
          type: 'math',
          displayMode: true,
          html: katex.renderToString(expr, { displayMode: true, throwOnError: false, strict: false }),
        });
      } else if (token.startsWith('$') && token.endsWith('$')) {
        const expr = token.slice(1, -1).trim();
        parts.push({
          type: 'math',
          displayMode: false,
          html: katex.renderToString(expr, { displayMode: false, throwOnError: false, strict: false }),
        });
      } else if (token.startsWith('`') && token.endsWith('`')) {
        parts.push({ type: 'code', value: token.slice(1, -1) });
      }

      lastIndex = regex.lastIndex;
    }

    if (lastIndex < text.length) {
      parts.push({ type: 'text', value: text.slice(lastIndex) });
    }

    return parts;
  }, [content]);

  if (segments.length === 0) return null;

  const Wrapper = inline ? 'span' : 'span';

  return (
    <Wrapper
      className={className}
      style={{
        whiteSpace: inline ? 'pre-wrap' : 'pre-line',
        wordBreak: 'break-word',
        ...style,
      }}
    >
      {segments.map((seg, idx) => {
        if (seg.type === 'math') {
          return (
            <span
              key={idx}
              className={seg.displayMode ? 'block my-2 overflow-x-auto' : 'inline-block align-middle mx-0.5'}
              dangerouslySetInnerHTML={{ __html: seg.html }}
            />
          );
        }
        if (seg.type === 'code') {
          return (
            <code
              key={idx}
              style={{
                fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
                fontSize: '0.9em',
                backgroundColor: '#f1f5f9',
                color: '#0f172a',
                padding: '1px 5px',
                borderRadius: '4px',
                border: '1px solid #e2e8f0',
              }}
            >
              {seg.value}
            </code>
          );
        }
        return <React.Fragment key={idx}>{seg.value}</React.Fragment>;
      })}
    </Wrapper>
  );
}

export default RichMathContent;
