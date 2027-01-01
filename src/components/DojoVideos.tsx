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
import { Film, Play, Video } from 'lucide-react';

type VideoFilter = 'All' | DojoVideoCategory;

const VIDEO_FILTERS: VideoFilter[] = ['All', 'Training', 'Kata', 'Tournament', 'Self-Defense'];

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
      className="py-16 sm:py-20 px-4 sm:px-6 lg:px-8 bg-[#0a0909] border-t border-zinc-900 no-print"
    >
      <div className="max-w-7xl mx-auto space-y-10">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-zinc-800/80 pb-5">
          <div className="space-y-1.5">
            <span className="font-mono text-[10px] uppercase tracking-[0.25em] text-amber-500 font-bold block">
              DOJO ACTION &amp; HIGHLIGHTS
            </span>
            <h2 className="font-heading text-2xl sm:text-4xl font-black uppercase tracking-wider text-white">
              Live Training &amp; Tournament Videos
            </h2>
            <p className="text-xs sm:text-sm text-zinc-400 max-w-2xl">
              Watch authentic Shotokan Karate practice, Kata forms, and championship clips from our Pune branches.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Filter dojo videos by category"
            className="flex flex-wrap items-center gap-1.5 bg-slate-950 border border-zinc-800 p-1.5 rounded-xl self-start lg:self-auto"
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
                  className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs font-heading font-bold uppercase tracking-wider transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#9B1B20] text-white shadow'
                      : 'text-zinc-400 hover:text-white hover:bg-slate-900'
                  }`}
                >
                  <span>{filter}</span>
                  <span
                    className={`font-mono text-[10px] tabular-nums ${
                      active ? 'text-red-100' : 'text-zinc-500'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((skeleton) => (
              <div
                key={skeleton}
                className="bg-slate-950 border border-zinc-800 rounded-2xl overflow-hidden animate-pulse"
              >
                <div className="aspect-video bg-slate-900" />
                <div className="p-5 space-y-3">
                  <div className="h-5 w-44 bg-zinc-800 rounded" />
                  <div className="h-4 w-full bg-zinc-900 rounded" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredVideos.length === 0 ? (
          <div className="bg-slate-950 border border-zinc-800 rounded-2xl p-10 text-center space-y-3">
            <Video className="w-8 h-8 text-amber-500 mx-auto" />
            <p className="text-sm text-zinc-400">
              No {activeFilter} videos published yet.
            </p>
            <button
              type="button"
              onClick={() => setActiveFilter('All')}
              className="min-h-[42px] px-5 py-2 rounded-lg bg-[#9B1B20] hover:bg-red-700 text-white text-xs font-heading font-bold uppercase tracking-wider transition-colors cursor-pointer"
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
                  className="group bg-slate-950 border border-zinc-800 rounded-2xl overflow-hidden flex flex-col shadow-xl"
                >
                  <div className="relative aspect-video bg-black overflow-hidden">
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
                          preload="metadata"
                          className="w-full h-full object-contain bg-black"
                        />
                      )
                    ) : (
                      <button
                        type="button"
                        onClick={() => setPlayingId(item.id)}
                        aria-label={`Play video: ${item.title}`}
                        className="w-full h-full relative flex items-center justify-center cursor-pointer focus-visible:outline-none group/play"
                      >
                        {hasValidThumb ? (
                          <img
                            src={thumbUrl}
                            alt={item.title}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            onError={() =>
                              setBrokenThumbs((prev) => ({ ...prev, [item.id]: true }))
                            }
                            className="w-full h-full object-cover transition-transform duration-300 group-hover/play:scale-[1.03]"
                          />
                        ) : (
                          <div className="w-full h-full bg-slate-950 flex flex-col items-center justify-center gap-2">
                            <Film className="w-8 h-8 text-amber-400" />
                            <span className="font-mono text-[10px] uppercase tracking-widest text-zinc-400">
                              Dojo Video Clip
                            </span>
                          </div>
                        )}

                        <div className="absolute inset-0 bg-black/35 group-hover/play:bg-black/20 transition-colors" />

                        <div className="relative w-14 h-14 rounded-full bg-[#9B1B20]/95 group-hover/play:bg-red-600 text-white flex items-center justify-center shadow-xl border-2 border-white/80 transition-transform duration-200 group-hover/play:scale-105">
                          <Play className="w-6 h-6 fill-current ml-0.5" />
                        </div>
                      </button>
                    )}
                  </div>

                  <div className="p-5 flex-grow flex flex-col justify-between space-y-3">
                    <div className="space-y-1.5">
                      <h3 className="font-heading text-lg font-black uppercase text-white leading-snug tracking-wide">
                        {item.title}
                      </h3>
                      {item.description && (
                        <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed line-clamp-2">
                          {item.description}
                        </p>
                      )}
                    </div>

                    <div className="pt-3 border-t border-zinc-800/80 flex items-center justify-between text-xs font-mono text-zinc-500">
                      <span>
                        {item.category} · {item.sourceType === 'youtube' ? 'YouTube' : 'Dojo Clip'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setPlayingId(isPlaying ? null : item.id)}
                        className="text-amber-400 hover:text-amber-300 font-bold uppercase tracking-wider cursor-pointer"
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
