import { useState, useMemo } from 'react';
import katex from 'katex';
import RichMathContent from './RichMathContent';
import { insertMathSnippet } from '../../../utils/mathHelpers';

const MATH_GROUPS = [
  {
    id: 'basic',
    label: 'Cơ bản & Căn thức',
    items: [
      { label: 'Phân số', preview: '\\frac{a}{b}', snippet: '$\\frac{a}{b}$', hint: 'Phân số a/b' },
      { label: 'Số mũ', preview: 'x^{n}', snippet: '$x^{n}$', hint: 'Lũy thừa / Số mũ' },
      { label: 'Chỉ số dưới', preview: 'x_{n}', snippet: '$x_{n}$', hint: 'Chỉ số dưới' },
      { label: 'Giai thừa', preview: 'n!', snippet: '$n!$', hint: 'Giai thừa n!' },
      { label: 'Trị tuyệt đối', preview: '|x|', snippet: '$|x|$', hint: 'Giá trị tuyệt đối' },
      { label: 'Căn bậc 2', preview: '\\sqrt{x}', snippet: '$\\sqrt{x}$', hint: 'Căn bậc hai' },
      { label: 'Căn bậc n', preview: '\\sqrt[n]{x}', snippet: '$\\sqrt[3]{x}$', hint: 'Căn bậc n (3, 4, ...)' },
      { label: 'Cộng trừ', preview: '\\pm', snippet: '$\\pm$', hint: 'Dấu cộng trừ' },
    ],
  },
  {
    id: 'calculus',
    label: 'Giải tích (Lớp 10–12)',
    items: [
      { label: 'Đạo hàm', preview: "f'(x)", snippet: "$f'(x)$", hint: "Đạo hàm f'(x)" },
      { label: 'Vi phân', preview: '\\frac{dy}{dx}', snippet: '$\\frac{dy}{dx}$', hint: 'Đạo hàm dy/dx' },
      { label: 'Nguyên hàm', preview: '\\int f(x)\\,dx', snippet: '$\\int f(x)\\,dx$', hint: 'Nguyên hàm' },
      { label: 'Tích phân', preview: '\\int_{a}^{b} f(x)\\,dx', snippet: '$\\int_{a}^{b} f(x)\\,dx$', hint: 'Tích phân xác định' },
      { label: 'Giới hạn', preview: '\\lim_{x \\to a}', snippet: '$\\lim_{x \\to 0}$', hint: 'Giới hạn lim' },
      { label: 'Tổng Sigma', preview: '\\sum_{i=1}^{n}', snippet: '$\\sum_{i=1}^{n}$', hint: 'Tổng Sigma' },
      { label: 'Vô cực', preview: '\\infty', snippet: '$\\infty$', hint: 'Vô cực' },
      { label: 'Hệ PT', preview: '\\begin{cases} x \\\\ y \\end{cases}', snippet: '$\\begin{cases} x + y = 1 \\\\ x - y = 0 \\end{cases}$', hint: 'Hệ phương trình' },
    ],
  },
  {
    id: 'logic_geo',
    label: 'Tập hợp & Hình học',
    items: [
      { label: 'Pi', preview: '\\pi', snippet: '$\\pi$', hint: 'Số Pi' },
      { label: 'Thuộc', preview: '\\in', snippet: '$\\in$', hint: 'Phần tử thuộc tập hợp' },
      { label: 'Không thuộc', preview: '\\notin', snippet: '$\\notin$', hint: 'Không thuộc' },
      { label: 'Tập con', preview: '\\subset', snippet: '$\\subset$', hint: 'Tập hợp con' },
      { label: 'Hợp', preview: '\\cup', snippet: '$\\cup$', hint: 'Hợp hai tập hợp' },
      { label: 'Giao', preview: '\\cap', snippet: '$\\cap$', hint: 'Giao hai tập hợp' },
      { label: 'Với mọi', preview: '\\forall', snippet: '$\\forall$', hint: 'Với mọi' },
      { label: 'Tồn tại', preview: '\\exists', snippet: '$\\exists$', hint: 'Tồn tại' },
      { label: 'Suy ra', preview: '\\Rightarrow', snippet: '$\\Rightarrow$', hint: 'Suy ra' },
      { label: 'Tương đương', preview: '\\Leftrightarrow', snippet: '$\\Leftrightarrow$', hint: 'Tương đương' },
      { label: 'Nhỏ hơn =', preview: '\\le', snippet: '$\\le$', hint: 'Nhỏ hơn hoặc bằng' },
      { label: 'Lớn hơn =', preview: '\\ge', snippet: '$\\ge$', hint: 'Lớn hơn hoặc bằng' },
      { label: 'Khác', preview: '\\ne', snippet: '$\\ne$', hint: 'Khác nhau' },
      { label: 'Tam giác', preview: '\\triangle', snippet: '$\\triangle ABC$', hint: 'Tam giác' },
      { label: 'Góc', preview: '\\widehat{ABC}', snippet: '$\\widehat{ABC}$', hint: 'Ký hiệu góc' },
      { label: 'Vuông góc', preview: '\\perp', snippet: '$\\perp$', hint: 'Vuông góc' },
      { label: 'Song song', preview: '\\parallel', snippet: '$\\parallel$', hint: 'Song song' },
    ],
  },
  {
    id: 'science',
    label: 'Vật lý & Hóa học',
    items: [
      { label: 'Vector', preview: '\\vec{F}', snippet: '$\\vec{F}$', hint: 'Đại lượng vector' },
      { label: 'Delta', preview: '\\Delta', snippet: '$\\Delta$', hint: 'Biến thiên / Delta' },
      { label: 'Alpha', preview: '\\alpha', snippet: '$\\alpha$', hint: 'Chữ cái Alpha' },
      { label: 'Beta', preview: '\\beta', snippet: '$\\beta$', hint: 'Chữ cái Beta' },
      { label: 'Lambda', preview: '\\lambda', snippet: '$\\lambda$', hint: 'Bước sóng Lambda' },
      { label: 'Omega', preview: '\\Omega', snippet: '$\\Omega$', hint: 'Đơn vị điện trở Ohm' },
      { label: 'Độ C', preview: '^\\circ\\text{C}', snippet: '$^\\circ\\text{C}$', hint: 'Độ C' },
      { label: 'Công thức Hóa', preview: '\\text{H}_2\\text{SO}_4', snippet: '$\\text{H}_2\\text{SO}_4$', hint: 'Công thức phân tử' },
      { label: 'Ion', preview: '\\text{Fe}^{3+}', snippet: '$\\text{Fe}^{3+}$', hint: 'Số oxi hóa / Ion' },
      { label: 'Phản ứng', preview: '\\xrightarrow{t^\\circ}', snippet: '$\\xrightarrow{t^\\circ}$', hint: 'Mũi tên phản ứng có điều kiện' },
      { label: 'Thuận nghịch', preview: '\\rightleftharpoons', snippet: '$\\rightleftharpoons$', hint: 'Phản ứng thuận nghịch' },
    ],
  },
];

