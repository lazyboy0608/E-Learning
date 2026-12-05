import { useState } from 'react';
import { FiVolume2, FiVideo, FiMaximize2, FiX, FiImage } from 'react-icons/fi';
import { resolveMediaUrl, extractYouTubeEmbedUrl } from '../../../utils/mediaHelpers';

export function QuestionMediaDisplay({ question, compact = false }) {
  const [zoomOpen, setZoomOpen] = useState(false);
  const [imageError, setImageError] = useState(false);

  if (!question) return null;

  const imageUrl = resolveMediaUrl(question.media_image);
  const audioUrl = resolveMediaUrl(question.media_audio);
  const videoUrl = resolveMediaUrl(question.media_video);
  const youtubeEmbed = extractYouTubeEmbedUrl(videoUrl);

  if (!imageUrl && !audioUrl && !videoUrl) {
    return null;
  }

  return (
    <div style={{ marginBottom: compact ? '10px' : '16px', display: 'flex', flexDirection: 'column', gap: compact ? '8px' : '12px' }}>
      {/* Hình ảnh */}
      {imageUrl && !imageError && (
        <div
          style={{
            position: 'relative',
            display: 'inline-block',
            maxWidth: '100%',
            alignSelf: 'flex-start',
            borderRadius: '10px',
            overflow: 'hidden',
            border: '1px solid #e2e8f0',
            backgroundColor: '#f8fafc',
          }}
        >
          <img
            src={imageUrl}
            alt="Hình minh họa câu hỏi"
            onError={() => setImageError(true)}
            onClick={() => setZoomOpen(true)}
            style={{
              display: 'block',
              maxWidth: compact ? '280px' : '520px',
              width: '100%',
              maxHeight: compact ? '160px' : '320px',
              objectFit: 'contain',
              cursor: 'zoom-in',
            }}
          />
          <button
            type="button"
            onClick={() => setZoomOpen(true)}
            title="Phóng to hình ảnh"
            style={{
              position: 'absolute',
              right: '8px',
              bottom: '8px',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              padding: '4px 8px',
              borderRadius: '6px',
              backgroundColor: 'rgba(15, 23, 42, 0.72)',
              color: '#ffffff',
              border: 'none',
              fontSize: '11.5px',
              cursor: 'pointer',
            }}
          >
            <FiMaximize2 size={12} /> Phóng to
          </button>
        </div>
      )}

      {imageUrl && imageError && (
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: '8px 12px',
            borderRadius: '8px',
            backgroundColor: '#fef2f2',
            border: '1px solid #fecaca',
            color: '#b91c1c',
            fontSize: '12.5px',
          }}
        >
          <FiImage size={14} /> Không thể tải hình ảnh câu hỏi.
        </div>
      )}

      {/* Âm thanh (Audio) */}
      {audioUrl && (
        <div
          style={{
            padding: compact ? '8px 12px' : '12px 14px',
            borderRadius: '10px',
            backgroundColor: '#eff6ff',
            border: '1px solid #bfdbfe',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              fontSize: '12.5px',
              fontWeight: 600,
              color: '#1d4ed8',
              marginBottom: '8px',
            }}
          >
            <FiVolume2 size={15} /> Nghe đoạn âm thanh
          </div>
          <audio
            controls
            preload="metadata"
            src={audioUrl}
            style={{ width: '100%', height: '38px' }}
          >
            Trình duyệt của bạn không hỗ trợ phát âm thanh.
          </audio>
        </div>
      )}

      {/* Video */}
      {videoUrl && (
        <div
          style={{
            padding: compact ? '8px 12px' : '12px 14px',
            borderRadius: '10px',
            backgroundColor: '#f8fafc',
            border: '1px solid #cbd5e1',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              fontSize: '12.5px',
              fontWeight: 600,
              color: '#334155',
              marginBottom: '8px',
            }}
          >
            <FiVideo size={15} /> Video minh họa
          </div>
          {youtubeEmbed ? (
            <div style={{ position: 'relative', paddingTop: '56.25%', borderRadius: '8px', overflow: 'hidden', backgroundColor: '#000' }}>
              <iframe
                src={youtubeEmbed}
                title="Video câu hỏi"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', border: 'none' }}
              />
            </div>
          ) : (
            <video
              controls
              preload="metadata"
              playsInline
              src={videoUrl}
              style={{
                width: '100%',
                maxHeight: compact ? '200px' : '360px',
                borderRadius: '8px',
                backgroundColor: '#000000',
              }}
            >
              Trình duyệt của bạn không hỗ trợ phát video.
            </video>
          )}
        </div>
      )}

      {/* Lightbox phóng to ảnh */}
      {zoomOpen && imageUrl && (
        <div
          onClick={() => setZoomOpen(false)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            backgroundColor: 'rgba(15, 23, 42, 0.85)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '24px',
          }}
        >
          <button
            type="button"
            onClick={() => setZoomOpen(false)}
            aria-label="Đóng ảnh phóng to"
            style={{
              position: 'fixed',
              top: '20px',
              right: '20px',
              width: '40px',
              height: '40px',
              borderRadius: '9999px',
              backgroundColor: 'rgba(255,255,255,0.18)',
              color: '#ffffff',
              border: 'none',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <FiX size={22} />
          </button>
          <img
            src={imageUrl}
            alt="Hình minh họa câu hỏi phóng to"
            onClick={(e) => e.stopPropagation()}
            style={{
              maxWidth: '92vw',
              maxHeight: '88vh',
              objectFit: 'contain',
              borderRadius: '10px',
              boxShadow: '0 20px 50px rgba(0,0,0,0.45)',
            }}
          />
        </div>
      )}
    </div>
  );
}

export default QuestionMediaDisplay;
