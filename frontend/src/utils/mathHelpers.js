export function isMathScienceSubject(subjectName = '') {
  const lower = String(subjectName).toLowerCase();
  return (
    lower.includes('toán') ||
    lower.includes('toan') ||
    lower.includes('vật lý') ||
    lower.includes('vat ly') ||
    lower.includes('hóa') ||
    lower.includes('hoa') ||
    lower.includes('khoa học')
  );
}

export function insertMathSnippet(snippet, contentRef, currentContent, onContentChange) {
  const active = document.activeElement;
  const isTextInput =
    active &&
    (active.tagName === 'TEXTAREA' || (active.tagName === 'INPUT' && (!active.type || active.type === 'text')));

  const target = isTextInput ? active : contentRef?.current;
  if (!target) {
    if (typeof onContentChange === 'function') {
      onContentChange((currentContent || '') + snippet);
    }
    return;
  }

  const start = target.selectionStart ?? target.value.length;
  const end = target.selectionEnd ?? target.value.length;
  const newValue = target.value.slice(0, start) + snippet + target.value.slice(end);
  const newCursor = start + snippet.length;

  if (target === contentRef?.current) {
    onContentChange(newValue);
  } else {
    const proto = target.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
    if (setter) {
      setter.call(target, newValue);
      target.dispatchEvent(new Event('input', { bubbles: true }));
    }
  }

  setTimeout(() => {
    target.focus();
    if (typeof target.setSelectionRange === 'function') {
      target.setSelectionRange(newCursor, newCursor);
    }
  }, 0);
}