export function MathToolbar({ onInsert, isOpen, onToggle }) {
  const [activeTab, setActiveTab] = useState('basic');

  const renderedButtons = useMemo(() => {
    const group = MATH_GROUPS.find((g) => g.id === activeTab) || MATH_GROUPS[0];
    return group.items.map((item) => ({
      ...item,
      html: katex.renderToString(item.preview, { displayMode: false, throwOnError: false, strict: false }),
    }));
  }, [activeTab]);

  return (
    <div style={{ marginBottom: '8px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={onToggle}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: '6px 12px',
            fontSize: '12.5px',
            fontWeight: 600,
            borderRadius: '8px',
            border: '1px solid',
            borderColor: isOpen ? '#0066cc' : '#cbd5e1',
            backgroundColor: isOpen ? '#eff6ff' : '#ffffff',
            color: isOpen ? '#0066cc' : '#334155',
            cursor: 'pointer',
          }}
        >
          <span style={{ fontFamily: 'serif', fontStyle: 'italic', fontWeight: 700, fontSize: '14px' }}>fx</span>
          {isOpen ? 'Ẩn bảng công thức Toán học' : 'Mở bảng công thức Toán học'}
        </button>
        {isOpen && (
          <span style={{ fontSize: '11.5px', color: '#64748b' }}>
            Đặt con trỏ vào ô đề bài hoặc ô đáp án rồi bấm nút bên dưới để chèn công thức
          </span>
        )}
      </div>

      {isOpen && (
        <div
          style={{
            marginTop: '8px',
            backgroundColor: '#f8fafc',
            border: '1px solid #cbd5e1',
            borderRadius: '10px',
            padding: '10px 12px',
          }}
        >
          {/* Tabs */}
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '10px', borderBottom: '1px solid #e2e8f0', paddingBottom: '8px' }}>
            {MATH_GROUPS.map((group) => {
              const active = group.id === activeTab;
              return (
                <button
                  key={group.id}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => setActiveTab(group.id)}
                  style={{
                    padding: '5px 10px',
                    fontSize: '12px',
                    fontWeight: active ? 700 : 500,
                    borderRadius: '6px',
                    border: 'none',
                    backgroundColor: active ? '#0066cc' : 'transparent',
                    color: active ? '#ffffff' : '#475569',
                    cursor: 'pointer',
                  }}
                >
                  {group.label}
                </button>
              );
            })}
          </div>

          {/* Formula Buttons */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
            {renderedButtons.map((btn, idx) => (
              <button
                key={idx}
                type="button"
                title={`${btn.hint} (${btn.snippet})`}
                onMouseDown={(e) => {
                  // Giữ nguyên vị trí con trỏ & focus của ô nhập đang chọn
                  e.preventDefault();
                  onInsert(btn.snippet);
                }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '6px 10px',
                  backgroundColor: '#ffffff',
                  border: '1px solid #cbd5e1',
                  borderRadius: '8px',
                  cursor: 'pointer',
                  fontSize: '13px',
                  color: '#0f172a',
                  minHeight: '34px',
                }}
                className="hover:border-blue-500 hover:bg-blue-50"
              >
                <span dangerouslySetInnerHTML={{ __html: btn.html }} />
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function MathLivePreview({ content, label = 'Xem trước hiển thị công thức:', compact = false }) {
  if (!content || (!String(content).includes('$') && !String(content).includes('`'))) {
    return null;
  }

  if (compact) {
    return (
      <div
        style={{
          marginTop: '4px',
          padding: '4px 10px',
          backgroundColor: '#f8fafc',
          border: '1px solid #e2e8f0',
          borderRadius: '6px',
          fontSize: '13.5px',
          color: '#0f172a',
          lineHeight: '1.5',
        }}
      >
        <RichMathContent content={content} />
      </div>
    );
  }

  return (
    <div
      style={{
        marginTop: '8px',
        padding: '10px 14px',
        backgroundColor: '#f8fafc',
        border: '1px solid #cbd5e1',
        borderRadius: '8px',
      }}
    >
      <div style={{ fontSize: '11px', fontWeight: 700, color: '#475569', textTransform: 'uppercase', marginBottom: '4px' }}>
        {label}
      </div>
      <div style={{ fontSize: '15px', color: '#0f172a', lineHeight: '1.6' }}>
        <RichMathContent content={content} />
      </div>
    </div>
  );
}

export function AnswerMathBar() {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <div style={{ marginTop: '8px', marginBottom: '10px' }}>
      <MathToolbar
        isOpen={isOpen}
        onToggle={() => setIsOpen((prev) => !prev)}
        onInsert={(snippet) => insertMathSnippet(snippet)}
      />
    </div>
  );
}

export default MathToolbar;
