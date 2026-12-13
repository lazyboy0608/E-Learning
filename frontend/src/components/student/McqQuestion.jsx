import { useState } from 'react';
import { FiCheck, FiX, FiAlertCircle } from 'react-icons/fi';
import RichMathContent from '../common/math/RichMathContent';
import QuestionMediaDisplay from '../common/media/QuestionMediaDisplay';

// Styles dùng chung (tách riêng borderWidth/borderStyle/borderColor để tránh React reset về currentColor)
const optionBase = {
  display: 'flex',
  alignItems: 'center',
  gap: '12px',
  width: '100%',
  textAlign: 'left',
  padding: '12px 16px',
  borderRadius: '10px',
  borderWidth: '1.5px',
  borderStyle: 'solid',
  borderColor: '#e5e7eb',
  backgroundColor: '#ffffff',
  cursor: 'pointer',
  transition: 'border-color 0.15s ease, background-color 0.15s ease',
  marginBottom: '0',
};

const getOptionStyle = (option, selectedAnswers, showResult, correctAnswers, isHovered) => {
  const isSelected = selectedAnswers.includes(option.id);
  const isCorrectOption = correctAnswers.includes(option.id);

  if (!showResult) {
    if (isSelected) {
      return { ...optionBase, borderColor: '#2563eb', backgroundColor: '#eff6ff' };
    }
    if (isHovered) {
      return { ...optionBase, borderColor: '#93c5fd', backgroundColor: '#f8faff' };
    }
    return { ...optionBase, borderColor: '#e5e7eb', backgroundColor: '#ffffff' };
  }

  // showResult mode
  if (isCorrectOption && isSelected) return { ...optionBase, borderColor: '#16a34a', backgroundColor: '#f0fdf4' };
  if (!isCorrectOption && isSelected) return { ...optionBase, borderColor: '#dc2626', backgroundColor: '#fef2f2' };
  if (isCorrectOption && !isSelected) return { ...optionBase, borderColor: '#d97706', backgroundColor: '#fffbeb' };
  return { ...optionBase, borderColor: '#e5e7eb', backgroundColor: '#ffffff', opacity: 0.6 };
};

const getCircleStyle = (option, selectedAnswers, showResult, correctAnswers) => {
  const isSelected = selectedAnswers.includes(option.id);
  const isCorrectOption = correctAnswers.includes(option.id);

  const base = {
    width: '32px', height: '32px', borderRadius: '50%',
    border: '2px solid',
    flexShrink: 0,
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    fontWeight: '700', fontSize: '13px',
    transition: 'all 0.15s',
  };

  if (!showResult) {
    if (isSelected) return { ...base, borderColor: '#2563eb', backgroundColor: '#2563eb', color: '#fff' };
    return { ...base, borderColor: '#d1d5db', backgroundColor: '#fff', color: '#6b7280' };
  }

  if (isCorrectOption && isSelected) return { ...base, borderColor: '#16a34a', backgroundColor: '#16a34a', color: '#fff' };
  if (!isCorrectOption && isSelected) return { ...base, borderColor: '#dc2626', backgroundColor: '#dc2626', color: '#fff' };
  if (isCorrectOption && !isSelected) return { ...base, borderColor: '#d97706', backgroundColor: '#fffbeb', color: '#d97706' };
  return { ...base, borderColor: '#d1d5db', backgroundColor: '#f9fafb', color: '#9ca3af' };
};

