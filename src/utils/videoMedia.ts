import { DojoVideoSourceType } from '../types';

export interface ParsedVideoMedia {
  valid: boolean;
  sourceType: DojoVideoSourceType;
  normalizedUrl: string;
  playbackUrl: string;
  thumbnailUrl: string;
  youtubeId?: string;
  error?: string;
}

export function extractYouTubeVideoId(url: string): string | null {
  try {
    const parsed = new URL(url.trim());
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();

    if (host === 'youtu.be') {
      const id = parsed.pathname.split('/').filter(Boolean)[0];
      return id && /^[a-zA-Z0-9_-]{6,20}$/.test(id) ? id : null;
    }

    if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
      if (parsed.pathname === '/watch') {
        const id = parsed.searchParams.get('v');
        return id && /^[a-zA-Z0-9_-]{6,20}$/.test(id) ? id : null;
      }
      const segments = parsed.pathname.split('/').filter(Boolean);
      if (
        segments.length >= 2 &&
        (segments[0] === 'shorts' || segments[0] === 'embed' || segments[0] === 'live')
      ) {
        const id = segments[1];
        return id && /^[a-zA-Z0-9_-]{6,20}$/.test(id) ? id : null;
      }
    }
  } catch {
    return null;
  }
  return null;
}

export function buildCloudinaryOptimizedVideoUrl(url: string): string {
  if (!url.includes('res.cloudinary.com') || !url.includes('/video/upload/')) {
    return url;
  }
  if (url.includes('/video/upload/q_auto') || url.includes('/video/upload/f_auto')) {
    return url;
  }
  return url.replace('/video/upload/', '/video/upload/q_auto/f_auto/');
}

export function deriveCloudinaryPosterUrl(url: string): string {
  if (!url.includes('res.cloudinary.com') || !url.includes('/video/upload/')) {
    return '';
  }
  const cleanUrl = url.split('?')[0];
  const withTransform = cleanUrl.replace(
    /\/video\/upload\/(?:[^/]+\/)*(?=v\d+\/)/,
    '/video/upload/so_1,q_auto,f_auto,w_800/'
  );
  const finalTransform =
    withTransform === cleanUrl
      ? cleanUrl.replace('/video/upload/', '/video/upload/so_1,q_auto,f_auto,w_800/')
      : withTransform;

  return finalTransform.replace(/\.(mp4|mov|webm|m4v|mkv)$/i, '.jpg');
}

export function parseVideoMedia(rawInput: string, customThumbnailUrl?: string): ParsedVideoMedia {
  const trimmed = rawInput.trim();
  const customThumb = customThumbnailUrl?.trim() || '';

  if (!trimmed) {
    return {
      valid: false,
      sourceType: 'cloudinary',
      normalizedUrl: '',
      playbackUrl: '',
      thumbnailUrl: customThumb,
      error: 'Please enter a Cloudinary MP4 URL or a YouTube video link.'
    };
  }

  const ytId = extractYouTubeVideoId(trimmed);
  if (ytId) {
    const cleanWatchUrl = `https://www.youtube.com/watch?v=${ytId}`;
    return {
      valid: true,
      sourceType: 'youtube',
      normalizedUrl: cleanWatchUrl,
      playbackUrl: `https://www.youtube-nocookie.com/embed/${ytId}?autoplay=1&rel=0`,
      thumbnailUrl: customThumb || `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`,
      youtubeId: ytId
    };
  }

  const isLocalPath = trimmed.startsWith('/');
  const isHttpUrl = /^https?:\/\//i.test(trimmed);

  if (!isLocalPath && !isHttpUrl) {
    return {
      valid: false,
      sourceType: 'cloudinary',
      normalizedUrl: trimmed,
      playbackUrl: trimmed,
      thumbnailUrl: customThumb,
      error: 'URL must start with https:// (Cloudinary or YouTube) or / for local files.'
    };
  }

  if (trimmed.includes('res.cloudinary.com')) {
    const optimized = buildCloudinaryOptimizedVideoUrl(trimmed);
    const derivedThumb = customThumb || deriveCloudinaryPosterUrl(trimmed);
    return {
      valid: true,
      sourceType: 'cloudinary',
      normalizedUrl: optimized,
      playbackUrl: optimized,
      thumbnailUrl: derivedThumb
    };
  }

  if (/\.(mp4|webm|mov|m4v)(\?.*)?$/i.test(trimmed) || isLocalPath) {
    return {
      valid: true,
      sourceType: 'cloudinary',
      normalizedUrl: trimmed,
      playbackUrl: trimmed,
      thumbnailUrl: customThumb
    };
  }

  return {
    valid: false,
    sourceType: 'cloudinary',
    normalizedUrl: trimmed,
    playbackUrl: trimmed,
    thumbnailUrl: customThumb,
    error: 'Use a Cloudinary video link (res.cloudinary.com/.../*.mp4) or a valid YouTube link.'
  };
}
