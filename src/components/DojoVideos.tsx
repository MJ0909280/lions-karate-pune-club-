import { useEffect, useMemo, useState } from 'react';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '../firebase';
import {
  DEFAULT_DOJO_VIDEOS,
  DojoVideo,
  DojoVideoCategory,
  DOJO_VIDEOS_UPDATED_EVENT
} from '../types';
import { parseVideoMedia } from '../utils/videoMedia';
import { Film, Play, Sparkles, Video } from 'lucide-react';

type VideoFilter = 'All' | DojoVideoCategory;

const VIDEO_FILTERS: VideoFilter[] = ['All', 'Training', 'Kata', 'Tournament', 'Self-Defense'];

// Session-level memory cache to minimize Firestore reads across navigation
let cachedDojoVideos: DojoVideo[] | null = null;

export function invalidateDojoVideosCache() {
  cachedDojoVideos = null;
}

function sortVideos(list: DojoVideo[]): DojoVideo[] {
  return [...list].sort((a, b) => {
    if (a.isFeatured !== b.isFeatured) {
      return a.isFeatured ? -1 : 1;
    }
    const orderA = typeof a.displayOrder === 'number' ? a.displayOrder : 9999;
    const orderB = typeof b.displayOrder === 'number' ? b.displayOrder : 9999;
    if (orderA !== orderB) {
      return orderA - orderB;
    }
    return (b.createdAt || 0) - (a.createdAt || 0);
  });
}

