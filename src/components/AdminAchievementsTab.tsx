import { ChangeEvent, FormEvent, useEffect, useMemo, useRef, useState } from 'react';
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
  Achievement,
  AchievementDiscipline,
  DEFAULT_ACHIEVEMENTS,
  notifyAchievementsUpdated
} from '../types';
import { invalidateHallOfChampionsCache } from './HallOfChampions';
import {
  AlertCircle,
  Award,
  Camera,
  CheckCircle2,
  Edit2,
  Eye,
  EyeOff,
  Medal,
  Plus,
  RefreshCw,
  Save,
  Star,
  Trash2,
  Trophy,
  Upload,
  X
} from 'lucide-react';

const RANK_SUGGESTIONS = [
  '1st Rank / Gold',
  '2nd Rank / Silver',
  '3rd Rank / Bronze',
  'State Qualifier'
];

const DISCIPLINE_OPTIONS: AchievementDiscipline[] = ['Karate', 'Kickboxing', 'Self-Defense'];

function bumpSyncCache() {
  invalidateHallOfChampionsCache();
  notifyAchievementsUpdated();
  try {
    localStorage.setItem('lkcp_achievements_sync', String(Date.now()));
  } catch {
    // Ignore storage quota errors
  }
}

export default function AdminAchievementsTab() {
  const [achievements, setAchievements] = useState<Achievement[]>([]);
  const [loading, setLoading] = useState(true);
  const [seedingDefaults, setSeedingDefaults] = useState(false);
  const seededAttemptedRef = useRef(false);

  // Form States
  const [editingId, setEditingId] = useState<string | null>(null);
  const [studentName, setStudentName] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [rankMedal, setRankMedal] = useState('1st Rank / Gold');
  const [tournamentName, setTournamentName] = useState('');
  const [discipline, setDiscipline] = useState<AchievementDiscipline>('Karate');
  const [year, setYear] = useState('2026–27');
  const [isPublished, setIsPublished] = useState(true);
  const [isFeatured, setIsFeatured] = useState(true);

  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyRowId, setBusyRowId] = useState<string | null>(null);
  const [visibilityFilter, setVisibilityFilter] = useState<'all' | 'published' | 'hidden'>('all');

  const fileInputRef = useRef<HTMLInputElement>(null);
  const formTopRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const colRef = collection(db, 'achievements');
    const unsubscribe = onSnapshot(
      colRef,
      async (snapshot) => {
        if (snapshot.empty && !seededAttemptedRef.current) {
          seededAttemptedRef.current = true;
          setSeedingDefaults(true);
          try {
            for (const preset of DEFAULT_ACHIEVEMENTS) {
              const { id, ...payload } = preset;
              await setDoc(doc(db, 'achievements', id), payload);
            }
            bumpSyncCache();
            setStatusMessage({
              type: 'success',
              text: 'Initialized Vedika Jadhav & Hindavi Bhushan Wanve into Hall of Champions. You can edit or upload their photos below.'
            });
          } catch (seedErr) {
            console.error('Failed to auto-seed default achievements:', seedErr);
            try {
              handleFirestoreError(seedErr, OperationType.WRITE, 'achievements');
            } catch {
              setStatusMessage({
                type: 'error',
                text: 'Could not auto-save default winners. Check Admin sign-in and Firestore rules.'
              });
            }
          } finally {
            setSeedingDefaults(false);
          }
          return;
        }

        const list: Achievement[] = snapshot.docs.map((docSnap) => ({
          id: docSnap.id,
          ...(docSnap.data() as Omit<Achievement, 'id'>)
        }));

        list.sort((a, b) => {
          if (a.isFeatured !== b.isFeatured) return a.isFeatured ? -1 : 1;
          const orderA = typeof a.displayOrder === 'number' ? a.displayOrder : 9999;
          const orderB = typeof b.displayOrder === 'number' ? b.displayOrder : 9999;
          if (orderA !== orderB) return orderA - orderB;
          return (b.createdAt || 0) - (a.createdAt || 0);
        });

        setAchievements(list);
        setLoading(false);
      },
      (error) => {
        setLoading(false);
        console.error('Achievements listener failed:', error);
        try {
          handleFirestoreError(error, OperationType.LIST, 'achievements');
        } catch {
          setStatusMessage({
            type: 'error',
            text: 'Permission error loading Achievements. Make sure you are signed in as Admin and Firestore rules are deployed.'
          });
        }
      }
    );

    return () => unsubscribe();
  }, []);

  const resetForm = () => {
    setEditingId(null);
    setStudentName('');
    setPhotoUrl('');
    setRankMedal('1st Rank / Gold');
    setTournamentName('');
    setDiscipline('Karate');
    setYear('2026–27');
    setIsPublished(true);
    setIsFeatured(true);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handlePhotoUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const isImage = file.type ? file.type.startsWith('image/') : /\.(jpg|jpeg|png|webp|gif)$/i.test(file.name);
    if (!isImage) {
      setStatusMessage({ type: 'error', text: 'Please select a valid JPG, PNG, or WebP image file.' });
      return;
    }

    if (file.size > 20 * 1024 * 1024) {
      setStatusMessage({ type: 'error', text: 'Photo exceeds 20MB. Please choose a smaller file.' });
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => {
      setStatusMessage({ type: 'error', text: 'Could not read image file.' });
    };
    reader.onload = (event) => {
      const rawDataUrl = event.target?.result as string;
      if (!rawDataUrl) return;

      const img = new Image();
      img.onerror = () => {
        setStatusMessage({ type: 'error', text: 'Unsupported image format. Please try JPG or PNG.' });
      };
      img.onload = () => {
        const MAX_SIDE = 640;
        let width = img.width || MAX_SIDE;
        let height = img.height || MAX_SIDE;
        if (width > MAX_SIDE || height > MAX_SIDE) {
          if (width >= height) {
            height = Math.round((height * MAX_SIDE) / width);
            width = MAX_SIDE;
          } else {
            width = Math.round((width * MAX_SIDE) / height);
            height = MAX_SIDE;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(img, 0, 0, width, height);
          const compressed = canvas.toDataURL('image/jpeg', 0.82);
          setPhotoUrl(compressed);
          setStatusMessage(null);
        } else {
          setPhotoUrl(rawDataUrl);
        }
      };
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setStatusMessage(null);

    const cleanName = studentName.trim();
    const cleanRank = rankMedal.trim();
    const cleanTournament = tournamentName.trim();
    const cleanYear = year.trim();

    if (!cleanName || !cleanRank || !cleanTournament || cleanYear.length < 2) {
      setStatusMessage({
        type: 'error',
        text: 'Please fill Student Name, Rank / Medal, Tournament Name, Discipline, and Year.'
      });
      return;
    }

    setSaving(true);
    const now = Date.now();

    try {
      if (editingId) {
        const existing = achievements.find((a) => a.id === editingId);
        const updatePayload = {
          studentName: cleanName,
          photoUrl: photoUrl || '',
          rankMedal: cleanRank,
          tournamentName: cleanTournament,
          discipline,
          year: cleanYear,
          isPublished,
          isFeatured,
          ...(typeof existing?.displayOrder === 'number' ? { displayOrder: existing.displayOrder } : {}),
          createdAt: existing?.createdAt || now,
          updatedAt: now
        };
        await updateDoc(doc(db, 'achievements', editingId), updatePayload);
        setStatusMessage({
          type: 'success',
          text: `Updated "${cleanName}" and synced to the live website.`
        });
      } else {
        const createPayload = {
          studentName: cleanName,
          photoUrl: photoUrl || '',
          rankMedal: cleanRank,
          tournamentName: cleanTournament,
          discipline,
          year: cleanYear,
          isPublished,
          isFeatured,
          displayOrder: achievements.length + 1,
          createdAt: now,
          updatedAt: now
        };
        await addDoc(collection(db, 'achievements'), createPayload);
        setStatusMessage({
          type: 'success',
          text: `Added "${cleanName}" to the Hall of Champions.`
        });
      }

      bumpSyncCache();
      resetForm();
    } catch (err) {
      console.error('Failed saving achievement:', err);
      try {
        handleFirestoreError(err, editingId ? OperationType.UPDATE : OperationType.CREATE, 'achievements');
      } catch {
        setStatusMessage({
          type: 'error',
          text: 'Could not save achievement. Check your connection and Admin permissions.'
        });
      }
    } finally {
      setSaving(false);
    }
  };

  const handleEditClick = (item: Achievement) => {
    setEditingId(item.id);
    setStudentName(item.studentName);
    setPhotoUrl(item.photoUrl || '');
    setRankMedal(item.rankMedal);
    setTournamentName(item.tournamentName);
    setDiscipline(item.discipline);
    setYear(item.year);
    setIsPublished(item.isPublished);
    setIsFeatured(item.isFeatured);
    setStatusMessage(null);
    formTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleToggleField = async (item: Achievement, field: 'isPublished' | 'isFeatured') => {
    setBusyRowId(item.id);
    setStatusMessage(null);
    try {
      const nextValue = !item[field];
      await updateDoc(doc(db, 'achievements', item.id), {
        [field]: nextValue,
        updatedAt: Date.now()
      });
      bumpSyncCache();
      setStatusMessage({
        type: 'success',
        text:
          field === 'isPublished'
            ? `"${item.studentName}" is now ${nextValue ? 'published on the live website' : 'hidden as a draft'}.`
            : `"${item.studentName}" ${nextValue ? 'highlighted as Featured' : 'removed from Featured highlight'}.`
      });
    } catch (err) {
      console.error(`Failed toggling ${field}:`, err);
      try {
        handleFirestoreError(err, OperationType.UPDATE, `achievements/${item.id}`);
      } catch {
        setStatusMessage({ type: 'error', text: 'Failed updating status. Please try again.' });
      }
    } finally {
      setBusyRowId(null);
    }
  };

  const handleDeleteConfirm = async (item: Achievement) => {
    setBusyRowId(item.id);
    setStatusMessage(null);
    try {
      await deleteDoc(doc(db, 'achievements', item.id));
      if (editingId === item.id) {
        resetForm();
      }
      setConfirmDeleteId(null);
      bumpSyncCache();
      setStatusMessage({
        type: 'success',
        text: `Removed "${item.studentName}" from Hall of Champions.`
      });
    } catch (err) {
      console.error('Failed deleting achievement:', err);
      try {
        handleFirestoreError(err, OperationType.DELETE, `achievements/${item.id}`);
      } catch {
        setStatusMessage({ type: 'error', text: 'Could not delete record. Please try again.' });
      }
    } finally {
      setBusyRowId(null);
    }
  };

  const filteredList = useMemo(() => {
    if (visibilityFilter === 'published') return achievements.filter((a) => a.isPublished);
    if (visibilityFilter === 'hidden') return achievements.filter((a) => !a.isPublished);
    return achievements;
  }, [achievements, visibilityFilter]);

  const publishedCount = useMemo(
    () => achievements.filter((a) => a.isPublished).length,
    [achievements]
  );

  return (
    <div ref={formTopRef} className="space-y-8 pt-2">
      {/* Header Summary Bar */}
      <div className="bg-slate-950 border border-zinc-900 rounded-2xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-[#C9A96E]">
            <Trophy className="w-5 h-5" />
            <span className="font-mono text-[11px] uppercase tracking-[0.22em] font-bold">
              Hall of Champions Control
            </span>
          </div>
          <h2 className="font-heading text-xl sm:text-2xl font-black uppercase tracking-wider text-white">
            Student Achievements Manager
          </h2>
          <p className="text-xs text-zinc-400">
            Add winners, upload trophy/medal photos, toggle Featured highlights, or hide drafts. Changes sync to the public homepage automatically.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs font-mono shrink-0">
          <div className="bg-[#0a0909] border border-zinc-800 rounded-xl px-4 py-2.5">
            <span className="text-zinc-500 block text-[10px] uppercase">Published Live</span>
            <span className="text-lg font-black text-emerald-400">{publishedCount}</span>
          </div>
          <div className="bg-[#0a0909] border border-zinc-800 rounded-xl px-4 py-2.5">
            <span className="text-zinc-500 block text-[10px] uppercase">Total Entries</span>
            <span className="text-lg font-black text-[#C9A96E]">{achievements.length}</span>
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

      {/* Add / Edit Achievement Form */}
      <form
        onSubmit={handleSubmit}
        className="bg-slate-950 border border-zinc-900 rounded-2xl p-6 space-y-6"
      >
        <div className="flex items-center justify-between border-b border-zinc-900 pb-4">
          <div className="flex items-center gap-2.5">
            {editingId ? (
              <Edit2 className="w-4 h-4 text-yellow-500" />
            ) : (
              <Plus className="w-4 h-4 text-yellow-500" />
            )}
            <h3 className="font-heading text-sm font-black uppercase tracking-widest text-white">
              {editingId ? 'Edit Student Achievement' : 'Add New Champion'}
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

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Column: Photo Upload */}
          <div className="lg:col-span-4 space-y-3">
            <label className="block text-[11px] font-heading font-bold uppercase tracking-wider text-zinc-400">
              Student / Medal Photo
            </label>

            <div className="relative aspect-[4/3] bg-[#0a0909] border border-dashed border-zinc-800 rounded-xl overflow-hidden flex flex-col items-center justify-center p-4 text-center">
              {photoUrl ? (
                <>
                  <img
                    src={photoUrl}
                    alt="Champion preview"
                    className="w-full h-full object-cover object-top rounded-lg"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setPhotoUrl('');
                      if (fileInputRef.current) fileInputRef.current.value = '';
                    }}
                    className="absolute top-2.5 right-2.5 min-h-[36px] px-2.5 py-1 rounded-lg bg-black/85 hover:bg-red-700 text-white text-[11px] font-heading font-bold uppercase flex items-center gap-1 border border-zinc-700 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Remove</span>
                  </button>
                </>
              ) : (
                <div className="space-y-2">
                  <Camera className="w-8 h-8 text-[#C9A96E]/70 mx-auto" />
                  <p className="text-xs text-zinc-400">
                    Upload trophy or podium photo (auto-compressed)
                  </p>
                </div>
              )}
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handlePhotoUpload}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-heading font-bold uppercase tracking-wider text-zinc-200 flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Upload className="w-4 h-4 text-[#C9A96E]" />
              <span>{photoUrl ? 'Change Photo' : 'Upload Photo'}</span>
            </button>
          </div>

          {/* Right Column: Fields */}
          <div className="lg:col-span-8 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="block text-[11px] font-heading font-bold uppercase tracking-wider text-zinc-400">
                  Student Full Name *
                </label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={studentName}
                  onChange={(e) => setStudentName(e.target.value)}
                  placeholder="e.g., Vedika Jadhav"
                  className="w-full min-h-[44px] bg-[#0a0909] border border-zinc-800 focus:border-[#C9A96E] rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-[11px] font-heading font-bold uppercase tracking-wider text-zinc-400">
                  Discipline *
                </label>
                <select
                  value={discipline}
                  onChange={(e) => setDiscipline(e.target.value as AchievementDiscipline)}
                  className="w-full min-h-[44px] bg-[#0a0909] border border-zinc-800 focus:border-[#C9A96E] rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none cursor-pointer"
                >
                  {DISCIPLINE_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="block text-[11px] font-heading font-bold uppercase tracking-wider text-zinc-400">
                  Rank / Medal *
                </label>
                <input
                  type="text"
                  required
                  maxLength={80}
                  value={rankMedal}
                  onChange={(e) => setRankMedal(e.target.value)}
                  placeholder="e.g., 1st Rank / Gold"
                  className="w-full min-h-[44px] bg-[#0a0909] border border-zinc-800 focus:border-[#C9A96E] rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:outline-none"
                />
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {RANK_SUGGESTIONS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setRankMedal(preset)}
                      className={`text-[10px] font-mono px-2 py-1 rounded border transition-colors cursor-pointer ${
                        rankMedal === preset
                          ? 'border-[#C9A96E] text-[#C9A96E] bg-[#C9A96E]/10'
                          : 'border-zinc-800 text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-[11px] font-heading font-bold uppercase tracking-wider text-zinc-400">
                  Year / Season *
                </label>
                <input
                  type="text"
                  required
                  maxLength={24}
                  value={year}
                  onChange={(e) => setYear(e.target.value)}
                  placeholder="e.g., 2026–27"
                  className="w-full min-h-[44px] bg-[#0a0909] border border-zinc-800 focus:border-[#C9A96E] rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-[11px] font-heading font-bold uppercase tracking-wider text-zinc-400">
                Tournament / Competition Name *
              </label>
              <input
                type="text"
                required
                maxLength={160}
                value={tournamentName}
                onChange={(e) => setTournamentName(e.target.value)}
                placeholder="e.g., ZP School Kickboxing Game"
                className="w-full min-h-[44px] bg-[#0a0909] border border-zinc-800 focus:border-[#C9A96E] rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:outline-none"
              />
            </div>

            {/* Publish & Featured Toggles */}
            <div className="flex flex-wrap items-center gap-4 pt-2">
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
                <span>Featured Winner Highlight</span>
              </label>
            </div>

            <div className="pt-2 flex flex-wrap items-center gap-3">
              <button
                type="submit"
                disabled={saving}
                className="min-h-[46px] px-6 py-2.5 rounded-xl bg-yellow-500 hover:bg-yellow-400 disabled:opacity-60 text-slate-950 font-heading text-xs font-black uppercase tracking-wider flex items-center gap-2 shadow-md transition-all cursor-pointer"
              >
                {saving ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <Save className="w-4 h-4" />
                )}
                <span>{editingId ? 'Save Changes' : 'Add Champion'}</span>
              </button>
            </div>
          </div>
        </div>
      </form>

      {/* Existing Achievements Roster */}
      <div className="bg-slate-950 border border-zinc-900 rounded-2xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-900 pb-4">
          <div className="flex items-center gap-2">
            <Award className="w-4 h-4 text-[#C9A96E]" />
            <h3 className="font-heading text-sm font-black uppercase tracking-widest text-white">
              Saved Achievements ({filteredList.length})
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
              {seedingDefaults ? 'Saving initial champions...' : 'Loading achievements...'}
            </p>
          </div>
        ) : filteredList.length === 0 ? (
          <div className="py-10 text-center text-xs text-zinc-500">
            No achievement records match this filter.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredList.map((item) => {
              const isBusy = busyRowId === item.id;
              const isConfirmingDelete = confirmDeleteId === item.id;

              return (
                <div
                  key={item.id}
                  className={`rounded-xl border p-4 flex flex-col justify-between gap-4 transition-colors ${
                    item.isPublished
                      ? 'bg-[#0a0909] border-zinc-800'
                      : 'bg-[#0a0909]/60 border-zinc-900 opacity-85'
                  }`}
                >
                  <div className="flex items-start gap-4">
                    {/* Thumbnail */}
                    <div className="w-20 h-20 rounded-lg bg-slate-900 border border-zinc-800 overflow-hidden shrink-0 flex items-center justify-center">
                      {item.photoUrl ? (
                        <img
                          src={item.photoUrl}
                          alt={item.studentName}
                          className="w-full h-full object-cover object-top"
                        />
                      ) : (
                        <Medal className="w-7 h-7 text-[#C9A96E]/80" />
                      )}
                    </div>

                    {/* Info */}
                    <div className="min-w-0 flex-grow space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono uppercase tracking-wider">
                        <span
                          className={
                            item.isPublished ? 'text-emerald-400 font-bold' : 'text-zinc-500'
                          }
                        >
                          {item.isPublished ? '● Live' : '○ Draft'}
                        </span>
                        {item.isFeatured && (
                          <span className="text-[#C9A96E] font-bold">· ★ Featured</span>
                        )}
                      </div>

                      <h4 className="font-heading text-base font-black uppercase text-white truncate">
                        {item.studentName}
                      </h4>
                      <p className="text-xs font-bold text-[#C9A96E]">{item.rankMedal}</p>
                      <p className="text-xs text-zinc-300 truncate">{item.tournamentName}</p>
                      <p className="text-[11px] font-mono text-zinc-500">
                        {item.discipline} · {item.year}
                      </p>
                    </div>
                  </div>

                  {/* Action Controls */}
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
                            <span>Unpublished</span>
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
