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
      text: 'text-amber-400',
      Icon: Trophy
    };
  }
  if (normalized.includes('2nd') || normalized.includes('silver')) {
    return {
      text: 'text-zinc-200',
      Icon: Medal
    };
  }
  if (normalized.includes('3rd') || normalized.includes('bronze')) {
    return {
      text: 'text-amber-500',
      Icon: Medal
    };
  }
  return {
    text: 'text-red-400',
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
      className="py-16 sm:py-20 px-4 sm:px-6 lg:px-8 bg-[#0a0909] border-t border-zinc-900 no-print"
    >
      <div className="max-w-7xl mx-auto space-y-10">
        {/* Header & Discipline Filter */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-zinc-800/80 pb-5">
          <div className="space-y-1.5">
            <span className="font-mono text-[10px] uppercase tracking-[0.25em] text-amber-500 font-bold block">
              HALL OF CHAMPIONS • ZP SCHOOL, DISTRICT &amp; STATE
            </span>
            <h2 className="font-heading text-2xl sm:text-4xl font-black uppercase tracking-wider text-white">
              Dojo Pride &amp; Tournament Winners
            </h2>
            <p className="text-xs sm:text-sm text-zinc-400 max-w-2xl">
              Celebrating Lions Karate Club Pune athletes representing South Pune on competitive stages.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Filter champions by discipline"
            className="flex flex-wrap items-center gap-1.5 bg-slate-950 border border-zinc-800 p-1.5 rounded-xl self-start lg:self-auto"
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

        {/* Loading Skeleton */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((skeleton) => (
              <div
                key={skeleton}
                className="bg-slate-950 border border-zinc-800 rounded-2xl overflow-hidden animate-pulse"
              >
                <div className="aspect-[4/3] bg-slate-900" />
                <div className="p-5 space-y-2.5">
                  <div className="h-4 w-28 bg-zinc-800 rounded" />
                  <div className="h-6 w-48 bg-zinc-800 rounded" />
                  <div className="h-4 w-56 bg-zinc-900 rounded" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredAchievements.length === 0 ? (
          <div className="bg-slate-950 border border-zinc-800 rounded-2xl p-10 text-center space-y-3">
            <Award className="w-8 h-8 text-amber-500 mx-auto" />
            <p className="text-sm text-zinc-400">
              No {activeFilter} tournament winners are published yet.
            </p>
            <button
              type="button"
              onClick={() => setActiveFilter('All')}
              className="min-h-[42px] px-5 py-2 rounded-lg bg-[#9B1B20] hover:bg-red-700 text-white text-xs font-heading font-bold uppercase tracking-wider transition-colors cursor-pointer"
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
                  className="group bg-slate-950 text-white rounded-2xl overflow-hidden flex flex-col border border-zinc-800 shadow-xl"
                >
                  <div className="relative aspect-[4/3] bg-slate-900 overflow-hidden">
                    {hasValidPhoto ? (
                      <img
                        src={item.photoUrl}
                        alt={`${item.studentName} — ${item.rankMedal} at ${item.tournamentName}`}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setBrokenImages((prev) => ({ ...prev, [item.id]: true }))
                        }
                        className="w-full h-full object-cover object-top transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center bg-slate-900 p-6">
                        <div className="w-20 h-20 rounded-full border border-amber-500/50 bg-slate-950 flex items-center justify-center relative">
                          <MedalIcon className={`w-9 h-9 ${tone.text}`} />
                          <span className="absolute -bottom-2 px-2 py-0.5 bg-slate-950 border border-zinc-700 rounded text-[10px] font-mono font-bold tracking-widest text-amber-300">
                            {getInitials(item.studentName)}
                          </span>
                        </div>
                        <span className="font-mono text-[10px] uppercase tracking-widest text-zinc-400 mt-4">
                          Official Honor Roll
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="p-5 flex-grow flex flex-col justify-between space-y-3">
                    <div className="space-y-1.5">
                      <div
                        className={`inline-flex items-center gap-1.5 text-xs font-mono font-bold uppercase tracking-wider ${tone.text}`}
                      >
                        <MedalIcon className="w-3.5 h-3.5 shrink-0" />
                        <span>{item.rankMedal}</span>
                      </div>

                      <h3 className="font-heading text-xl font-black uppercase tracking-wide text-white leading-tight">
                        {item.studentName}
                      </h3>

                      <p className="text-xs sm:text-sm text-zinc-400 leading-snug">
                        {item.tournamentName}
                      </p>
                    </div>

                    <div className="pt-3 border-t border-zinc-800/80 flex items-center justify-between text-xs font-mono text-zinc-500 tabular-nums">
                      <span>
                        {item.discipline} · {item.year}
                      </span>
                      <span className="text-amber-400">LKCP Pune</span>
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
