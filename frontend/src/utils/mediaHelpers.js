/**
 * Chuẩn hóa URL media (Ảnh, Audio, Video) để luôn tải đúng từ Backend ở cả dev và production.
 */
export function resolveMediaUrl(url) {
  if (!url) return '';
  const trimmed = String(url).trim();
  if (!trimmed) return '';

  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith('data:') || trimmed.startsWith('blob:')) {
    return trimmed;
  }

  const apiBase = import.meta.env.VITE_API_URL || 'http://localhost:8000/api';
  const origin = apiBase.replace(/\/api\/?$/i, '');

  if (trimmed.startsWith('/')) {
    return `${origin}${trimmed}`;
  }
  return `${origin}/${trimmed}`;
}

/**
 * Nhận diện link YouTube và chuyển sang URL embed an toàn (youtube-nocookie).
 */
export function extractYouTubeEmbedUrl(url) {
  if (!url) return null;
  const trimmed = String(url).trim();
  const match = trimmed.match(
    /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/
  );
  if (!match) return null;
  return `https://www.youtube-nocookie.com/embed/${match[1]}`;
}
