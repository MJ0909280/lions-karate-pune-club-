import { useEffect, useMemo, useState } from 'react';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '../firebase';
import {
  Achievement,
  AchievementDiscipline,
  ACHIEVEMENTS_UPDATED_EVENT,
  DEFAULT_ACHIEVEMENTS
} from '../types';
import { Award, Medal, Trophy } from 'lucide-react';

type FilterOption = 'All' | AchievementDiscipline;

const DISCIPLINE_FILTERS: FilterOption[] = ['All', 'Karate', 'Kickboxing', 'Self-Defense'];

// Session-level memory cache to minimize Firestore reads across navigation
let cachedAchievements: Achievement[] | null = null;

export function invalidateHallOfChampionsCache() {
  cachedAchievements = null;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'LC';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function getMedalTone(rankMedal: string) {
  const normalized = rankMedal.toLowerCase();
  if (normalized.includes('1st') || normalized.includes('gold') || normalized.includes('champion')) {
    return {
      text: 'text-[#C9A96E]',
      border: 'border-[#C9A96E]/40',
      bg: 'bg-[#C9A96E]/10',
      Icon: Trophy
    };
  }
  if (normalized.includes('2nd') || normalized.includes('silver')) {
    return {
      text: 'text-zinc-200',
      border: 'border-zinc-400/35',
      bg: 'bg-zinc-400/10',
      Icon: Medal
    };
  }
  if (normalized.includes('3rd') || normalized.includes('bronze')) {
    return {
      text: 'text-amber-500',
      border: 'border-amber-600/40',
      bg: 'bg-amber-600/10',
      Icon: Medal
    };
  }
  return {
    text: 'text-[#FF4D52]',
    border: 'border-[#9B1B20]/45',
    bg: 'bg-[#9B1B20]/15',
    Icon: Award
  };
}

function sortAchievements(list: Achievement[]): Achievement[] {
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

export default function HallOfChampions() {
  const [achievements, setAchievements] = useState<Achievement[]>(
    () => cachedAchievements || DEFAULT_ACHIEVEMENTS
  );
  const [activeFilter, setActiveFilter] = useState<FilterOption>('All');
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState<boolean>(!cachedAchievements);

  useEffect(() => {
    let isMounted = true;

    const loadAchievements = async (forceRefresh = false) => {
      if (!forceRefresh && cachedAchievements) {
        setAchievements(cachedAchievements);
        setLoading(false);
        return;
      }

      try {
        const q = query(collection(db, 'achievements'), where('isPublished', '==', true));
        const snap = await getDocs(q);

        if (!isMounted) return;

        if (!snap.empty) {
          const rows: Achievement[] = snap.docs.map((docSnap) => ({
            id: docSnap.id,
            ...(docSnap.data() as Omit<Achievement, 'id'>)
          }));
          const sorted = sortAchievements(rows);
          cachedAchievements = sorted;
          setAchievements(sorted);
        } else {
          // Live defaults shown before Admin opens & initializes the collection
          cachedAchievements = DEFAULT_ACHIEVEMENTS;
          setAchievements(DEFAULT_ACHIEVEMENTS);
        }
      } catch (err) {
        console.warn('Hall of Champions fell back to live defaults:', err);
        if (isMounted && !cachedAchievements) {
          setAchievements(DEFAULT_ACHIEVEMENTS);
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    loadAchievements();

    const handleUpdateEvent = () => {
      cachedAchievements = null;
      loadAchievements(true);
    };

    const handleStorageEvent = (e: StorageEvent) => {
      if (e.key === 'lkcp_achievements_sync') {
        cachedAchievements = null;
        loadAchievements(true);
      }
    };

    window.addEventListener(ACHIEVEMENTS_UPDATED_EVENT, handleUpdateEvent);
    window.addEventListener('storage', handleStorageEvent);

    return () => {
      isMounted = false;
      window.removeEventListener(ACHIEVEMENTS_UPDATED_EVENT, handleUpdateEvent);
      window.removeEventListener('storage', handleStorageEvent);
    };
  }, []);

  const filteredAchievements = useMemo(() => {
    if (activeFilter === 'All') return achievements;
    return achievements.filter((item) => item.discipline === activeFilter);
  }, [achievements, activeFilter]);

  const countsByFilter = useMemo(() => {
    const counts: Record<FilterOption, number> = {
      All: achievements.length,
      Karate: 0,
      Kickboxing: 0,
      'Self-Defense': 0
    };
    achievements.forEach((item) => {
      if (item.discipline in counts) {
        counts[item.discipline] += 1;
      }
    });
    return counts;
  }, [achievements]);

  return (
    <section
      id="hall-of-champions"
      className="py-16 sm:py-20 bg-[#0a0909] border-t border-zinc-900 no-print"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
        {/* Editorial Header & Discipline Filter */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="flex items-center gap-2.5">
              <span className="h-px w-6 bg-[#9B1B20]" />
              <span className="font-mono text-[11px] uppercase tracking-[0.25em] text-[#C9A96E] font-bold">
                Hall of Champions
              </span>
            </div>
            <h2 className="font-heading text-2xl sm:text-4xl font-black uppercase tracking-wider text-white">
              Dojo Pride &amp; Tournament Winners
            </h2>
            <p className="text-sm text-zinc-400 leading-relaxed">
              Celebrating Lions Karate Club Pune athletes representing Narhe and South Pune on ZP School, District, and State stages.
            </p>
          </div>

          {/* Discipline Filter Tabs (44px+ tap targets) */}
          <div
            role="tablist"
            aria-label="Filter champions by discipline"
            className="flex flex-wrap items-center gap-2"
          >
            {DISCIPLINE_FILTERS.map((filter) => {
              const active = activeFilter === filter;
              const count = countsByFilter[filter];
              return (
                <button
                  key={filter}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveFilter(filter)}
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

        {/* Loading Skeleton */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2].map((skeleton) => (
              <div
                key={skeleton}
                className="bg-slate-950 border border-zinc-900 rounded-xl overflow-hidden animate-pulse"
              >
                <div className="aspect-[4/3] bg-zinc-900" />
                <div className="p-6 space-y-3">
                  <div className="h-4 w-28 bg-zinc-800 rounded" />
                  <div className="h-6 w-48 bg-zinc-800 rounded" />
                  <div className="h-4 w-56 bg-zinc-900 rounded" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredAchievements.length === 0 ? (
          <div className="bg-slate-950 border border-zinc-900 rounded-xl p-10 text-center space-y-3">
            <Award className="w-8 h-8 text-[#C9A96E] mx-auto opacity-80" />
            <p className="text-sm text-zinc-300">
              No {activeFilter} tournament winners are published yet.
            </p>
            <button
              type="button"
              onClick={() => setActiveFilter('All')}
              className="min-h-[44px] px-5 py-2 rounded-lg bg-[#9B1B20] hover:bg-red-700 text-white font-heading text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer"
            >
              Show All Champions
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredAchievements.map((item) => {
              const hasValidPhoto = Boolean(item.photoUrl && !brokenImages[item.id]);
              const tone = getMedalTone(item.rankMedal);
              const MedalIcon = tone.Icon;

              return (
                <article
                  key={item.id}
                  className={`group relative bg-slate-950 rounded-xl overflow-hidden flex flex-col border transition-all duration-300 ${
                    item.isFeatured
                      ? 'border-[#C9A96E]/45 shadow-[0_12px_40px_-15px_rgba(201,169,110,0.2)]'
                      : 'border-zinc-800/90 hover:border-zinc-700'
                  }`}
                >
                  {/* Featured Top Accent Hairline */}
                  {item.isFeatured && (
                    <div className="h-1 w-full bg-gradient-to-r from-[#9B1B20] via-[#C9A96E] to-[#9B1B20]" />
                  )}

                  {/* Student Photo or Bespoke Dojo Championship Crest Fallback */}
                  <div className="relative aspect-[4/3] bg-[#0d0c0e] overflow-hidden border-b border-zinc-900">
                    {hasValidPhoto ? (
                      <img
                        src={item.photoUrl}
                        alt={`${item.studentName} — ${item.rankMedal} at ${item.tournamentName}`}
                        loading="lazy"
                        onError={() =>
                          setBrokenImages((prev) => ({ ...prev, [item.id]: true }))
                        }
                        className="w-full h-full object-cover object-top transition-transform duration-500 group-hover:scale-[1.03]"
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center relative bg-gradient-to-b from-[#171214] via-[#0d0c0e] to-[#0a0909] p-6">
                        <div className="absolute inset-0 opacity-[0.06] bg-[radial-gradient(#C9A96E_1px,transparent_1px)] [background-size:18px_18px]" />
                        <div className="relative flex flex-col items-center gap-3">
                          <div className="w-20 h-20 rounded-full border border-[#C9A96E]/40 bg-slate-950/90 flex items-center justify-center shadow-inner relative">
                            <MedalIcon className={`w-9 h-9 ${tone.text}`} />
                            <span className="absolute -bottom-2 px-2 py-0.5 bg-[#0a0909] border border-zinc-800 rounded text-[10px] font-mono font-bold tracking-widest text-[#C9A96E]">
                              {getInitials(item.studentName)}
                            </span>
                          </div>
                          <span className="font-mono text-[10px] uppercase tracking-[0.25em] text-zinc-500">
                            Official Honor Roll
                          </span>
                        </div>
                      </div>
                    )}

                    {/* Subtle Top-Left Featured Eyebrow */}
                    {item.isFeatured && (
                      <div className="absolute top-3 left-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#0a0909]/85 backdrop-blur-sm border border-[#C9A96E]/40 text-[#C9A96E] font-mono text-[10px] font-bold uppercase tracking-widest">
                        <Trophy className="w-3 h-3 shrink-0" />
                        <span>Featured</span>
                      </div>
                    )}
                  </div>

                  {/* Card Details */}
                  <div className="p-6 flex-grow flex flex-col justify-between space-y-4">
                    <div className="space-y-2.5">
                      {/* Rank / Medal Highlight */}
                      <div
                        className={`inline-flex items-center gap-2 px-3 py-1 rounded border text-xs font-heading font-extrabold uppercase tracking-wider ${tone.bg} ${tone.border} ${tone.text}`}
                      >
                        <MedalIcon className="w-3.5 h-3.5 shrink-0" />
                        <span>{item.rankMedal}</span>
                      </div>

                      <h3 className="font-heading text-xl font-black uppercase tracking-wide text-white leading-snug">
                        {item.studentName}
                      </h3>

                      <p className="text-sm text-zinc-200 font-medium leading-snug">
                        {item.tournamentName}
                      </p>
                    </div>

                    {/* Zero-Pill Unboxed Metadata Footer */}
                    <div className="pt-3 border-t border-zinc-900 flex items-center justify-between text-xs font-mono text-zinc-400">
                      <span className="text-zinc-300 font-semibold">
                        {item.discipline} · {item.year}
                      </span>
                      <span className="text-[#C9A96E]/80 text-[10px] uppercase tracking-widest">
                        LKCP
                      </span>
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
