import { useEffect, useState } from 'react';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { Star, Quote, MapPin } from 'lucide-react';
import { db } from '../firebase';
import {
  DEFAULT_PARENT_REVIEWS,
  PARENT_REVIEWS_UPDATED_EVENT,
  ParentReview
} from '../types';

let cachedParentReviews: ParentReview[] | null = null;

export function invalidateParentReviewsCache() {
  cachedParentReviews = null;
}

function sortReviews(list: ParentReview[]): ParentReview[] {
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

function syncWindowReviews(rows: ParentReview[]) {
  if (typeof window !== 'undefined') {
    (window as unknown as { __lkcpPublishedReviews?: ParentReview[] }).__lkcpPublishedReviews = rows;
    window.dispatchEvent(new Event(PARENT_REVIEWS_UPDATED_EVENT));
  }
}

export default function Testimonials() {
  const [reviews, setReviews] = useState<ParentReview[]>(
    () => cachedParentReviews || DEFAULT_PARENT_REVIEWS
  );

  useEffect(() => {
    let isMounted = true;

    const loadReviews = async (forceRefresh = false) => {
      if (!forceRefresh && cachedParentReviews) {
        setReviews(cachedParentReviews);
        syncWindowReviews(cachedParentReviews);
        return;
      }

      try {
        const q = query(collection(db, 'parent_reviews'), where('isPublished', '==', true));
        const snap = await getDocs(q);
        if (!isMounted) return;

        if (!snap.empty) {
          const rows: ParentReview[] = snap.docs.map((docSnap) => ({
            id: docSnap.id,
            ...(docSnap.data() as Omit<ParentReview, 'id'>)
          }));
          const sorted = sortReviews(rows);
          cachedParentReviews = sorted;
          setReviews(sorted);
          syncWindowReviews(sorted);
        } else {
          cachedParentReviews = DEFAULT_PARENT_REVIEWS;
          setReviews(DEFAULT_PARENT_REVIEWS);
          syncWindowReviews(DEFAULT_PARENT_REVIEWS);
        }
      } catch (err) {
        console.warn('Testimonials fell back to default reviews:', err);
        if (isMounted && !cachedParentReviews) {
          setReviews(DEFAULT_PARENT_REVIEWS);
          syncWindowReviews(DEFAULT_PARENT_REVIEWS);
        }
      }
    };

    loadReviews();

    const handleStorage = (e: StorageEvent) => {
      if (e.key === 'lkcp_reviews_sync') {
        cachedParentReviews = null;
        loadReviews(true);
      }
    };

    const handleManualSync = () => {
      if (!cachedParentReviews) {
        loadReviews(true);
      }
    };

    window.addEventListener('storage', handleStorage);
    window.addEventListener(PARENT_REVIEWS_UPDATED_EVENT, handleManualSync);

    return () => {
      isMounted = false;
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener(PARENT_REVIEWS_UPDATED_EVENT, handleManualSync);
    };
  }, []);

  return (
    <div id="testimonials" className="space-y-6 scroll-mt-24">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-zinc-800/80 pb-4">
        <div>
          <span className="font-mono text-[10px] uppercase tracking-[0.25em] text-amber-500 font-bold block">
            PUNE PARENT FEEDBACK
          </span>
          <h2 className="font-heading text-2xl sm:text-3xl font-black uppercase tracking-wider text-white mt-1">
            Trusted by Pune Families
          </h2>
          <p className="text-zinc-400 text-xs sm:text-sm mt-1">
            Verified reviews and reflections from parents across Narhe, Dhayari, Ambegaon Pathar &amp; Jambulwadi.
          </p>
        </div>
        <span className="font-mono text-xs font-bold text-amber-400 tabular-nums shrink-0">
          5.0 / 5 Rating • {reviews.length} Reviews
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 grid grid-cols-1 gap-4">
          {reviews.map((t) => {
            const starCount = Math.max(1, Math.min(5, Math.round(t.rating || 5)));
            return (
              <article
                key={t.id}
                className="bg-slate-900/50 border border-zinc-800 rounded-2xl p-5 flex flex-col justify-between space-y-3"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-1 text-amber-400" aria-label={`${starCount} out of 5 stars`}>
                    {Array.from({ length: starCount }).map((_, i) => (
                      <Star key={i} className="w-3.5 h-3.5 fill-current" />
                    ))}
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="inline-flex items-center gap-1 text-[11px] font-mono text-zinc-400">
                      <MapPin className="w-3 h-3 text-red-500 shrink-0" />
                      <span>{t.branchArea}</span>
                    </span>
                    <Quote className="w-4 h-4 text-zinc-600 shrink-0" />
                  </div>
                </div>

                <p className="text-xs sm:text-sm text-zinc-200 leading-relaxed">
                  &ldquo;{t.reviewText}&rdquo;
                </p>

                <div className="pt-2.5 border-t border-zinc-800/80 flex flex-wrap items-center justify-between gap-2">
                  <span className="font-heading font-black text-sm uppercase text-white">
                    {t.authorName}
                  </span>
                  <span className="font-mono text-[11px] text-amber-400">{t.studentContext}</span>
                </div>
              </article>
            );
          })}
        </div>

        <div className="lg:col-span-5 bg-slate-950 border border-zinc-800 rounded-2xl overflow-hidden flex flex-col shadow-xl">
          <div className="px-5 py-3.5 border-b border-zinc-800 flex items-center justify-between bg-slate-900/60">
            <span className="font-heading font-bold text-xs sm:text-sm uppercase tracking-wider text-white">
              Parent Video Testimonial
            </span>
            <span className="font-mono text-[10px] uppercase tracking-wider text-amber-400">
              LKCP Pune
            </span>
          </div>

          <div className="flex-grow bg-black flex items-center justify-center min-h-[260px]">
            <video
              src="https://res.cloudinary.com/dlzdagymx/video/upload/q_auto/f_auto/v1781347453/Check_out_the_full_video_to_see_what_parents_think_of_our_program_At_LIONS_KARATE_CLUB_PUNE_l5vhas.mp4"
              controls
              playsInline
              preload="metadata"
              className="w-full max-h-[420px] object-contain"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
