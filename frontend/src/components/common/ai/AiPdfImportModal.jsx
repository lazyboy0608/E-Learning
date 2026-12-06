import { useState, useRef } from 'react';
import { FiUpload, FiX, FiCheck, FiEdit3, FiAlertTriangle, FiCpu, FiFileText } from 'react-icons/fi';
import aiImportApi from '../../../api/aiImportApi';
import RichMathContent from '../math/RichMathContent';
import { MathLivePreview } from '../math/MathToolbar';

const TYPE_LABELS = {
  mcq: 'Trắc nghiệm',
  fill_blank: 'Điền khuyết',
  matching: 'Nối cột',
  table_fill: 'Điền bảng',
};

export function AiPdfImportModal({
  isOpen,
  onClose,
  subjects = [],
  defaultSubjectId = '',
  scopeLabel = 'Ngân hàng câu hỏi',
  onImported,
}) {
  const [step, setStep] = useState('upload'); // 'upload' | 'review'
  const [subjectId, setSubjectId] = useState(defaultSubjectId ? String(defaultSubjectId) : '');
  const [prevDefaultSubjectId, setPrevDefaultSubjectId] = useState(defaultSubjectId);
  if (defaultSubjectId !== prevDefaultSubjectId) {
    setPrevDefaultSubjectId(defaultSubjectId);
    if (defaultSubjectId) {
      setSubjectId(String(defaultSubjectId));
    }
  }

  const [selectedFile, setSelectedFile] = useState(null);
  const [useOcrMarkdown, setUseOcrMarkdown] = useState(false);
  const [ocrMarkdown, setOcrMarkdown] = useState('');
  const [showOcrPreview, setShowOcrPreview] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [error, setError] = useState('');
  const [warnings, setWarnings] = useState([]);
  const [detectedSubject, setDetectedSubject] = useState('');
  const [drafts, setDrafts] = useState([]);
  const [editingIndex, setEditingIndex] = useState(null);
  const fileInputRef = useRef(null);

  if (!isOpen) return null;

  const resetAll = () => {
    setStep('upload');
    setSelectedFile(null);
    setUseOcrMarkdown(false);
    setOcrMarkdown('');
    setShowOcrPreview(false);
    setParsing(false);
    setCommitting(false);
    setError('');
    setWarnings([]);
    setDetectedSubject('');
    setDrafts([]);
    setEditingIndex(null);
  };

  const handleClose = () => {
    if (parsing || committing) return;
    resetAll();
    onClose();
  };

  const handleParse = async () => {
    if (!selectedFile) {
      setError('Vui lòng chọn tệp PDF đề thi.');
      return;
    }

    setError('');
    setParsing(true);
    try {
      const resp = await aiImportApi.parsePdf(selectedFile, {
        subjectId: subjectId || null,
        useOcrMarkdown,
      });
      const data = resp?.data || {};
      const items = (data.questions || []).map((q, idx) => ({
        ...q,
        _key: `${idx}-${Date.now()}`,
        _selected: true,
      }));

      if (items.length === 0) {
        setError('AI không tìm thấy câu hỏi nào trong tệp PDF này. Vui lòng kiểm tra lại tệp.');
        return;
      }

      setDrafts(items);
      setWarnings(data.warnings || []);
      setDetectedSubject(data.detected_subject || '');
      setOcrMarkdown(data.ocr_markdown || '');
      setShowOcrPreview(false);
      setStep('review');
    } catch (err) {
      const msg =
        err?.response?.data?.message ||
        err?.message ||
        'Không thể phân tích PDF. Vui lòng kiểm tra AI Service đã khởi động chưa.';
      setError(msg);
    } finally {
      setParsing(false);
    }
  };

  const toggleSelect = (index) => {
    setDrafts((prev) => prev.map((q, i) => (i === index ? { ...q, _selected: !q._selected } : q)));
  };

  const toggleSelectAll = (checked) => {
    setDrafts((prev) => prev.map((q) => ({ ...q, _selected: checked })));
  };

  const updateDraft = (index, updater) => {
    setDrafts((prev) => prev.map((q, i) => (i === index ? updater(q) : q)));
  };

  const handleCommit = async () => {
    if (!subjectId) {
      setError('Vui lòng chọn môn học trước khi lưu vào Ngân hàng câu hỏi.');
      return;
    }

    const selectedQuestions = drafts
      .filter((q) => q._selected)
      .map((q) => ({
        type: q.type,
        content: q.content,
        data: q.data,
        explanation: q.explanation || null,
      }));

    if (selectedQuestions.length === 0) {
      setError('Vui lòng chọn ít nhất 1 câu hỏi để lưu.');
      return;
    }

    setError('');
    setCommitting(true);
    try {
      const resp = await aiImportApi.bulkCommitQuestions({
        subjectId,
        questions: selectedQuestions,
      });
      const result = resp?.data || {};
      if (onImported) {
        onImported(result, Number(subjectId));
      }
      resetAll();
      onClose();
    } catch (err) {
      const msg =
        err?.response?.data?.message ||
        'Lỗi khi lưu câu hỏi vào ngân hàng. Vui lòng kiểm tra lại nội dung các câu hỏi đã chọn.';
      setError(msg);
    } finally {
      setCommitting(false);
    }
  };

  const selectedCount = drafts.filter((q) => q._selected).length;

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9990,
        backgroundColor: 'rgba(15, 23, 42, 0.6)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
      }}
    >
      <div
        style={{
          backgroundColor: '#ffffff',
          borderRadius: '14px',
          width: '100%',
          maxWidth: '900px',
          maxHeight: '90vh',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '16px 20px',
            borderBottom: '1px solid #e2e8f0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            backgroundColor: '#f8fafc',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '10px',
                backgroundColor: '#eff6ff',
                color: '#2563eb',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <FiCpu size={18} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 700, color: '#0f172a' }}>
                Nhập câu hỏi từ PDF bằng AI (Gemini 3.5 Flash-Lite)
              </h3>
              <p style={{ margin: 0, fontSize: '12px', color: '#64748b' }}>
                Trích xuất câu hỏi & công thức Toán/Lý/Hóa vào {scopeLabel}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            disabled={parsing || committing}
            style={{
              background: 'none',
              border: 'none',
              color: '#64748b',
              cursor: parsing || committing ? 'not-allowed' : 'pointer',
              padding: '6px',
            }}
          >
            <FiX size={20} />
          </button>
        </div>

        {/* Body */}
        <div style={{ padding: '20px', overflowY: 'auto', flex: 1 }}>
          {error && (
            <div
              style={{
                marginBottom: '14px',
                padding: '10px 14px',
                borderRadius: '8px',
                backgroundColor: '#fef2f2',
                border: '1px solid #fecaca',
                color: '#b91c1c',
                fontSize: '13px',
                fontWeight: 500,
              }}
            >
              {error}
            </div>
          )}

          {step === 'upload' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#334155', marginBottom: '6px' }}>
                  Môn học đích *
                </label>
                <select
                  value={subjectId}
                  onChange={(e) => setSubjectId(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '9px 12px',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    fontSize: '14px',
                    backgroundColor: '#ffffff',
                  }}
                >
                  <option value="">-- Chọn môn học --</option>
                  {subjects.map((sub) => (
                    <option key={sub.id} value={sub.id}>
                      {sub.name} {sub.class_level ? `(Lớp ${sub.class_level})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#334155', marginBottom: '6px' }}>
                  Tệp PDF đề thi (tối đa 20MB) *
                </label>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/pdf,.pdf"
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    setError('');
                    setSelectedFile(e.target.files?.[0] || null);
                  }}
                />
                <div
                  onClick={() => !parsing && fileInputRef.current?.click()}
                  style={{
                    border: '2px dashed #93c5fd',
                    borderRadius: '12px',
                    padding: '32px 20px',
                    textAlign: 'center',
                    backgroundColor: '#f8fafc',
                    cursor: parsing ? 'wait' : 'pointer',
                  }}
                >
                  <FiUpload size={28} style={{ color: '#2563eb', margin: '0 auto 10px' }} />
                  {selectedFile ? (
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', color: '#0f172a', fontWeight: 600, fontSize: '14px' }}>
                      <FiFileText size={16} color="#2563eb" />
                      <span>{selectedFile.name}</span>
                      <span style={{ color: '#64748b', fontWeight: 400 }}>
                        ({(selectedFile.size / 1024 / 1024).toFixed(2)} MB)
                      </span>
                    </div>
                  ) : (
                    <>
                      <div style={{ fontSize: '14px', fontWeight: 600, color: '#1e293b' }}>
                        Nhấn để chọn tệp PDF đề thi từ máy tính
                      </div>
                      <div style={{ fontSize: '12px', color: '#64748b', marginTop: '4px' }}>
                        Hỗ trợ đề Toán, Lý, Hóa có công thức phức tạp, Tiếng Anh, Ngữ Văn, Sử, Địa...
                      </div>
                    </>
                  )}
                </div>
              </div>

              <label
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '10px',
                  padding: '10px 12px',
                  borderRadius: '8px',
                  border: '1px solid #e2e8f0',
                  backgroundColor: '#f8fafc',
                  cursor: 'pointer',
                }}
              >
                <input
                  type="checkbox"
                  checked={useOcrMarkdown}
                  onChange={(e) => setUseOcrMarkdown(e.target.checked)}
                  style={{ marginTop: '3px', width: '16px', height: '16px' }}
                />
                <div>
                  <div style={{ fontSize: '13px', fontWeight: 600, color: '#0f172a' }}>
                    Chế độ đọc kỹ PDF scan (OCR → Markdown → Câu hỏi)
                  </div>
                  <div style={{ fontSize: '12px', color: '#64748b' }}>
                    Tách 2 bước (dùng cho đề scan mờ, nhiều cột hoặc có vết khoanh tay). Tốn 2 lượt gọi Gemini thay vì 1 lượt.
                  </div>
                </div>
              </label>

              {parsing && (
                <div
                  style={{
                    padding: '12px 16px',
                    borderRadius: '8px',
                    backgroundColor: '#eff6ff',
                    border: '1px solid #bfdbfe',
                    color: '#1d4ed8',
                    fontSize: '13px',
                    fontWeight: 500,
                  }}
                >
                  AI đang đọc tệp PDF và chuẩn hóa công thức KaTeX... Quá trình này thường mất 10–30 giây, vui lòng giữ nguyên cửa sổ.
                </div>
              )}
            </div>
          )}

          {step === 'review' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '10px',
                  padding: '10px 14px',
                  backgroundColor: '#f8fafc',
                  borderRadius: '8px',
                  border: '1px solid #e2e8f0',
                }}
              >
                <div style={{ fontSize: '13px', color: '#1e293b', fontWeight: 600 }}>
                  Đã trích xuất {drafts.length} câu hỏi • Đang chọn lưu: {selectedCount} câu
                  {detectedSubject ? ` • Môn gợi ý: ${detectedSubject}` : ''}
                </div>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                  {ocrMarkdown && (
                    <button
                      type="button"
                      onClick={() => setShowOcrPreview((prev) => !prev)}
                      style={{
                        padding: '5px 10px',
                        borderRadius: '6px',
                        border: '1px solid #bfdbfe',
                        backgroundColor: '#eff6ff',
                        color: '#1d4ed8',
                        fontSize: '12px',
                        cursor: 'pointer',
                        fontWeight: 600,
                      }}
                    >
                      {showOcrPreview ? 'Ẩn bản OCR Markdown' : 'Xem bản OCR Markdown'}
                    </button>
                  )}
                  <select
                    value={subjectId}
                    onChange={(e) => setSubjectId(e.target.value)}
                    style={{ padding: '5px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12.5px' }}
                  >
                    <option value="">-- Chọn môn học --</option>
                    {subjects.map((sub) => (
                      <option key={sub.id} value={sub.id}>
                        {sub.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => toggleSelectAll(selectedCount < drafts.length)}
                    style={{
                      padding: '5px 10px',
                      borderRadius: '6px',
                      border: '1px solid #cbd5e1',
                      backgroundColor: '#ffffff',
                      fontSize: '12px',
                      cursor: 'pointer',
                      fontWeight: 600,
                    }}
                  >
                    {selectedCount < drafts.length ? 'Chọn tất cả' : 'Bỏ chọn tất cả'}
                  </button>
                </div>
              </div>

              {showOcrPreview && ocrMarkdown && (
                <pre
                  style={{
                    margin: 0,
                    padding: '12px',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    backgroundColor: '#0f172a',
                    color: '#e2e8f0',
                    fontSize: '12px',
                    maxHeight: '220px',
                    overflowY: 'auto',
                    whiteSpace: 'pre-wrap',
                  }}
                >
                  {ocrMarkdown}
                </pre>
              )}

              {warnings.length > 0 && (
                <div
                  style={{
                    padding: '10px 14px',
                    borderRadius: '8px',
                    backgroundColor: '#fffbeb',
                    border: '1px solid #fde68a',
                    color: '#92400e',
                    fontSize: '12.5px',
                  }}
                >
                  <strong>Lưu ý từ AI:</strong> {warnings.join(' • ')}
                </div>
              )}

              {drafts.map((q, index) => {
                const isEditing = editingIndex === index;
                return (
                  <div
                    key={q._key}
                    style={{
                      border: `1px solid ${q._selected ? '#bfdbfe' : '#e2e8f0'}`,
                      borderRadius: '10px',
                      padding: '14px',
                      backgroundColor: q._selected ? '#ffffff' : '#f8fafc',
                      opacity: q._selected ? 1 : 0.65,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', gap: '8px', flexWrap: 'wrap' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <input
                          type="checkbox"
                          checked={q._selected}
                          onChange={() => toggleSelect(index)}
                          style={{ width: '16px', height: '16px', cursor: 'pointer' }}
                        />
                        <span style={{ fontWeight: 700, fontSize: '13.5px', color: '#0f172a' }}>
                          Câu {index + 1}
                        </span>
                        <span style={{ fontSize: '11.5px', fontWeight: 600, padding: '2px 8px', borderRadius: '9999px', backgroundColor: '#eff6ff', color: '#1d4ed8' }}>
                          {TYPE_LABELS[q.type] || q.type}
                        </span>
                        {q.source_page && (
                          <span style={{ fontSize: '11.5px', color: '#64748b' }}>Trang {q.source_page}</span>
                        )}
                        {q.needs_media_review && (
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              fontSize: '11.5px',
                              fontWeight: 600,
                              padding: '2px 8px',
                              borderRadius: '9999px',
                              backgroundColor: '#fef3c7',
                              color: '#b45309',
                            }}
                          >
                            <FiAlertTriangle size={12} /> Cần bổ sung Ảnh/Audio sau khi lưu
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => setEditingIndex(isEditing ? null : index)}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                          padding: '4px 10px',
                          borderRadius: '6px',
                          border: '1px solid #cbd5e1',
                          backgroundColor: '#ffffff',
                          fontSize: '12px',
                          cursor: 'pointer',
                          color: '#334155',
                          fontWeight: 500,
                        }}
                      >
                        <FiEdit3 size={12} /> {isEditing ? 'Xong' : 'Sửa nhanh'}
                      </button>
                    </div>

                    {isEditing ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '8px' }}>
                        <div>
                          <label style={{ fontSize: '12px', fontWeight: 600, color: '#475569' }}>Đề bài (hỗ trợ LaTeX $...$)</label>
                          <textarea
                            rows={3}
                            value={q.content}
                            onChange={(e) => updateDraft(index, (item) => ({ ...item, content: e.target.value }))}
                            style={{ width: '100%', padding: '8px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '13.5px', marginTop: '4px' }}
                          />
                          <MathLivePreview content={q.content} compact />
                        </div>

                        {q.type === 'mcq' && Array.isArray(q.data?.options) && (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                            <label style={{ fontSize: '12px', fontWeight: 600, color: '#475569' }}>Các lựa chọn & đáp án đúng</label>
                            {q.data.options.map((opt, optIdx) => {
                              const isCorrect = (q.data.correct_answers || []).includes(opt.id);
                              return (
                                <div key={opt.id} style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                  <input
                                    type="checkbox"
                                    checked={isCorrect}
                                    onChange={() =>
                                      updateDraft(index, (item) => {
                                        const curr = item.data.correct_answers || [];
                                        const next = curr.includes(opt.id)
                                          ? curr.filter((x) => x !== opt.id)
                                          : [...curr, opt.id];
                                        return { ...item, data: { ...item.data, correct_answers: next.length ? next : [opt.id] } };
                                      })
                                    }
                                  />
                                  <span style={{ fontWeight: 700, fontSize: '12px', width: '20px' }}>{opt.id.toUpperCase()}</span>
                                  <input
                                    type="text"
                                    value={opt.text}
                                    onChange={(e) =>
                                      updateDraft(index, (item) => ({
                                        ...item,
                                        data: {
                                          ...item.data,
                                          options: item.data.options.map((o, i) => (i === optIdx ? { ...o, text: e.target.value } : o)),
                                        },
                                      }))
                                    }
                                    style={{ flex: 1, padding: '6px 8px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '13px' }}
                                  />
                                </div>
                              );
                            })}
                          </div>
                        )}

                        <div>
                          <label style={{ fontSize: '12px', fontWeight: 600, color: '#475569' }}>Giải thích (tùy chọn)</label>
                          <textarea
                            rows={2}
                            value={q.explanation || ''}
                            onChange={(e) => updateDraft(index, (item) => ({ ...item, explanation: e.target.value }))}
                            style={{ width: '100%', padding: '8px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '13px', marginTop: '4px' }}
                          />
                        </div>
                      </div>
                    ) : (
                      <div>
                        <div style={{ fontSize: '14px', color: '#0f172a', lineHeight: '1.6' }}>
                          <RichMathContent content={q.content} />
                        </div>

                        {q.type === 'mcq' && Array.isArray(q.data?.options) && (
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '6px', marginTop: '8px' }}>
                            {q.data.options.map((opt) => {
                              const isCorrect = (q.data.correct_answers || []).includes(opt.id);
                              return (
                                <div
                                  key={opt.id}
                                  style={{
                                    padding: '6px 10px',
                                    borderRadius: '6px',
                                    border: `1px solid ${isCorrect ? '#86efac' : '#e2e8f0'}`,
                                    backgroundColor: isCorrect ? '#f0fdf4' : '#f8fafc',
                                    fontSize: '13px',
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '6px',
                                  }}
                                >
                                  <strong style={{ color: isCorrect ? '#16a34a' : '#475569' }}>{opt.id.toUpperCase()}.</strong>
                                  <span>
                                    <RichMathContent content={opt.text} inline />
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {q.type === 'fill_blank' && Array.isArray(q.data?.correct_answers) && (
                          <div style={{ marginTop: '8px', fontSize: '12.5px', color: '#166534' }}>
                            <strong>Đáp án:</strong>{' '}
                            {q.data.correct_answers.map((ans, idx) => (
                              <span key={idx} style={{ marginRight: '10px' }}>
                                ({idx + 1}) <RichMathContent content={ans} inline />
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div
          style={{
            padding: '14px 20px',
            borderTop: '1px solid #e2e8f0',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            backgroundColor: '#f8fafc',
            gap: '10px',
          }}
        >
          {step === 'review' ? (
            <button
              type="button"
              disabled={committing}
              onClick={() => {
                setStep('upload');
                setError('');
              }}
              style={{
                padding: '8px 14px',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                backgroundColor: '#ffffff',
                fontSize: '13px',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Chọn PDF khác
            </button>
          ) : (
            <div />
          )}

          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              type="button"
              disabled={parsing || committing}
              onClick={handleClose}
              style={{
                padding: '8px 16px',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                backgroundColor: '#ffffff',
                fontSize: '13px',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Đóng
            </button>

            {step === 'upload' ? (
              <button
                type="button"
                disabled={parsing || !selectedFile}
                onClick={handleParse}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '8px 18px',
                  borderRadius: '8px',
                  border: 'none',
                  backgroundColor: '#2563eb',
                  color: '#ffffff',
                  fontSize: '13px',
                  fontWeight: 600,
                  cursor: parsing || !selectedFile ? 'not-allowed' : 'pointer',
                  opacity: parsing || !selectedFile ? 0.65 : 1,
                }}
              >
                <FiCpu size={15} />
                {parsing ? 'Đang trích xuất...' : 'Phân tích PDF bằng AI'}
              </button>
            ) : (
              <button
                type="button"
                disabled={committing || selectedCount === 0}
                onClick={handleCommit}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '8px 18px',
                  borderRadius: '8px',
                  border: 'none',
                  backgroundColor: '#16a34a',
                  color: '#ffffff',
                  fontSize: '13px',
                  fontWeight: 600,
                  cursor: committing || selectedCount === 0 ? 'not-allowed' : 'pointer',
                  opacity: committing || selectedCount === 0 ? 0.65 : 1,
                }}
              >
                <FiCheck size={15} />
                {committing ? 'Đang lưu...' : `Lưu ${selectedCount} câu hỏi vào Ngân hàng`}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default AiPdfImportModal;
