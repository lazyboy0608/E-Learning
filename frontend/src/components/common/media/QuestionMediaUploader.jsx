import { useState, useRef } from 'react';
import { FiImage, FiVolume2, FiVideo, FiUpload, FiTrash2, FiLink } from 'react-icons/fi';
import questionApi from '../../../api/questionApi';
import { resolveMediaUrl, extractYouTubeEmbedUrl } from '../../../utils/mediaHelpers';

const MEDIA_SLOTS = [
  {
    key: 'media_image',
    type: 'image',
    label: 'Hình ảnh minh họa',
    hint: 'PNG, JPG, WEBP, GIF (tối đa 5MB)',
    accept: 'image/png,image/jpeg,image/webp,image/gif',
    icon: FiImage,
    accent: '#0284c7',
    bg: '#f0f9ff',
    border: '#bae6fd',
  },
  {
    key: 'media_audio',
    type: 'audio',
    label: 'Âm thanh (Audio)',
    hint: 'MP3, WAV, OGG, M4A (tối đa 20MB)',
    accept: 'audio/mpeg,audio/mp3,audio/wav,audio/ogg,audio/mp4,audio/aac,.mp3,.wav,.ogg,.m4a,.aac',
    icon: FiVolume2,
    accent: '#2563eb',
    bg: '#eff6ff',
    border: '#bfdbfe',
  },
  {
    key: 'media_video',
    type: 'video',
    label: 'Video bài giảng / Nghe nhìn',
    hint: 'MP4, WEBM, OGG (tối đa 50MB) hoặc link YouTube',
    accept: 'video/mp4,video/webm,video/ogg,.mp4,.webm,.ogv,.ogg',
    icon: FiVideo,
    accent: '#7c3aed',
    bg: '#f5f3ff',
    border: '#ddd6fe',
  },
];