export function McqQuestion({ question, onAnswer, answer = null, showResult = false, result = null }) {
  const [selectedAnswers, setSelectedAnswers] = useState(
    Array.isArray(answer) ? answer : (answer ? [answer] : [])
  );
  const [prevAnswer, setPrevAnswer] = useState(answer);
  if (answer !== prevAnswer) {
    setPrevAnswer(answer);
    setSelectedAnswers(Array.isArray(answer) ? answer : (answer ? [answer] : []));
  }
  const [hoveredOptionId, setHoveredOptionId] = useState(null);
  const { options = [], correct_answers: correctAnswers = [] } = question.data || {};
  const isMultiple = Boolean(question.data?.is_multiple) || correctAnswers.length > 1;

  const handleToggle = (optionId) => {
    if (showResult) return;
    let newSelected;
    if (isMultiple) {
      newSelected = selectedAnswers.includes(optionId)
        ? selectedAnswers.filter(id => id !== optionId)
        : [...selectedAnswers, optionId];
    } else {
      newSelected = selectedAnswers.includes(optionId) ? [] : [optionId];
    }
    setSelectedAnswers(newSelected);
    onAnswer(newSelected.length === 1 ? newSelected[0] : newSelected);
  };

  const correctAnswerDisplay = (() => {
    if (Array.isArray(correctAnswers) && correctAnswers.length > 0) {
      return correctAnswers.map(caId => {
        const optIdx = options.findIndex(o => String(o.id) === String(caId));
        if (optIdx !== -1) {
          const letter = String.fromCharCode(65 + optIdx);
          return `${letter}${options[optIdx].text ? ': ' + options[optIdx].text : ''}`;
        }
        return String(caId).toUpperCase();
      }).join(', ');
    }
    return result?.correct_answer_display || '';
  })();

  const getResultIcon = (option) => {
    const isSelected = selectedAnswers.includes(option.id);
    const isCorrectOption = correctAnswers.includes(option.id);
    if (isCorrectOption && isSelected) return <FiCheck style={{ color: '#16a34a', flexShrink: 0 }} />;
    if (!isCorrectOption && isSelected) return <FiX style={{ color: '#dc2626', flexShrink: 0 }} />;
    if (isCorrectOption && !isSelected) return <FiAlertCircle style={{ color: '#d97706', flexShrink: 0 }} />;
    return null;
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0' }}>
      {/* Question content */}
      {question.content && (
        <p style={{ fontSize: '16px', fontWeight: '600', color: '#111827', marginBottom: '20px', lineHeight: '1.6' }}>
          <RichMathContent content={question.content} />
        </p>
      )}

      <QuestionMediaDisplay question={question} />

      {/* Type hint */}
      {isMultiple && !showResult && (
        <p style={{ fontSize: '12px', color: '#6b7280', marginBottom: '12px', fontStyle: 'italic' }}>
          Có thể chọn nhiều đáp án
        </p>
      )}

      {/* Options */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        {options.map((option, index) => {
          const displayLabel = String.fromCharCode(65 + index);
          return (
            <button
              type="button"
              key={`${question.id}-${option.id}`}
              onClick={() => handleToggle(option.id)}
              disabled={showResult}
              style={getOptionStyle(option, selectedAnswers, showResult, correctAnswers, hoveredOptionId === option.id)}
              onMouseEnter={() => {
                if (!showResult) setHoveredOptionId(option.id);
              }}
              onMouseLeave={() => {
                setHoveredOptionId((prev) => (prev === option.id ? null : prev));
              }}
            >
              <span style={getCircleStyle(option, selectedAnswers, showResult, correctAnswers)}>
                {displayLabel}
              </span>
              <span style={{ fontSize: '15px', color: '#111827', fontWeight: '500', flex: 1 }}>
                <RichMathContent content={option.text} inline />
              </span>
              {showResult && getResultIcon(option)}
            </button>
          );
        })}
      </div>

      {/* Correct answer display */}
      {showResult && correctAnswerDisplay && (
        <div style={{
          marginTop: '16px',
          padding: '12px 16px',
          backgroundColor: '#f0fdf4',
          border: '1px solid #bbf7d0',
          borderRadius: '8px',
        }}>
          <p style={{ fontSize: '13px', color: '#166534', margin: 0 }}>
            <strong>Đáp án đúng:</strong> <RichMathContent content={correctAnswerDisplay} inline />
          </p>
        </div>
      )}

      {/* Explanation */}
      {showResult && question.explanation && (
        <div style={{
          marginTop: '8px',
          padding: '12px 16px',
          backgroundColor: '#eff6ff',
          border: '1px solid #bfdbfe',
          borderRadius: '8px',
        }}>
          <p style={{ fontSize: '13px', color: '#1e40af', margin: 0 }}>
            <strong>Giải thích:</strong> <RichMathContent content={question.explanation} inline />
          </p>
        </div>
      )}
    </div>
  );
}

export default McqQuestion;