export default function DojoVideos() {
  const [videos, setVideos] = useState<DojoVideo[]>(
    () => cachedDojoVideos || DEFAULT_DOJO_VIDEOS
  );
  const [activeFilter, setActiveFilter] = useState<VideoFilter>('All');
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [brokenThumbs, setBrokenThumbs] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState<boolean>(!cachedDojoVideos);

  useEffect(() => {
    let isMounted = true;

    const loadVideos = async (forceRefresh = false) => {
      if (!forceRefresh && cachedDojoVideos) {
        setVideos(cachedDojoVideos);
        setLoading(false);
        return;
      }

      try {
        const q = query(collection(db, 'dojo_videos'), where('isPublished', '==', true));
        const snap = await getDocs(q);

        if (!isMounted) return;

        if (!snap.empty) {
          const rows: DojoVideo[] = snap.docs.map((docSnap) => ({
            id: docSnap.id,
            ...(docSnap.data() as Omit<DojoVideo, 'id'>)
          }));
          const sorted = sortVideos(rows);
          cachedDojoVideos = sorted;
          setVideos(sorted);
        } else {
          cachedDojoVideos = DEFAULT_DOJO_VIDEOS;
          setVideos(DEFAULT_DOJO_VIDEOS);
        }
      } catch (err) {
        console.warn('Dojo Videos fell back to official Cloudinary defaults:', err);
        if (isMounted && !cachedDojoVideos) {
          setVideos(DEFAULT_DOJO_VIDEOS);
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    loadVideos();

    const handleUpdateEvent = () => {
      cachedDojoVideos = null;
      loadVideos(true);
    };

    const handleStorageEvent = (e: StorageEvent) => {
      if (e.key === 'lkcp_videos_sync') {
        cachedDojoVideos = null;
        loadVideos(true);
      }
    };

    window.addEventListener(DOJO_VIDEOS_UPDATED_EVENT, handleUpdateEvent);
    window.addEventListener('storage', handleStorageEvent);

    return () => {
      isMounted = false;
      window.removeEventListener(DOJO_VIDEOS_UPDATED_EVENT, handleUpdateEvent);
      window.removeEventListener('storage', handleStorageEvent);
    };
  }, []);

  const filteredVideos = useMemo(() => {
    if (activeFilter === 'All') return videos;
    return videos.filter((v) => v.category === activeFilter);
  }, [videos, activeFilter]);

  const countsByFilter = useMemo(() => {
    const counts: Record<VideoFilter, number> = {
      All: videos.length,
      Training: 0,
      Kata: 0,
      Tournament: 0,
      'Self-Defense': 0
    };
    videos.forEach((v) => {
      if (v.category in counts) {
        counts[v.category] += 1;
      }
    });
    return counts;
  }, [videos]);

  return (
    <section
      id="dojo-videos"
      className="py-16 sm:py-20 bg-[#0a0909] border-t border-zinc-900 no-print"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
        {/* Header & Category Filter */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="flex items-center gap-2.5">
              <span className="h-px w-6 bg-[#9B1B20]" />
              <span className="font-mono text-[11px] uppercase tracking-[0.25em] text-[#C9A96E] font-bold">
                Dojo Action &amp; Highlights
              </span>
            </div>
            <h2 className="font-heading text-2xl sm:text-4xl font-black uppercase tracking-wider text-white">
              Live Training &amp; Tournament Videos
            </h2>
            <p className="text-sm text-zinc-400 leading-relaxed">
              Watch authentic Shotokan Karate practice, Kata forms, and championship clips from our Pune branches.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Filter dojo videos by category"
            className="flex flex-wrap items-center gap-2"
          >
            {VIDEO_FILTERS.map((filter) => {
              const active = activeFilter === filter;
              const count = countsByFilter[filter];
              return (
                <button
                  key={filter}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setActiveFilter(filter);
                    setPlayingId(null);
                  }}
                  className={`min-h-[44px] px-4 py-2 rounded-lg font-heading text-xs font-bold uppercase tracking-wider transition-all cursor-pointer border flex items-center gap-2 ${
                    active
                      ? 'bg-[#9B1B20] border-[#9B1B20] text-white shadow-lg shadow-red-950/40'
                      : 'bg-slate-950 border-zinc-800 text-zinc-300 hover:border-[#C9A96E]/50 hover:text-white'
                  }`}
                >
                  <span>{filter}</span>
                  <span
                    className={`font-mono text-[10px] ${
                      active ? 'text-white/90' : 'text-zinc-500'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Loading State */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((skeleton) => (
              <div
                key={skeleton}
                className="bg-slate-950 border border-zinc-900 rounded-xl overflow-hidden animate-pulse"
              >
                <div className="aspect-video bg-zinc-900" />
                <div className="p-5 space-y-3">
                  <div className="h-5 w-44 bg-zinc-800 rounded" />
                  <div className="h-4 w-full bg-zinc-900 rounded" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredVideos.length === 0 ? (
          <div className="bg-slate-950 border border-zinc-900 rounded-xl p-10 text-center space-y-3">
            <Video className="w-8 h-8 text-[#C9A96E] mx-auto opacity-80" />
            <p className="text-sm text-zinc-300">
              No {activeFilter} videos published yet.
            </p>
            <button
              type="button"
              onClick={() => setActiveFilter('All')}
              className="min-h-[44px] px-5 py-2 rounded-lg bg-[#9B1B20] hover:bg-red-700 text-white font-heading text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer"
            >
              Show All Videos
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredVideos.map((item) => {
              const parsed = parseVideoMedia(item.videoUrl, item.thumbnailUrl);
              const thumbUrl = parsed.thumbnailUrl;
              const isPlaying = playingId === item.id;
              const hasValidThumb = Boolean(thumbUrl && !brokenThumbs[item.id]);

              return (
                <article
                  key={item.id}
                  className={`group bg-slate-950 rounded-xl overflow-hidden flex flex-col border transition-all duration-300 ${
                    item.isFeatured
                      ? 'border-[#C9A96E]/45 shadow-[0_12px_40px_-15px_rgba(201,169,110,0.18)]'
                      : 'border-zinc-800/90 hover:border-zinc-700'
                  }`}
                >
                  {item.isFeatured && (
                    <div className="h-1 w-full bg-gradient-to-r from-[#9B1B20] via-[#C9A96E] to-[#9B1B20]" />
                  )}

                  {/* 16:9 Click-to-Play Media Container */}
                  <div className="relative aspect-video bg-black border-b border-zinc-900 overflow-hidden">
                    {isPlaying ? (
                      parsed.sourceType === 'youtube' ? (
                        <iframe
                          src={parsed.playbackUrl}
                          title={item.title}
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                          allowFullScreen
                          className="w-full h-full border-0"
                        />
                      ) : (
                        <video
                          src={parsed.playbackUrl}
                          poster={hasValidThumb ? thumbUrl : undefined}
                          controls
                          autoPlay
                          playsInline
                          className="w-full h-full object-contain bg-black"
                        />
                      )
                    ) : (
                      <button
                        type="button"
                        onClick={() => setPlayingId(item.id)}
                        aria-label={`Play video: ${item.title}`}
                        className="w-full h-full relative flex items-center justify-center cursor-pointer focus:outline-none group/play"
                      >
                        {hasValidThumb ? (
                          <img
                            src={thumbUrl}
                            alt={item.title}
                            loading="lazy"
                            onError={() =>
                              setBrokenThumbs((prev) => ({ ...prev, [item.id]: true }))
                            }
                            className="w-full h-full object-cover transition-transform duration-500 group-hover/play:scale-[1.03]"
                          />
                        ) : (
                          <div className="w-full h-full bg-gradient-to-br from-[#161114] via-[#0d0c0e] to-black flex flex-col items-center justify-center gap-2">
                            <Film className="w-8 h-8 text-[#C9A96E]/70" />
                            <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-zinc-500">
                              Dojo Video Clip
                            </span>
                          </div>
                        )}

                        <div className="absolute inset-0 bg-black/35 group-hover/play:bg-black/20 transition-colors" />

                        {item.isFeatured && (
                          <div className="absolute top-3 left-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#0a0909]/85 backdrop-blur-sm border border-[#C9A96E]/40 text-[#C9A96E] font-mono text-[10px] font-bold uppercase tracking-widest">
                            <Sparkles className="w-3 h-3 shrink-0" />
                            <span>Featured</span>
                          </div>
                        )}

                        <div className="relative w-14 h-14 rounded-full bg-[#9B1B20]/95 group-hover/play:bg-[#b82026] text-white flex items-center justify-center shadow-xl border border-white/20 transition-transform duration-200 group-hover/play:scale-110">
                          <Play className="w-6 h-6 fill-current ml-0.5" />
                        </div>
                      </button>
                    )}
                  </div>

                  {/* Card Details */}
                  <div className="p-5 flex-grow flex flex-col justify-between space-y-3">
                    <div className="space-y-1.5">
                      <h3 className="font-heading text-lg font-black uppercase tracking-wide text-white leading-snug">
                        {item.title}
                      </h3>
                      {item.description && (
                        <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed line-clamp-2">
                          {item.description}
                        </p>
                      )}
                    </div>

                    {/* Zero-Pill Unboxed Metadata */}
                    <div className="pt-3 border-t border-zinc-900 flex items-center justify-between text-xs font-mono text-zinc-400">
                      <span className="text-zinc-300 font-semibold">
                        {item.category} · {item.sourceType === 'youtube' ? 'YouTube' : 'Cloudinary HD'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setPlayingId(isPlaying ? null : item.id)}
                        className="text-[#C9A96E] hover:text-amber-300 font-bold uppercase tracking-wider text-[11px] cursor-pointer"
                      >
                        {isPlaying ? 'Close' : 'Watch'}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
