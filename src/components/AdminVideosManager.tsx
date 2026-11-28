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
  DEFAULT_DOJO_VIDEOS,
  DojoVideo,
  DojoVideoCategory,
  notifyDojoVideosUpdated
} from '../types';
import { parseVideoMedia } from '../utils/videoMedia';
import { invalidateDojoVideosCache } from './DojoVideos';
import {
  AlertCircle,
  CheckCircle2,
  Edit2,
  Eye,
  EyeOff,
  Film,
  Link2,
  Play,
  Plus,
  RefreshCw,
  Save,
  Star,
  Trash2,
  Video,
  X
} from 'lucide-react';

const CATEGORY_OPTIONS: DojoVideoCategory[] = [
  'Training',
  'Kata',
  'Tournament',
  'Self-Defense'
];

function bumpVideoSyncCache() {
  invalidateDojoVideosCache();
  notifyDojoVideosUpdated();
  try {
    localStorage.setItem('lkcp_videos_sync', String(Date.now()));
  } catch {
    // Ignore storage quota errors
  }
}

export default function AdminVideosManager() {
  const [videos, setVideos] = useState<DojoVideo[]>([]);
  const [loading, setLoading] = useState(true);
  const [seedingDefaults, setSeedingDefaults] = useState(false);
  const seededRef = useRef(false);

  // CRUD Form State
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [thumbnailUrl, setThumbnailUrl] = useState('');
  const [category, setCategory] = useState<DojoVideoCategory>('Training');
  const [description, setDescription] = useState('');
  const [isPublished, setIsPublished] = useState(true);
  const [isFeatured, setIsFeatured] = useState(false);

  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyRowId, setBusyRowId] = useState<string | null>(null);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [visibilityFilter, setVisibilityFilter] = useState<'all' | 'published' | 'hidden'>('all');

  const formTopRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const colRef = collection(db, 'dojo_videos');
    const unsubscribe = onSnapshot(
      colRef,
      async (snapshot) => {
        if (snapshot.empty && !seededRef.current) {
          seededRef.current = true;
          setSeedingDefaults(true);
          try {
            for (const preset of DEFAULT_DOJO_VIDEOS) {
              const { id, ...payload } = preset;
              await setDoc(doc(db, 'dojo_videos', id), payload);
            }
            bumpVideoSyncCache();
            setStatusMessage({
              type: 'success',
              text: 'Initialized your official Cloudinary dojo videos. You can now add new links, edit titles, or unpublish anytime.'
            });
          } catch (seedErr) {
            console.error('Failed to initialize default dojo videos:', seedErr);
            try {
              handleFirestoreError(seedErr, OperationType.WRITE, 'dojo_videos');
            } catch {
              setStatusMessage({
                type: 'error',
                text: 'Could not auto-save default videos. Check Admin sign-in and Firestore rules.'
              });
            }
          } finally {
            setSeedingDefaults(false);
          }
          return;
        }

        const list: DojoVideo[] = snapshot.docs.map((docSnap) => ({
          id: docSnap.id,
          ...(docSnap.data() as Omit<DojoVideo, 'id'>)
        }));

        list.sort((a, b) => {
          if (a.isFeatured !== b.isFeatured) return a.isFeatured ? -1 : 1;
          const orderA = typeof a.displayOrder === 'number' ? a.displayOrder : 9999;
          const orderB = typeof b.displayOrder === 'number' ? b.displayOrder : 9999;
          if (orderA !== orderB) return orderA - orderB;
          return (b.createdAt || 0) - (a.createdAt || 0);
        });

        setVideos(list);
        setLoading(false);
      },
      (err) => {
        setLoading(false);
        console.error('Dojo videos listener error:', err);
        try {
          handleFirestoreError(err, OperationType.LIST, 'dojo_videos');
        } catch {
          setStatusMessage({
            type: 'error',
            text: 'Permission error loading Dojo Videos. Make sure Firestore rules are deployed.'
          });
        }
      }
    );

    return () => unsubscribe();
  }, []);

  const parsedInput = useMemo(
    () => parseVideoMedia(videoUrl, thumbnailUrl),
    [videoUrl, thumbnailUrl]
  );

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setVideoUrl('');
    setThumbnailUrl('');
    setCategory('Training');
    setDescription('');
    setIsPublished(true);
    setIsFeatured(false);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setStatusMessage(null);

    const cleanTitle = title.trim();
    const cleanDesc = description.trim();

    if (!cleanTitle) {
      setStatusMessage({ type: 'error', text: 'Please enter a video title.' });
      return;
    }

    if (!parsedInput.valid) {
      setStatusMessage({
        type: 'error',
        text: parsedInput.error || 'Please paste a valid Cloudinary MP4 URL or YouTube link.'
      });
      return;
    }

    setSaving(true);
    const now = Date.now();

    try {
      if (editingId) {
        const existing = videos.find((v) => v.id === editingId);
        const payload = {
          title: cleanTitle,
          videoUrl: parsedInput.normalizedUrl,
          sourceType: parsedInput.sourceType,
          thumbnailUrl: parsedInput.thumbnailUrl || '',
          category,
          description: cleanDesc,
          isPublished,
          isFeatured,
          ...(typeof existing?.displayOrder === 'number' ? { displayOrder: existing.displayOrder } : {}),
          createdAt: existing?.createdAt || now,
          updatedAt: now
        };
        await updateDoc(doc(db, 'dojo_videos', editingId), payload);
        setStatusMessage({
          type: 'success',
          text: `Updated "${cleanTitle}" and synced live to the homepage.`
        });
      } else {
        const payload = {
          title: cleanTitle,
          videoUrl: parsedInput.normalizedUrl,
          sourceType: parsedInput.sourceType,
          thumbnailUrl: parsedInput.thumbnailUrl || '',
          category,
          description: cleanDesc,
          isPublished,
          isFeatured,
          displayOrder: videos.length + 1,
          createdAt: now,
          updatedAt: now
        };
        await addDoc(collection(db, 'dojo_videos'), payload);
        setStatusMessage({
          type: 'success',
          text: `Added "${cleanTitle}" (${parsedInput.sourceType === 'youtube' ? 'YouTube' : 'Cloudinary'}) to live Dojo Videos.`
        });
      }

      bumpVideoSyncCache();
      resetForm();
    } catch (err) {
      console.error('Failed saving dojo video:', err);
      try {
        handleFirestoreError(err, editingId ? OperationType.UPDATE : OperationType.CREATE, 'dojo_videos');
      } catch {
        setStatusMessage({
          type: 'error',
          text: 'Could not save video. Check your internet connection and Admin login.'
        });
      }
    } finally {
      setSaving(false);
    }
  };

  const handleEditClick = (item: DojoVideo) => {
    setEditingId(item.id);
    setTitle(item.title);
    setVideoUrl(item.videoUrl);
    setThumbnailUrl(item.thumbnailUrl || '');
    setCategory(item.category);
    setDescription(item.description || '');
    setIsPublished(item.isPublished);
    setIsFeatured(item.isFeatured);
    setStatusMessage(null);
    formTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleToggleField = async (item: DojoVideo, field: 'isPublished' | 'isFeatured') => {
    setBusyRowId(item.id);
    setStatusMessage(null);
    try {
      const nextVal = !item[field];
      await updateDoc(doc(db, 'dojo_videos', item.id), {
        [field]: nextVal,
        updatedAt: Date.now()
      });
      bumpVideoSyncCache();
      setStatusMessage({
        type: 'success',
        text:
          field === 'isPublished'
            ? `"${item.title}" is now ${nextVal ? 'live on the website' : 'hidden as a draft'}.`
            : `"${item.title}" ${nextVal ? 'marked Featured' : 'removed from Featured'}.`
      });
    } catch (err) {
      console.error(`Failed toggling ${field}:`, err);
      try {
        handleFirestoreError(err, OperationType.UPDATE, `dojo_videos/${item.id}`);
      } catch {
        setStatusMessage({ type: 'error', text: 'Update failed. Please try again.' });
      }
    } finally {
      setBusyRowId(null);
    }
  };

  const handleDeleteConfirm = async (item: DojoVideo) => {
    setBusyRowId(item.id);
    setStatusMessage(null);
    try {
      await deleteDoc(doc(db, 'dojo_videos', item.id));
      if (editingId === item.id) resetForm();
      if (previewId === item.id) setPreviewId(null);
      setConfirmDeleteId(null);
      bumpVideoSyncCache();
      setStatusMessage({
        type: 'success',
        text: `Removed "${item.title}" from Dojo Videos.`
      });
    } catch (err) {
      console.error('Failed deleting dojo video:', err);
      try {
        handleFirestoreError(err, OperationType.DELETE, `dojo_videos/${item.id}`);
      } catch {
        setStatusMessage({ type: 'error', text: 'Could not delete video. Please try again.' });
      }
    } finally {
      setBusyRowId(null);
    }
  };

  const filteredList = useMemo(() => {
    if (visibilityFilter === 'published') return videos.filter((v) => v.isPublished);
    if (visibilityFilter === 'hidden') return videos.filter((v) => !v.isPublished);
    return videos;
  }, [videos, visibilityFilter]);

  return (
    <div ref={formTopRef} className="max-w-5xl mx-auto space-y-6 mt-8">
      {/* Section Header */}
      <div className="bg-slate-950 border border-zinc-900 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-[#C9A96E]">
            <Film className="w-5 h-5" />
            <span className="font-mono text-[11px] uppercase tracking-[0.22em] font-bold">
              Public Homepage Gallery
            </span>
          </div>
          <h3 className="font-heading text-xl font-black uppercase tracking-wider text-white">
            Dojo Videos Library (Cloudinary &amp; YouTube)
          </h3>
          <p className="text-xs text-zinc-400">
            Paste any Cloudinary `.mp4` URL or YouTube link to publish directly to the live **Dojo Videos** section above Hall of Champions.
          </p>
        </div>

        <div className="flex items-center gap-3 text-xs font-mono shrink-0">
          <div className="bg-[#0a0909] border border-zinc-800 rounded-xl px-4 py-2">
            <span className="text-zinc-500 block text-[10px] uppercase">Live</span>
            <span className="text-lg font-black text-emerald-400">
              {videos.filter((v) => v.isPublished).length}
            </span>
          </div>
          <div className="bg-[#0a0909] border border-zinc-800 rounded-xl px-4 py-2">
            <span className="text-zinc-500 block text-[10px] uppercase">Total</span>
            <span className="text-lg font-black text-[#C9A96E]">{videos.length}</span>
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
            aria-label="Dismiss status message"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Add / Edit Video Form */}
      <form
        onSubmit={handleSubmit}
        className="bg-slate-950 border border-zinc-900 rounded-2xl p-6 space-y-5"
      >
        <div className="flex items-center justify-between border-b border-zinc-900 pb-4">
          <div className="flex items-center gap-2">
            {editingId ? (
              <Edit2 className="w-4 h-4 text-yellow-500" />
            ) : (
              <Plus className="w-4 h-4 text-yellow-500" />
            )}
            <h4 className="font-heading text-sm font-black uppercase tracking-widest text-white">
              {editingId ? 'Edit Dojo Video' : 'Add New Video URL'}
            </h4>
          </div>

          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs font-heading font-bold uppercase text-zinc-400 hover:text-white flex items-center gap-1 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>Cancel Edit</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Live URL Preview */}
          <div className="lg:col-span-5 space-y-2.5">
            <label className="block text-[11px] font-heading font-bold uppercase tracking-wider text-zinc-400">
              Auto-Generated Poster Preview
            </label>
            <div className="aspect-video rounded-xl bg-[#0a0909] border border-zinc-800 overflow-hidden flex items-center justify-center relative">
              {parsedInput.valid && parsedInput.thumbnailUrl ? (
                <>
                  <img
                    src={parsedInput.thumbnailUrl}
                    alt="Video thumbnail preview"
                    className="w-full h-full object-cover"
                  />
                  <span className="absolute bottom-2.5 left-2.5 px-2.5 py-1 rounded bg-black/80 border border-zinc-700 text-[10px] font-mono uppercase text-[#C9A96E]">
                    {parsedInput.sourceType === 'youtube' ? 'YouTube Detected' : 'Cloudinary Optimized'}
                  </span>
                </>
              ) : (
                <div className="p-4 text-center space-y-2">
                  <Video className="w-8 h-8 text-zinc-600 mx-auto" />
                  <p className="text-[11px] text-zinc-500 font-mono">
                    Paste a Cloudinary MP4 or YouTube URL to preview thumbnail automatically
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Right: Inputs */}
          <div className="lg:col-span-7 space-y-4">
            <div className="space-y-1.5">
              <label className="block text-[11px] font-heading font-bold uppercase tracking-wider text-zinc-400">
                Cloudinary MP4 or YouTube Link *
              </label>
              <div className="relative">
                <Link2 className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  maxLength={600}
                  value={videoUrl}
                  onChange={(e) => setVideoUrl(e.target.value)}
                  placeholder="https://res.cloudinary.com/.../video.mp4 or https://youtu.be/..."
                  className="w-full min-h-[44px] bg-[#0a0909] border border-zinc-800 focus:border-[#C9A96E] rounded-xl pl-10 pr-3.5 py-2.5 text-sm font-mono text-white placeholder:text-zinc-600 focus:outline-none"
                />
              </div>
              {videoUrl.trim() && !parsedInput.valid && parsedInput.error && (
                <p className="text-[11px] text-red-400">{parsedInput.error}</p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="block text-[11px] font-heading font-bold uppercase tracking-wider text-zinc-400">
                  Video Title *
                </label>
                <input
                  type="text"
                  required
                  maxLength={140}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., ZP School Kickboxing Finals"
                  className="w-full min-h-[44px] bg-[#0a0909] border border-zinc-800 focus:border-[#C9A96E] rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-[11px] font-heading font-bold uppercase tracking-wider text-zinc-400">
                  Category *
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as DojoVideoCategory)}
                  className="w-full min-h-[44px] bg-[#0a0909] border border-zinc-800 focus:border-[#C9A96E] rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none cursor-pointer"
                >
                  {CATEGORY_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-[11px] font-heading font-bold uppercase tracking-wider text-zinc-400">
                Short Description (Optional)
              </label>
              <input
                type="text"
                maxLength={360}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Brief note about the batch, Kata, or tournament event"
                className="w-full min-h-[44px] bg-[#0a0909] border border-zinc-800 focus:border-[#C9A96E] rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-[11px] font-heading font-bold uppercase tracking-wider text-zinc-400">
                Custom Poster Image URL (Optional — auto-detected for Cloudinary &amp; YouTube)
              </label>
              <input
                type="text"
                maxLength={600}
                value={thumbnailUrl}
                onChange={(e) => setThumbnailUrl(e.target.value)}
                placeholder="Leave blank to auto-generate thumbnail"
                className="w-full min-h-[44px] bg-[#0a0909] border border-zinc-800 focus:border-[#C9A96E] rounded-xl px-3.5 py-2.5 text-xs font-mono text-white placeholder:text-zinc-600 focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-1">
              <label className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0a0909] border border-zinc-800 flex items-center gap-2.5 cursor-pointer text-xs font-heading font-bold uppercase tracking-wider text-zinc-200">
                <input
                  type="checkbox"
                  checked={isPublished}
                  onChange={(e) => setIsPublished(e.target.checked)}
                  className="w-4 h-4 accent-emerald-500 cursor-pointer"
                />
                <span>Publish Live</span>
              </label>

              <label className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0a0909] border border-zinc-800 flex items-center gap-2.5 cursor-pointer text-xs font-heading font-bold uppercase tracking-wider text-zinc-200">
                <input
                  type="checkbox"
                  checked={isFeatured}
                  onChange={(e) => setIsFeatured(e.target.checked)}
                  className="w-4 h-4 accent-amber-500 cursor-pointer"
                />
                <span>Featured Video</span>
              </label>
            </div>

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
              <span>{editingId ? 'Save Video Changes' : 'Publish Video to Website'}</span>
            </button>
          </div>
        </div>
      </form>

      {/* Saved Videos Roster */}
      <div className="bg-slate-950 border border-zinc-900 rounded-2xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-900 pb-4">
          <h4 className="font-heading text-sm font-black uppercase tracking-widest text-white">
            Saved Dojo Videos ({filteredList.length})
          </h4>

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
          <div className="py-10 text-center text-zinc-400 space-y-2">
            <RefreshCw className="w-6 h-6 animate-spin mx-auto text-[#C9A96E]" />
            <p className="text-xs font-mono uppercase tracking-widest">
              {seedingDefaults ? 'Initializing official Cloudinary clips...' : 'Loading dojo videos...'}
            </p>
          </div>
        ) : filteredList.length === 0 ? (
          <div className="py-10 text-center text-xs text-zinc-500">
            No videos match this filter.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredList.map((item) => {
              const parsed = parseVideoMedia(item.videoUrl, item.thumbnailUrl);
              const isBusy = busyRowId === item.id;
              const isConfirming = confirmDeleteId === item.id;
              const isPreviewing = previewId === item.id;

              return (
                <div
                  key={item.id}
                  className="rounded-xl border border-zinc-800 bg-[#0a0909] overflow-hidden flex flex-col justify-between"
                >
                  {/* Video or Poster Preview */}
                  <div className="aspect-video bg-black border-b border-zinc-900 relative">
                    {isPreviewing ? (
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
                          controls
                          autoPlay
                          playsInline
                          className="w-full h-full object-contain"
                        />
                      )
                    ) : (
                      <button
                        type="button"
                        onClick={() => setPreviewId(item.id)}
                        className="w-full h-full relative flex items-center justify-center cursor-pointer group"
                      >
                        {parsed.thumbnailUrl ? (
                          <img
                            src={parsed.thumbnailUrl}
                            alt={item.title}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <Film className="w-8 h-8 text-zinc-600" />
                        )}
                        <div className="absolute inset-0 bg-black/35 group-hover:bg-black/20 transition-colors" />
                        <div className="relative w-11 h-11 rounded-full bg-[#9B1B20] text-white flex items-center justify-center shadow-lg">
                          <Play className="w-5 h-5 fill-current ml-0.5" />
                        </div>
                      </button>
                    )}
                  </div>

                  {/* Metadata & Controls */}
                  <div className="p-4 space-y-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono uppercase tracking-wider">
                        <span className={item.isPublished ? 'text-emerald-400 font-bold' : 'text-zinc-500'}>
                          {item.isPublished ? '● Live' : '○ Draft'}
                        </span>
                        <span className="text-zinc-400">
                          · {item.category} · {item.sourceType === 'youtube' ? 'YouTube' : 'Cloudinary'}
                        </span>
                        {item.isFeatured && (
                          <span className="text-[#C9A96E] font-bold">· ★ Featured</span>
                        )}
                      </div>
                      <h5 className="font-heading text-sm font-black uppercase text-white truncate">
                        {item.title}
                      </h5>
                    </div>

                    <div className="pt-2.5 border-t border-zinc-900 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleEditClick(item)}
                          className="min-h-[36px] px-2.5 py-1 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-[11px] font-heading font-bold uppercase text-zinc-200 flex items-center gap-1 cursor-pointer"
                        >
                          <Edit2 className="w-3 h-3 text-yellow-500" />
                          <span>Edit</span>
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleToggleField(item, 'isPublished')}
                          className={`min-h-[36px] px-2.5 py-1 rounded-lg border text-[11px] font-heading font-bold uppercase flex items-center gap-1 cursor-pointer ${
                            item.isPublished
                              ? 'bg-emerald-950/40 border-emerald-800/60 text-emerald-300'
                              : 'bg-zinc-900 border-zinc-800 text-zinc-300'
                          }`}
                        >
                          {item.isPublished ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                          <span>{item.isPublished ? 'Live' : 'Hidden'}</span>
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleToggleField(item, 'isFeatured')}
                          className={`min-h-[36px] px-2.5 py-1 rounded-lg border text-[11px] font-heading font-bold uppercase flex items-center gap-1 cursor-pointer ${
                            item.isFeatured
                              ? 'bg-amber-950/40 border-amber-700/60 text-[#C9A96E]'
                              : 'bg-zinc-900 border-zinc-800 text-zinc-400'
                          }`}
                        >
                          <Star className={`w-3 h-3 ${item.isFeatured ? 'fill-current' : ''}`} />
                          <span>Featured</span>
                        </button>
                      </div>

                      {isConfirming ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleDeleteConfirm(item)}
                            className="min-h-[36px] px-2.5 py-1 rounded-lg bg-[#9B1B20] text-white text-[11px] font-heading font-bold uppercase cursor-pointer"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setConfirmDeleteId(null)}
                            className="min-h-[36px] px-2 py-1 rounded-lg bg-zinc-900 text-zinc-400 text-[11px] font-heading font-bold uppercase cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setConfirmDeleteId(item.id)}
                          className="min-h-[36px] px-2.5 py-1 rounded-lg bg-zinc-900 hover:bg-red-950/60 border border-zinc-800 text-[11px] font-heading font-bold uppercase text-red-400 flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Delete</span>
                        </button>
                      )}
                    </div>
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