export function QuestionMediaUploader({
  mediaImage = '',
  mediaAudio = '',
  mediaVideo = '',
  onChange,
}) {
  const [uploading, setUploading] = useState({ image: false, audio: false, video: false });
  const [errors, setErrors] = useState({ image: '', audio: '', video: '' });
  const [urlMode, setUrlMode] = useState({ image: false, audio: false, video: false });
  const fileRefs = {
    image: useRef(null),
    audio: useRef(null),
    video: useRef(null),
  };

  const values = {
    media_image: mediaImage || '',
    media_audio: mediaAudio || '',
    media_video: mediaVideo || '',
  };

  const handleFileSelect = async (slot, file) => {
    if (!file) return;
    setErrors((prev) => ({ ...prev, [slot.type]: '' }));
    setUploading((prev) => ({ ...prev, [slot.type]: true }));

    try {
      const resp = await questionApi.uploadMedia(file, slot.type);
      const uploadedUrl = resp?.data?.url;
      if (resp?.success && uploadedUrl) {
        onChange(slot.key, uploadedUrl);
      } else {
        setErrors((prev) => ({ ...prev, [slot.type]: resp?.message || 'Tải lên thất bại' }));
      }
    } catch (err) {
      const msg =
        err?.response?.data?.message ||
        err?.response?.data?.errors?.file?.[0] ||
        'Không thể tải tệp lên. Vui lòng kiểm tra định dạng và dung lượng.';
      setErrors((prev) => ({ ...prev, [slot.type]: msg }));
    } finally {
      setUploading((prev) => ({ ...prev, [slot.type]: false }));
      if (fileRefs[slot.type]?.current) {
        fileRefs[slot.type].current.value = '';
      }
    }
  };

  const handleClear = (slot) => {
    setErrors((prev) => ({ ...prev, [slot.type]: '' }));
    onChange(slot.key, '');
  };

  return (
    <div
      style={{
        marginTop: '14px',
        padding: '14px 16px',
        borderRadius: '10px',
        border: '1px solid #e2e8f0',
        backgroundColor: '#f8fafc',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', flexWrap: 'wrap', gap: '6px' }}>
        <div>
          <div style={{ fontSize: '13px', fontWeight: 700, color: '#1e293b' }}>
            Đính kèm Đa phương tiện (Ảnh / Audio / Video — tùy chọn)
          </div>
          <div style={{ fontSize: '12px', color: '#64748b' }}>
            Có thể kết hợp đồng thời Hình ảnh + Audio (bài nghe Tiếng Anh) hoặc chèn hình vẽ Toán học, Video minh họa.
          </div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '12px' }}>
        {MEDIA_SLOTS.map((slot) => {
          const Icon = slot.icon;
          const currentVal = values[slot.key];
          const resolvedUrl = resolveMediaUrl(currentVal);
          const youtubeEmbed = slot.type === 'video' ? extractYouTubeEmbedUrl(resolvedUrl) : null;
          const isBusy = uploading[slot.type];
          const errMsg = errors[slot.type];
          const showUrlInput = urlMode[slot.type];

          return (
            <div
              key={slot.key}
              style={{
                padding: '12px',
                borderRadius: '8px',
                border: `1px solid ${currentVal ? slot.border : '#e2e8f0'}`,
                backgroundColor: currentVal ? slot.bg : '#ffffff',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', fontWeight: 600, color: slot.accent }}>
                  <Icon size={15} />
                  <span>{slot.label}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setUrlMode((prev) => ({ ...prev, [slot.type]: !prev[slot.type] }))}
                  title="Nhập URL trực tiếp"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    fontSize: '11.5px',
                    color: '#475569',
                    background: 'transparent',
                    border: 'none',
                    cursor: 'pointer',
                    padding: '2px 6px',
                  }}
                >
                  <FiLink size={12} /> {showUrlInput ? 'Ẩn URL' : 'Dán URL'}
                </button>
              </div>

              <div style={{ fontSize: '11.5px', color: '#64748b' }}>{slot.hint}</div>

              <input
                ref={fileRefs[slot.type]}
                type="file"
                accept={slot.accept}
                style={{ display: 'none' }}
                onChange={(e) => handleFileSelect(slot, e.target.files?.[0])}
              />

              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => fileRefs[slot.type].current?.click()}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '6px 10px',
                    borderRadius: '6px',
                    border: `1px solid ${slot.border}`,
                    backgroundColor: '#ffffff',
                    color: slot.accent,
                    fontSize: '12px',
                    fontWeight: 600,
                    cursor: isBusy ? 'wait' : 'pointer',
                    opacity: isBusy ? 0.65 : 1,
                  }}
                >
                  <FiUpload size={13} />
                  {isBusy ? 'Đang tải lên...' : (currentVal ? 'Thay tệp khác' : 'Chọn tệp từ máy')}
                </button>

                {currentVal && (
                  <button
                    type="button"
                    onClick={() => handleClear(slot)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      padding: '6px 10px',
                      borderRadius: '6px',
                      border: '1px solid #fecaca',
                      backgroundColor: '#fef2f2',
                      color: '#dc2626',
                      fontSize: '12px',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    <FiTrash2 size={13} /> Gỡ bỏ
                  </button>
                )}
              </div>

              {showUrlInput && (
                <input
                  type="url"
                  value={currentVal}
                  onChange={(e) => onChange(slot.key, e.target.value)}
                  placeholder={slot.type === 'video' ? 'Dán link MP4 hoặc YouTube...' : 'Dán URL trực tiếp...'}
                  style={{
                    width: '100%',
                    padding: '6px 10px',
                    borderRadius: '6px',
                    border: '1px solid #cbd5e1',
                    fontSize: '12.5px',
                    backgroundColor: '#ffffff',
                  }}
                />
              )}

              {errMsg && (
                <div style={{ fontSize: '12px', color: '#dc2626', fontWeight: 500 }}>
                  {errMsg}
                </div>
              )}

              {/* Live preview */}
              {resolvedUrl && slot.type === 'image' && (
                <img
                  src={resolvedUrl}
                  alt="Xem trước ảnh"
                  style={{
                    maxHeight: '140px',
                    width: '100%',
                    objectFit: 'contain',
                    borderRadius: '6px',
                    border: '1px solid #e2e8f0',
                    backgroundColor: '#ffffff',
                  }}
                />
              )}

              {resolvedUrl && slot.type === 'audio' && (
                <audio controls preload="metadata" src={resolvedUrl} style={{ width: '100%', height: '36px' }}>
                  Trình duyệt không hỗ trợ audio.
                </audio>
              )}

              {resolvedUrl && slot.type === 'video' && (
                youtubeEmbed ? (
                  <div style={{ position: 'relative', paddingTop: '56.25%', borderRadius: '6px', overflow: 'hidden', backgroundColor: '#000' }}>
                    <iframe
                      src={youtubeEmbed}
                      title="Xem trước video"
                      allowFullScreen
                      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', border: 'none' }}
                    />
                  </div>
                ) : (
                  <video
                    controls
                    preload="metadata"
                    playsInline
                    src={resolvedUrl}
                    style={{ width: '100%', maxHeight: '160px', borderRadius: '6px', backgroundColor: '#000' }}
                  >
                    Trình duyệt không hỗ trợ video.
                  </video>
                )
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default QuestionMediaUploader;
