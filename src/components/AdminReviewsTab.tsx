import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  setDoc,
  updateDoc
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  DEFAULT_PARENT_REVIEWS,
  notifyParentReviewsUpdated,
  ParentReview
} from '../types';
import { invalidateParentReviewsCache } from './Testimonials';
import {
  AlertCircle,
  CheckCircle2,
  Edit2,
  Eye,
  EyeOff,
  MapPin,
  MessageSquareQuote,
  Plus,
  RefreshCw,
  Save,
  Star,
  Trash2,
  X
} from 'lucide-react';

const BRANCH_AREA_OPTIONS = [
  'Manaji Nagar HQ, Narhe',
  'Bhumkar Bridge Branch, Narhe',
  'Jambulwadi Lake View Branch',
  'Dhayari & Sinhagad Road',
  'Ambegaon Pathar & Katraj Bypass',
  'Online 1-on-1 Program'
];

function bumpReviewsSyncCache() {
  invalidateParentReviewsCache();
  notifyParentReviewsUpdated();
  try {
    localStorage.setItem('lkcp_reviews_sync', String(Date.now()));
  } catch {
    // Ignore storage quota errors
  }
}

export default function AdminReviewsTab() {
  const [reviews, setReviews] = useState<ParentReview[]>([]);
  const [loading, setLoading] = useState(true);
  const [seedingDefaults, setSeedingDefaults] = useState(false);
  const seededAttemptedRef = useRef(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [authorName, setAuthorName] = useState('');
  const [studentContext, setStudentContext] = useState('');
  const [branchArea, setBranchArea] = useState(BRANCH_AREA_OPTIONS[0]);
  const [rating, setRating] = useState<number>(5);
  const [reviewText, setReviewText] = useState('');
  const [isPublished, setIsPublished] = useState(true);
  const [isFeatured, setIsFeatured] = useState(true);

  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyRowId, setBusyRowId] = useState<string | null>(null);
  const [visibilityFilter, setVisibilityFilter] = useState<'all' | 'published' | 'hidden'>('all');

  const formTopRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const colRef = collection(db, 'parent_reviews');
    const unsubscribe = onSnapshot(
      colRef,
      async (snapshot) => {
        if (snapshot.empty && !seededAttemptedRef.current) {
          seededAttemptedRef.current = true;
          setSeedingDefaults(true);
          try {
            for (const preset of DEFAULT_PARENT_REVIEWS) {
              const { id, ...payload } = preset;
              await setDoc(doc(db, 'parent_reviews', id), payload);
            }
            bumpReviewsSyncCache();
            setStatusMessage({
              type: 'success',
              text: 'Initialized verified parent testimonials. You can edit, hide, or add new reviews below.'
            });
          } catch (seedErr) {
            console.error('Failed to seed parent reviews:', seedErr);
            try {
              handleFirestoreError(seedErr, OperationType.WRITE, 'parent_reviews');
            } catch {
              setStatusMessage({
                type: 'error',
                text: 'Could not initialize reviews collection. Verify Admin sign-in and Firestore rules.'
              });
            }
          } finally {
            setSeedingDefaults(false);
          }
          return;
        }

        const list: ParentReview[] = snapshot.docs.map((docSnap) => ({
          id: docSnap.id,
          ...(docSnap.data() as Omit<ParentReview, 'id'>)
        }));

        list.sort((a, b) => {
          if (a.isFeatured !== b.isFeatured) return a.isFeatured ? -1 : 1;
          const orderA = typeof a.displayOrder === 'number' ? a.displayOrder : 9999;
          const orderB = typeof b.displayOrder === 'number' ? b.displayOrder : 9999;
          if (orderA !== orderB) return orderA - orderB;
          return (b.createdAt || 0) - (a.createdAt || 0);
        });

        setReviews(list);
        setLoading(false);
      },
      (error) => {
        setLoading(false);
        console.error('Parent reviews listener failed:', error);
        try {
          handleFirestoreError(error, OperationType.LIST, 'parent_reviews');
        } catch {
          setStatusMessage({
            type: 'error',
            text: 'Permission error loading Parent Reviews. Ensure you are signed in as Admin and Firestore rules are deployed.'
          });
        }
      }
    );

    return () => unsubscribe();
  }, []);

  const resetForm = () => {
    setEditingId(null);
    setAuthorName('');
    setStudentContext('');
    setBranchArea(BRANCH_AREA_OPTIONS[0]);
    setRating(5);
    setReviewText('');
    setIsPublished(true);
    setIsFeatured(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setStatusMessage(null);

    const cleanAuthor = authorName.trim();
    const cleanContext = studentContext.trim();
    const cleanBranch = branchArea.trim();
    const cleanQuote = reviewText.trim();
    const safeRating = Math.max(1, Math.min(5, Math.round(Number(rating) || 5)));

    if (!cleanAuthor || !cleanContext || !cleanBranch || cleanQuote.length < 5) {
      setStatusMessage({
        type: 'error',
        text: 'Please fill Reviewer Name, Parent/Student Context, Branch/Area, and at least 5 characters of feedback.'
      });
      return;
    }

    setSaving(true);
    const now = Date.now();

    try {
      if (editingId) {
        const existing = reviews.find((r) => r.id === editingId);
        const updatePayload = {
          authorName: cleanAuthor.slice(0, 120),
          studentContext: cleanContext.slice(0, 160),
          branchArea: cleanBranch.slice(0, 80),
          rating: safeRating,
          reviewText: cleanQuote.slice(0, 1000),
          isPublished,
          isFeatured,
          ...(typeof existing?.displayOrder === 'number' ? { displayOrder: existing.displayOrder } : {}),
          createdAt: existing?.createdAt || now,
          updatedAt: now
        };
        await updateDoc(doc(db, 'parent_reviews', editingId), updatePayload);
        setStatusMessage({
          type: 'success',
          text: `Updated review from "${cleanAuthor}" and synced to website & Google schema.`
        });
      } else {
        const createPayload = {
          authorName: cleanAuthor.slice(0, 120),
          studentContext: cleanContext.slice(0, 160),
          branchArea: cleanBranch.slice(0, 80),
          rating: safeRating,
          reviewText: cleanQuote.slice(0, 1000),
          isPublished,
          isFeatured,
          displayOrder: reviews.length + 1,
          createdAt: now,
          updatedAt: now
        };
        await addDoc(collection(db, 'parent_reviews'), createPayload);
        setStatusMessage({
          type: 'success',
          text: `Added review from "${cleanAuthor}" to Parent Reviews.`
        });
      }

      bumpReviewsSyncCache();
      resetForm();
    } catch (err) {
      console.error('Failed saving parent review:', err);
      try {
        handleFirestoreError(err, editingId ? OperationType.UPDATE : OperationType.CREATE, 'parent_reviews');
      } catch {
        setStatusMessage({
          type: 'error',
          text: 'Could not save review. Check your connection and Admin permissions.'
        });
      }
    } finally {
      setSaving(false);
    }
  };

  const handleEditClick = (item: ParentReview) => {
    setEditingId(item.id);
    setAuthorName(item.authorName);
    setStudentContext(item.studentContext);
    setBranchArea(item.branchArea || BRANCH_AREA_OPTIONS[0]);
    setRating(item.rating || 5);
    setReviewText(item.reviewText);
    setIsPublished(item.isPublished);
    setIsFeatured(item.isFeatured);
    setStatusMessage(null);
    formTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleToggleField = async (item: ParentReview, field: 'isPublished' | 'isFeatured') => {
    setBusyRowId(item.id);
    setStatusMessage(null);
    try {
      const nextValue = !item[field];
      await updateDoc(doc(db, 'parent_reviews', item.id), {
        [field]: nextValue,
        updatedAt: Date.now()
      });
      bumpReviewsSyncCache();
      setStatusMessage({
        type: 'success',
        text:
          field === 'isPublished'
            ? `Review by "${item.authorName}" is now ${nextValue ? 'live on the website' : 'hidden as draft'}.`
            : `Review by "${item.authorName}" ${nextValue ? 'pinned as Featured' : 'unpinned from Featured'}.`
      });
    } catch (err) {
      console.error(`Failed toggling ${field}:`, err);
      try {
        handleFirestoreError(err, OperationType.UPDATE, `parent_reviews/${item.id}`);
      } catch {
        setStatusMessage({ type: 'error', text: 'Failed updating review status.' });
      }
    } finally {
      setBusyRowId(null);
    }
  };

  const handleDeleteConfirm = async (item: ParentReview) => {
    setBusyRowId(item.id);
    setStatusMessage(null);
    try {
      await deleteDoc(doc(db, 'parent_reviews', item.id));
      if (editingId === item.id) {
        resetForm();
      }
      setConfirmDeleteId(null);
      bumpReviewsSyncCache();
      setStatusMessage({
        type: 'success',
        text: `Deleted review by "${item.authorName}".`
      });
    } catch (err) {
      console.error('Failed deleting parent review:', err);
      try {
        handleFirestoreError(err, OperationType.DELETE, `parent_reviews/${item.id}`);
      } catch {
        setStatusMessage({ type: 'error', text: 'Could not delete review.' });
      }
    } finally {
      setBusyRowId(null);
    }
  };

  const filteredList = useMemo(() => {
    if (visibilityFilter === 'published') return reviews.filter((r) => r.isPublished);
    if (visibilityFilter === 'hidden') return reviews.filter((r) => !r.isPublished);
    return reviews;
  }, [reviews, visibilityFilter]);

  const publishedReviews = useMemo(() => reviews.filter((r) => r.isPublished), [reviews]);

  const averageRating = useMemo(() => {
    if (publishedReviews.length === 0) return '5.0';
    const sum = publishedReviews.reduce((acc, r) => acc + (Number(r.rating) || 5), 0);
    return (sum / publishedReviews.length).toFixed(1);
  }, [publishedReviews]);

  return (
    <div ref={formTopRef} className="space-y-8 pt-2">
      {/* Summary Header */}
      <div className="bg-slate-950 border border-zinc-900 rounded-2xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-[#C9A96E]">
            <MessageSquareQuote className="w-5 h-5" />
            <span className="font-mono text-[11px] uppercase tracking-[0.22em] font-bold">
              Social Proof &amp; Review Schema Control
            </span>
          </div>
          <h2 className="font-heading text-xl sm:text-2xl font-black uppercase tracking-wider text-white">
            Parent Reviews Manager
          </h2>
          <p className="text-xs text-zinc-400">
            Add, edit, feature, or hide Pune parent reviews. Published testimonials appear on the homepage, area pages, and Google structured review data.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs font-mono shrink-0 tabular-nums">
          <div className="bg-[#0a0909] border border-zinc-800 rounded-xl px-4 py-2.5">
            <span className="text-zinc-500 block text-[10px] uppercase">Avg Rating</span>
            <span className="text-lg font-black text-amber-400">{averageRating} ★</span>
          </div>
          <div className="bg-[#0a0909] border border-zinc-800 rounded-xl px-4 py-2.5">
            <span className="text-zinc-500 block text-[10px] uppercase">Published Live</span>
            <span className="text-lg font-black text-emerald-400">{publishedReviews.length}</span>
          </div>
          <div className="bg-[#0a0909] border border-zinc-800 rounded-xl px-4 py-2.5">
            <span className="text-zinc-500 block text-[10px] uppercase">Total</span>
            <span className="text-lg font-black text-[#C9A96E]">{reviews.length}</span>
          </div>
        </div>
      </div>

      {/* Feedback Banner */}
      {statusMessage && (
        <div
          className={`rounded-xl px-4 py-3.5 border flex items-center justify-between gap-3 text-xs ${
            statusMessage.type === 'success'
              ? 'bg-emerald-950/40 border-emerald-700/50 text-emerald-200'
              : 'bg-red-950/40 border-red-700/50 text-red-200'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {statusMessage.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
            )}
            <span>{statusMessage.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            className="text-zinc-400 hover:text-white p-1 cursor-pointer"
            aria-label="Dismiss message"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Add / Edit Form */}
      <form
        onSubmit={handleSubmit}
        className="bg-slate-950 border border-zinc-900 rounded-2xl p-6 space-y-5"
      >
        <div className="flex items-center justify-between border-b border-zinc-900 pb-4">
          <div className="flex items-center gap-2.5">
            {editingId ? (
              <Edit2 className="w-4 h-4 text-yellow-500" />
            ) : (
              <Plus className="w-4 h-4 text-yellow-500" />
            )}
            <h3 className="font-heading text-sm font-black uppercase tracking-widest text-white">
              {editingId ? 'Edit Parent Review' : 'Add New Parent Review'}
            </h3>
          </div>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs font-heading font-bold uppercase tracking-wider text-zinc-400 hover:text-white flex items-center gap-1.5 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>Cancel Edit</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="block text-[11px] font-heading font-bold uppercase tracking-wider text-zinc-400">
              Parent / Reviewer Name *
            </label>
            <input
              type="text"
              required
              maxLength={120}
              value={authorName}
              onChange={(e) => setAuthorName(e.target.value)}
              placeholder="e.g., Rajesh Kulkarni"
              className="w-full min-h-[44px] bg-[#0a0909] border border-zinc-800 focus:border-[#C9A96E] rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-[11px] font-heading font-bold uppercase tracking-wider text-zinc-400">
              Child &amp; Belt Context *
            </label>
            <input
              type="text"
              required
              maxLength={160}
              value={studentContext}
              onChange={(e) => setStudentContext(e.target.value)}
              placeholder="e.g., Parent of Aarav (Age 9, Orange Belt)"
              className="w-full min-h-[44px] bg-[#0a0909] border border-zinc-800 focus:border-[#C9A96E] rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-[11px] font-heading font-bold uppercase tracking-wider text-zinc-400">
              Pune Branch / Neighborhood *
            </label>
            <select
              value={branchArea}
              onChange={(e) => setBranchArea(e.target.value)}
              className="w-full min-h-[44px] bg-[#0a0909] border border-zinc-800 focus:border-[#C9A96E] rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none cursor-pointer"
            >
              {BRANCH_AREA_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="block text-[11px] font-heading font-bold uppercase tracking-wider text-zinc-400">
              Star Rating *
            </label>
            <div className="flex items-center gap-2 min-h-[44px] bg-[#0a0909] border border-zinc-800 rounded-xl px-3.5 py-2">
              {[1, 2, 3, 4, 5].map((starVal) => (
                <button
                  key={starVal}
                  type="button"
                  onClick={() => setRating(starVal)}
                  aria-label={`Set rating to ${starVal} stars`}
                  className="p-1 cursor-pointer transition-transform hover:scale-110"
                >
                  <Star
                    className={`w-5 h-5 ${
                      starVal <= rating ? 'text-amber-400 fill-current' : 'text-zinc-700'
                    }`}
                  />
                </button>
              ))}
              <span className="ml-2 font-mono text-xs text-zinc-300 tabular-nums">
                {rating} / 5
              </span>
            </div>
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="block text-[11px] font-heading font-bold uppercase tracking-wider text-zinc-400">
            Parent Review Quote *
          </label>
          <textarea
            rows={3}
            required
            minLength={5}
            maxLength={1000}
            value={reviewText}
            onChange={(e) => setReviewText(e.target.value)}
            placeholder="Write what the parent shared about discipline, confidence, coaches, or exam progress..."
            className="w-full bg-[#0a0909] border border-zinc-800 focus:border-[#C9A96E] rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:outline-none resize-y"
          />
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <label className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0a0909] border border-zinc-800 flex items-center gap-2.5 cursor-pointer text-xs font-heading font-bold uppercase tracking-wider text-zinc-200">
            <input
              type="checkbox"
              checked={isPublished}
              onChange={(e) => setIsPublished(e.target.checked)}
              className="w-4 h-4 accent-emerald-500 cursor-pointer"
            />
            <span>Publish on Public Website</span>
          </label>

          <label className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0a0909] border border-zinc-800 flex items-center gap-2.5 cursor-pointer text-xs font-heading font-bold uppercase tracking-wider text-zinc-200">
            <input
              type="checkbox"
              checked={isFeatured}
              onChange={(e) => setIsFeatured(e.target.checked)}
              className="w-4 h-4 accent-amber-500 cursor-pointer"
            />
            <span>Pin to Top (Featured)</span>
          </label>
        </div>

        <div>
          <button
            type="submit"
            disabled={saving}
            className="min-h-[46px] px-6 py-2.5 rounded-xl bg-yellow-500 hover:bg-yellow-400 disabled:opacity-60 text-slate-950 font-heading text-xs font-black uppercase tracking-wider flex items-center gap-2 shadow-md transition-all cursor-pointer"
          >
            {saving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            <span>{editingId ? 'Save Changes' : 'Add Parent Review'}</span>
          </button>
        </div>
      </form>

      {/* Saved Reviews List */}
      <div className="bg-slate-950 border border-zinc-900 rounded-2xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-900 pb-4">
          <div className="flex items-center gap-2">
            <Star className="w-4 h-4 text-[#C9A96E]" />
            <h3 className="font-heading text-sm font-black uppercase tracking-widest text-white">
              Saved Reviews ({filteredList.length})
            </h3>
          </div>

          <div className="flex items-center gap-2">
            {(['all', 'published', 'hidden'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setVisibilityFilter(tab)}
                className={`min-h-[38px] px-3 py-1.5 rounded-lg font-heading text-[11px] font-bold uppercase tracking-wider cursor-pointer border transition-colors ${
                  visibilityFilter === tab
                    ? 'bg-zinc-800 border-[#C9A96E]/50 text-[#C9A96E]'
                    : 'bg-[#0a0909] border-zinc-800 text-zinc-400 hover:text-white'
                }`}
              >
                {tab === 'all' ? 'All' : tab === 'published' ? 'Live' : 'Hidden'}
              </button>
            ))}
          </div>
        </div>

        {loading || seedingDefaults ? (
          <div className="py-12 text-center text-zinc-400 space-y-2">
            <RefreshCw className="w-6 h-6 animate-spin mx-auto text-[#C9A96E]" />
            <p className="text-xs font-mono uppercase tracking-widest">
              {seedingDefaults ? 'Saving initial reviews...' : 'Loading reviews...'}
            </p>
          </div>
        ) : filteredList.length === 0 ? (
          <div className="py-10 text-center text-xs text-zinc-500">
            No parent reviews match this filter.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredList.map((item) => {
              const isBusy = busyRowId === item.id;
              const isConfirmingDelete = confirmDeleteId === item.id;
              const starCount = Math.max(1, Math.min(5, Math.round(item.rating || 5)));

              return (
                <div
                  key={item.id}
                  className={`rounded-xl border p-4 flex flex-col justify-between gap-4 transition-colors ${
                    item.isPublished
                      ? 'bg-[#0a0909] border-zinc-800'
                      : 'bg-[#0a0909]/60 border-zinc-900 opacity-85'
                  }`}
                >
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono uppercase tracking-wider">
                      <div className="flex items-center gap-2">
                        <span className={item.isPublished ? 'text-emerald-400 font-bold' : 'text-zinc-500'}>
                          {item.isPublished ? '● Live' : '○ Draft'}
                        </span>
                        {item.isFeatured && (
                          <span className="text-[#C9A96E] font-bold">· ★ Featured</span>
                        )}
                      </div>
                      <div className="flex items-center gap-0.5 text-amber-400">
                        {Array.from({ length: starCount }).map((_, idx) => (
                          <Star key={idx} className="w-3 h-3 fill-current" />
                        ))}
                      </div>
                    </div>

                    <div>
                      <h4 className="font-heading text-base font-black uppercase text-white">
                        {item.authorName}
                      </h4>
                      <p className="text-[11px] font-mono text-zinc-400">{item.studentContext}</p>
                      <p className="inline-flex items-center gap-1 text-[11px] font-mono text-[#C9A96E] mt-1">
                        <MapPin className="w-3 h-3 shrink-0" />
                        <span>{item.branchArea}</span>
                      </p>
                    </div>

                    <p className="text-xs text-zinc-300 leading-relaxed italic">
                      &ldquo;{item.reviewText}&rdquo;
                    </p>
                  </div>

                  <div className="pt-3 border-t border-zinc-900 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleEditClick(item)}
                        className="min-h-[38px] px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-heading font-bold uppercase text-zinc-200 flex items-center gap-1.5 cursor-pointer"
                      >
                        <Edit2 className="w-3.5 h-3.5 text-yellow-500" />
                        <span>Edit</span>
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleToggleField(item, 'isPublished')}
                        className={`min-h-[38px] px-3 py-1.5 rounded-lg border text-xs font-heading font-bold uppercase flex items-center gap-1.5 cursor-pointer ${
                          item.isPublished
                            ? 'bg-emerald-950/40 border-emerald-800/60 text-emerald-300 hover:bg-emerald-950/70'
                            : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:text-white'
                        }`}
                      >
                        {item.isPublished ? (
                          <>
                            <Eye className="w-3.5 h-3.5" />
                            <span>Published</span>
                          </>
                        ) : (
                          <>
                            <EyeOff className="w-3.5 h-3.5" />
                            <span>Hidden</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleToggleField(item, 'isFeatured')}
                        className={`min-h-[38px] px-3 py-1.5 rounded-lg border text-xs font-heading font-bold uppercase flex items-center gap-1.5 cursor-pointer ${
                          item.isFeatured
                            ? 'bg-amber-950/40 border-amber-700/60 text-[#C9A96E]'
                            : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-white'
                        }`}
                      >
                        <Star className={`w-3.5 h-3.5 ${item.isFeatured ? 'fill-current' : ''}`} />
                        <span>Featured</span>
                      </button>
                    </div>

                    {isConfirmingDelete ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleDeleteConfirm(item)}
                          className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#9B1B20] hover:bg-red-700 text-white text-xs font-heading font-bold uppercase cursor-pointer"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setConfirmDeleteId(null)}
                          className="min-h-[38px] px-2.5 py-1.5 rounded-lg bg-zinc-900 text-zinc-400 hover:text-white text-xs font-heading font-bold uppercase cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setConfirmDeleteId(item.id)}
                        className="min-h-[38px] px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-red-950/60 border border-zinc-800 hover:border-red-800/60 text-xs font-heading font-bold uppercase text-red-400 flex items-center gap-1.5 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
