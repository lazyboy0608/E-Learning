import { useState, useRef, useEffect } from 'react';
import { FiUpload, FiX, FiCheck, FiEdit3, FiAlertTriangle, FiCpu, FiFileText, FiTrash2 } from 'react-icons/fi';
import aiImportApi from '../../../api/aiImportApi';
import RichMathContent from '../math/RichMathContent';
import { MathLivePreview } from '../math/MathToolbar';
import './AiPdfImportModal.css';

const TYPE_LABELS = {
  mcq: 'Trắc nghiệm',
  fill_blank: 'Điền khuyết',
  matching: 'Nối cột',
  table_fill: 'Điền bảng',
};

function splitPassageAndStem(content = '') {
  const marker = '[Câu hỏi]\n';
  if (content.startsWith('[Đoạn văn tham khảo]\n') && content.includes(marker)) {
    const idx = content.indexOf(marker);
    const passage = content.slice('[Đoạn văn tham khảo]\n'.length, idx).trim();
    const stem = content.slice(idx + marker.length).trim();
    return { passage, stem };
  }
  return { passage: '', stem: content };
}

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
  const [isDragOver, setIsDragOver] = useState(false);
  const [useOcrMarkdown, setUseOcrMarkdown] = useState(false);
  const [ocrMarkdown, setOcrMarkdown] = useState('');
  const [usedModel, setUsedModel] = useState('');
  const [showOcrPreview, setShowOcrPreview] = useState(false);
  const [expandedPassages, setExpandedPassages] = useState({});
  const [parsing, setParsing] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [error, setError] = useState('');
  const [warnings, setWarnings] = useState([]);
  const [detectedSubject, setDetectedSubject] = useState('');
  const [drafts, setDrafts] = useState([]);
  const [editingIndex, setEditingIndex] = useState(null);
  const fileInputRef = useRef(null);

  const resetAll = () => {
    setStep('upload');
    setSelectedFile(null);
    setIsDragOver(false);
    setUseOcrMarkdown(false);
    setOcrMarkdown('');
    setUsedModel('');
    setShowOcrPreview(false);
    setExpandedPassages({});
    setParsing(false);
    setCommitting(false);
    setError('');
    setWarnings([]);
    setDetectedSubject('');
    setDrafts([]);
    setEditingIndex(null);
  };

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !parsing && !committing) {
        resetAll();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, parsing, committing, onClose]);

  if (!isOpen) return null;

  const handleClose = () => {
    if (parsing || committing) return;
    resetAll();
    onClose();
  };

  const acceptPdfFile = (file) => {
    if (!file) return;
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setError('Chỉ hỗ trợ tệp định dạng PDF.');
      return;
    }
    setError('');
    setSelectedFile(file);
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
      setUsedModel(data.used_model || '');
      setShowOcrPreview(false);
      setExpandedPassages({});
      setStep('review');
    } catch (err) {
      const msg =
        err?.response?.data?.message ||
        err?.message ||
        'Không thể phân tích PDF. Vui lòng kiểm tra dịch vụ AI đã khởi động chưa.';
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
    <div className="ai-modal-backdrop" onClick={handleClose}>
      <div
        className="ai-modal-shell"
        role="dialog"
        aria-modal="true"
        aria-labelledby="ai-pdf-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="ai-modal-header">
          <div className="ai-modal-header-main">
            <div className="ai-modal-icon-badge" aria-hidden="true">
              <FiCpu size={18} />
            </div>
            <div>
              <h3 id="ai-pdf-modal-title" className="ai-modal-title">
                Nhập câu hỏi từ tệp PDF bằng AI
              </h3>
              <p className="ai-modal-subtitle">
                Trích xuất câu hỏi, công thức Toán, Lý, Hóa vào {scopeLabel}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            disabled={parsing || committing}
            aria-label="Đóng cửa sổ"
            className="ai-modal-close-btn"
          >
            <FiX size={20} />
          </button>
        </div>

        {/* Body */}
        <div className="ai-modal-body">
          {error && (
            <div role="alert" className="ai-modal-alert-error">
              {error}
            </div>
          )}

          {step === 'upload' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div>
                <label htmlFor="ai-pdf-subject-select" className="ai-modal-field-label">
                  Môn học đích *
                </label>
                <select
                  id="ai-pdf-subject-select"
                  value={subjectId}
                  onChange={(e) => setSubjectId(e.target.value)}
                  className="ai-modal-select"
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
                <label htmlFor="ai-pdf-file-trigger" className="ai-modal-field-label">
                  Tệp PDF đề thi (tối đa 20 MB) *
                </label>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/pdf,.pdf"
                  style={{ display: 'none' }}
                  onChange={(e) => acceptPdfFile(e.target.files?.[0])}
                />
                <div
                  id="ai-pdf-file-trigger"
                  role="button"
                  tabIndex={0}
                  aria-disabled={parsing}
                  className={`ai-modal-dropzone${isDragOver ? ' is-drag-over' : ''}${parsing ? ' is-busy' : ''}`}
                  onClick={() => !parsing && fileInputRef.current?.click()}
                  onKeyDown={(e) => {
                    if ((e.key === 'Enter' || e.key === ' ') && !parsing) {
                      e.preventDefault();
                      fileInputRef.current?.click();
                    }
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    if (!parsing) setIsDragOver(true);
                  }}
                  onDragLeave={() => setIsDragOver(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDragOver(false);
                    if (!parsing) {
                      acceptPdfFile(e.dataTransfer?.files?.[0]);
                    }
                  }}
                >
                  <FiUpload size={26} style={{ color: '#0066cc' }} aria-hidden="true" />
                  {selectedFile ? (
                    <div className="ai-modal-file-pill">
                      <FiFileText size={16} color="#0066cc" aria-hidden="true" />
                      <span>{selectedFile.name}</span>
                      <span style={{ color: '#64748b', fontWeight: 400 }}>
                        ({(selectedFile.size / 1024 / 1024).toFixed(2)} MB)
                      </span>
                      {!parsing && (
                        <button
                          type="button"
                          aria-label="Xóa tệp đã chọn"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedFile(null);
                            if (fileInputRef.current) fileInputRef.current.value = '';
                          }}
                          style={{
                            border: 'none',
                            background: 'transparent',
                            color: '#dc2626',
                            display: 'inline-flex',
                            alignItems: 'center',
                            padding: '2px',
                          }}
                        >
                          <FiTrash2 size={14} />
                        </button>
                      )}
                    </div>
                  ) : (
                    <>
                      <div style={{ fontSize: '14px', fontWeight: 600, color: '#1e293b' }}>
                        Nhấn hoặc kéo thả tệp PDF đề thi vào đây
                      </div>
                      <div style={{ fontSize: '12px', color: '#64748b' }}>
                        Hỗ trợ đề Toán, Lý, Hóa có công thức và các môn Tiếng Anh, Ngữ Văn, Sử, Địa
                      </div>
                    </>
                  )}
                </div>
              </div>

              <label htmlFor="ai-pdf-ocr-checkbox" className="ai-modal-option-box">
                <input
                  id="ai-pdf-ocr-checkbox"
                  type="checkbox"
                  checked={useOcrMarkdown}
                  onChange={(e) => setUseOcrMarkdown(e.target.checked)}
                  style={{ marginTop: '3px', width: '16px', height: '16px' }}
                />
                <div>
                  <div style={{ fontSize: '13px', fontWeight: 600, color: '#0f172a' }}>
                    Chế độ đọc kỹ PDF scan (tách 2 bước OCR và trích xuất câu hỏi)
                  </div>
                  <div style={{ fontSize: '12px', color: '#64748b', marginTop: '2px' }}>
                    Phù hợp khi tài liệu bị mờ, chia nhiều cột hoặc có vết khoanh tay. Sử dụng 2 lượt gọi AI thay vì 1 lượt.
                  </div>
                </div>
              </label>

              {parsing && (
                <div className="ai-modal-alert-info">
                  Đang phân tích nội dung PDF và chuẩn hóa công thức KaTeX. Vui lòng giữ nguyên cửa sổ.
                </div>
              )}
            </div>
          )}

          {step === 'review' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div className="ai-modal-summary-bar">
                <div className="ai-modal-meta-tags">
                  <span className="ai-modal-meta-tag">
                    Trích xuất: {drafts.length} câu
                  </span>
                  <span className="ai-modal-meta-tag">
                    Đang chọn: {selectedCount} câu
                  </span>
                  {detectedSubject && (
                    <span className="ai-modal-meta-tag">
                      Môn gợi ý: {detectedSubject}
                    </span>
                  )}
                  {usedModel && (
                    <span className="ai-modal-meta-tag">
                      Bộ xử lý: {usedModel}
                    </span>
                  )}
                </div>

                <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                  {ocrMarkdown && (
                    <button
                      type="button"
                      onClick={() => setShowOcrPreview((prev) => !prev)}
                      className="ai-modal-btn-secondary"
                      style={{ padding: '5px 10px', fontSize: '12px' }}
                    >
                      {showOcrPreview ? 'Ẩn bản OCR Markdown' : 'Xem bản OCR Markdown'}
                    </button>
                  )}
                  <select
                    aria-label="Chọn môn học lưu câu hỏi"
                    value={subjectId}
                    onChange={(e) => setSubjectId(e.target.value)}
                    className="ai-modal-select"
                    style={{ width: 'auto', padding: '5px 10px', fontSize: '12.5px' }}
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
                    className="ai-modal-btn-secondary"
                    style={{ padding: '5px 10px', fontSize: '12px' }}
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
                <div className="ai-modal-alert-warning">
                  <strong>Lưu ý:</strong> {warnings.join(' | ')}
                </div>
              )}

              {drafts.map((q, index) => {
                const isEditing = editingIndex === index;
                const { passage, stem } = splitPassageAndStem(q.content);
                const isPassageExpanded = Boolean(expandedPassages[q._key]);
                const shouldTruncatePassage = passage.length > 260 && !isPassageExpanded;

                return (
                  <div
                    key={q._key}
                    className={`ai-modal-draft-card ${q._selected ? 'is-selected' : 'is-unselected'}`}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', gap: '8px', flexWrap: 'wrap' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <input
                          type="checkbox"
                          checked={q._selected}
                          onChange={() => toggleSelect(index)}
                          aria-label={`Chọn lưu câu ${index + 1}`}
                          style={{ width: '16px', height: '16px' }}
                        />
                        <span style={{ fontWeight: 700, fontSize: '13.5px', color: '#0f172a' }}>
                          Câu {index + 1}
                        </span>
                        <span className="ai-modal-type-tag">
                          {TYPE_LABELS[q.type] || q.type}
                        </span>
                        {q.source_page && (
                          <span style={{ fontSize: '11.5px', color: '#64748b' }}>Trang {q.source_page}</span>
                        )}
                        {q.needs_media_review && (
                          <span className="ai-modal-warn-tag">
                            <FiAlertTriangle size={12} aria-hidden="true" /> Cần bổ sung Ảnh/Audio sau khi lưu
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => setEditingIndex(isEditing ? null : index)}
                        className="ai-modal-btn-secondary"
                        style={{ padding: '4px 10px', fontSize: '12px' }}
                      >
                        <FiEdit3 size={12} aria-hidden="true" /> {isEditing ? 'Xong' : 'Sửa nhanh'}
                      </button>
                    </div>

                    {isEditing ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '8px' }}>
                        <div>
                          <label htmlFor={`draft-content-${index}`} className="ai-modal-field-label" style={{ fontSize: '12px' }}>
                            Đề bài (hỗ trợ LaTeX $...$)
                          </label>
                          <textarea
                            id={`draft-content-${index}`}
                            rows={3}
                            value={q.content}
                            onChange={(e) => updateDraft(index, (item) => ({ ...item, content: e.target.value }))}
                            className="ai-modal-textarea"
                          />
                          <MathLivePreview content={q.content} compact />
                        </div>

                        {q.type === 'mcq' && Array.isArray(q.data?.options) && (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                            <span className="ai-modal-field-label" style={{ fontSize: '12px', marginBottom: 0 }}>
                              Các lựa chọn và đáp án đúng
                            </span>
                            {q.data.options.map((opt, optIdx) => {
                              const isCorrect = (q.data.correct_answers || []).includes(opt.id);
                              return (
                                <div key={opt.id} style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                  <input
                                    type="checkbox"
                                    checked={isCorrect}
                                    aria-label={`Đáp án ${opt.id.toUpperCase()} của câu ${index + 1} là đúng`}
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
                                    aria-label={`Nội dung lựa chọn ${opt.id.toUpperCase()} câu ${index + 1}`}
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
                                    className="ai-modal-input"
                                    style={{ flex: 1, padding: '6px 10px' }}
                                  />
                                </div>
                              );
                            })}
                          </div>
                        )}

                        <div>
                          <label htmlFor={`draft-exp-${index}`} className="ai-modal-field-label" style={{ fontSize: '12px' }}>
                            Giải thích (tùy chọn)
                          </label>
                          <textarea
                            id={`draft-exp-${index}`}
                            rows={2}
                            value={q.explanation || ''}
                            onChange={(e) => updateDraft(index, (item) => ({ ...item, explanation: e.target.value }))}
                            className="ai-modal-textarea"
                          />
                        </div>
                      </div>
                    ) : (
                      <div>
                        {passage && (
                          <div className="ai-modal-passage-box">
                            <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#0066cc', marginBottom: '4px' }}>
                              Đoạn văn tham khảo
                            </div>
                            <RichMathContent
                              content={shouldTruncatePassage ? `${passage.slice(0, 260)}...` : passage}
                            />
                            {passage.length > 260 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedPassages((prev) => ({ ...prev, [q._key]: !prev[q._key] }))
                                }
                                style={{
                                  marginTop: '4px',
                                  border: 'none',
                                  background: 'transparent',
                                  color: '#0066cc',
                                  fontSize: '12px',
                                  fontWeight: 600,
                                  padding: 0,
                                }}
                              >
                                {isPassageExpanded ? 'Thu gọn đoạn văn' : 'Xem toàn bộ đoạn văn'}
                              </button>
                            )}
                          </div>
                        )}

                        <div style={{ fontSize: '14px', color: '#0f172a', lineHeight: '1.6', fontWeight: passage ? 600 : 400 }}>
                          <RichMathContent content={stem} />
                        </div>

                        {q.type === 'mcq' && Array.isArray(q.data?.options) && (
                          <div className="ai-modal-option-grid">
                            {q.data.options.map((opt) => {
                              const isCorrect = (q.data.correct_answers || []).includes(opt.id);
                              return (
                                <div
                                  key={opt.id}
                                  className={`ai-modal-option-chip${isCorrect ? ' is-correct' : ''}`}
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
        <div className="ai-modal-footer">
          {step === 'review' ? (
            <button
              type="button"
              disabled={committing}
              onClick={() => {
                setStep('upload');
                setError('');
              }}
              className="ai-modal-btn-secondary"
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
              className="ai-modal-btn-secondary"
            >
              Đóng
            </button>

            {step === 'upload' ? (
              <button
                type="button"
                disabled={parsing || !selectedFile}
                onClick={handleParse}
                className="ai-modal-btn-primary"
              >
                <FiCpu size={15} aria-hidden="true" />
                {parsing ? 'Đang trích xuất...' : 'Phân tích PDF bằng AI'}
              </button>
            ) : (
              <button
                type="button"
                disabled={committing || selectedCount === 0}
                onClick={handleCommit}
                className="ai-modal-btn-primary ai-modal-btn-success"
              >
                <FiCheck size={15} aria-hidden="true" />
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
