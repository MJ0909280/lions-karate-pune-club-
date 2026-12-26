import React, { useEffect, useMemo, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  updateDoc,
  where
} from 'firebase/firestore';
import { db } from '../firebase';
import {
  DOJO_BRANCHES,
  ExamCandidate,
  ExamCandidateAttendance,
  ExamCandidateStatus,
  ExamEvent,
  GradeValue,
  isPassingGrade,
  normalizeExamBadgeQuery
} from '../types';
import {
  Award,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Eye,
  EyeOff,
  Lock,
  MapPin,
  MessageCircle,
  Plus,
  RefreshCw,
  Search,
  Send,
  Trash2,
  Unlock,
  UserCheck,
  Users,
  XCircle
} from 'lucide-react';

const GRADE_OPTIONS: GradeValue[] = ['A+', 'A', 'B+', 'B', 'C', 'F'];

type FilterKey = 'all' | 'present' | 'absent' | 'passed' | 'failed' | 'ungraded';

export default function AdminExamDeskTab() {
  const [eventsLoading, setEventsLoading] = useState(true);
  const [events, setEvents] = useState<ExamEvent[]>([]);
  const [selectedEventId, setSelectedEventId] = useState<string>('');

  const [candidatesLoading, setCandidatesLoading] = useState(false);
  const [candidates, setCandidates] = useState<ExamCandidate[]>([]);

  // Create new exam event form
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDate, setNewDate] = useState('');
  const [newVenue, setNewVenue] = useState(DOJO_BRANCHES[0].name + ', Narhe, Pune');
  const [newNotes, setNewNotes] = useState('');
  const [newRegOpen, setNewRegOpen] = useState(true);
  const [creatingEvent, setCreatingEvent] = useState(false);

  // Event edit / feedback
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [confirmDeleteEventId, setConfirmDeleteEventId] = useState<string | null>(null);
  const [confirmDeleteCandId, setConfirmDeleteCandId] = useState<string | null>(null);

  // Roster filters & grading helpers
  const [searchTerm, setSearchTerm] = useState('');
  const [activeFilter, setActiveFilter] = useState<FilterKey>('all');
  const [defaultExaminer, setDefaultExaminer] = useState('Sensei Maruti Jadhav');
  const [savingId, setSavingId] = useState<string | null>(null);
  const [bulkPublishing, setBulkPublishing] = useState(false);
  const [remarkDrafts, setRemarkDrafts] = useState<Record<string, string>>({});

  const flashStatus = (msg: string) => {
    setErrorMessage('');
    setStatusMessage(msg);
    setTimeout(() => setStatusMessage(''), 3500);
  };

  const flashError = (msg: string) => {
    setStatusMessage('');
    setErrorMessage(msg);
  };

  const fetchEvents = async (preferredId?: string) => {
    setEventsLoading(true);
    try {
      const snap = await getDocs(query(collection(db, 'exam_events'), limit(30)));
      const loaded: ExamEvent[] = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<ExamEvent, 'id'>) }))
        .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      setEvents(loaded);

      const target =
        (preferredId && loaded.find((e) => e.id === preferredId)) ||
        loaded.find((e) => e.isActive) ||
        loaded[0];
      if (target) {
        setSelectedEventId(target.id);
      } else {
        setSelectedEventId('');
        setCandidates([]);
      }
    } catch (err) {
      console.error('Failed to load exam events:', err);
      flashError('Could not load exam events from Firestore.');
    } finally {
      setEventsLoading(false);
    }
  };

  const fetchCandidates = async (eventId: string) => {
    if (!eventId) {
      setCandidates([]);
      return;
    }
    setCandidatesLoading(true);
    try {
      const snap = await getDocs(
        query(collection(db, 'exam_candidates'), where('eventId', '==', eventId), limit(250))
      );
      const loaded: ExamCandidate[] = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<ExamCandidate, 'id'>) }))
        .sort((a, b) => (a.badgeNumber || 0) - (b.badgeNumber || 0));
      setCandidates(loaded);
      const drafts: Record<string, string> = {};
      loaded.forEach((c) => {
        drafts[c.id] = c.remarks || '';
      });
      setRemarkDrafts(drafts);
    } catch (err) {
      console.error('Failed to load exam candidates:', err);
      flashError('Could not load registered exam students.');
    } finally {
      setCandidatesLoading(false);
    }
  };

  useEffect(() => {
    fetchEvents();
  }, []);

  useEffect(() => {
    if (selectedEventId) {
      fetchCandidates(selectedEventId);
    }
  }, [selectedEventId]);

  const selectedEvent = useMemo(
    () => events.find((e) => e.id === selectedEventId) || null,
    [events, selectedEventId]
  );

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = newTitle.trim().slice(0, 140);
    const examDate = newDate.trim().slice(0, 64);
    const venueDetails = newVenue.trim().slice(0, 300);
    const notes = newNotes.trim().slice(0, 500);

    if (!title || !examDate || !venueDetails) {
      flashError('Please fill in Exam Title, Date, and Venue Details.');
      return;
    }

    setCreatingEvent(true);
    try {
      const now = Date.now();
      const payload: Omit<ExamEvent, 'id'> = {
        title,
        examDate,
        venueDetails,
        registrationOpen: newRegOpen,
        resultsPublished: false,
        isActive: true,
        ...(notes ? { notes } : {}),
        createdAt: now,
        updatedAt: now
      };

      const docRef = await addDoc(collection(db, 'exam_events'), payload);

      // Deactivate previous active events locally & in Firestore so new event becomes active cleanly
      const prevActives = events.filter((ev) => ev.isActive && ev.id !== docRef.id);
      for (const prev of prevActives) {
        await updateDoc(doc(db, 'exam_events', prev.id), {
          isActive: false,
          updatedAt: now
        });
      }

      setNewTitle('');
      setNewDate('');
      setNewNotes('');
      setShowCreateForm(false);
      await fetchEvents(docRef.id);
      flashStatus(`Created "${title}" and set as active exam session.`);
    } catch (err) {
      console.error('Error creating exam event:', err);
      flashError('Failed to create exam event. Check admin sign-in and retry.');
    } finally {
      setCreatingEvent(false);
    }
  };

  const handleToggleEventField = async (
    event: ExamEvent,
    field: 'registrationOpen' | 'resultsPublished' | 'isActive',
    nextVal: boolean
  ) => {
    try {
      const now = Date.now();
      await updateDoc(doc(db, 'exam_events', event.id), {
        [field]: nextVal,
        updatedAt: now
      });

      if (field === 'isActive' && nextVal) {
        const others = events.filter((ev) => ev.id !== event.id && ev.isActive);
        for (const other of others) {
          await updateDoc(doc(db, 'exam_events', other.id), {
            isActive: false,
            updatedAt: now
          });
        }
      }

      setEvents((prev) =>
        prev.map((ev) => {
          if (ev.id === event.id) return { ...ev, [field]: nextVal, updatedAt: now };
          if (field === 'isActive' && nextVal) return { ...ev, isActive: false };
          return ev;
        })
      );
      flashStatus('Exam session updated.');
    } catch (err) {
      console.error('Event update failed:', err);
      flashError('Could not update exam session.');
    }
  };

  const handleDeleteEvent = async (eventId: string) => {
    try {
      await deleteDoc(doc(db, 'exam_events', eventId));
      setConfirmDeleteEventId(null);
      await fetchEvents();
      flashStatus('Exam event deleted.');
    } catch (err) {
      console.error('Delete event error:', err);
      flashError('Failed to delete exam event.');
    }
  };

  const updateCandidateRecord = async (
    candidate: ExamCandidate,
    patch: Partial<
      Pick<
        ExamCandidate,
        'attendance' | 'grade' | 'status' | 'remarks' | 'examinerName' | 'gradedAt' | 'isPublished' | 'feesStatus'
      >
    >,
    successText?: string
  ) => {
    setSavingId(candidate.id);
    try {
      const now = Date.now();
      const payload: Record<string, any> = {
        ...patch,
        updatedAt: now
      };
      await updateDoc(doc(db, 'exam_candidates', candidate.id), payload);
      setCandidates((prev) =>
        prev.map((c) => (c.id === candidate.id ? { ...c, ...payload } : c))
      );
      if (successText) flashStatus(successText);
    } catch (err) {
      console.error('Candidate update error:', err);
      flashError(`Failed to update ${candidate.examId}. Please retry.`);
    } finally {
      setSavingId(null);
    }
  };

  const handleQuickAttendance = (candidate: ExamCandidate, attendance: ExamCandidateAttendance) => {
    updateCandidateRecord(
      candidate,
      { attendance },
      `${candidate.examId} marked ${attendance.toUpperCase()}.`
    );
  };

  const handleQuickGrade = (candidate: ExamCandidate, grade: GradeValue) => {
    const status: ExamCandidateStatus = isPassingGrade(grade) ? 'passed' : 'failed';
    const now = Date.now();
    updateCandidateRecord(
      candidate,
      {
        grade,
        status,
        attendance: candidate.attendance === 'unmarked' ? 'present' : candidate.attendance,
        examinerName: (defaultExaminer.trim() || 'Sensei Maruti Jadhav').slice(0, 120),
        gradedAt: now
      },
      `${candidate.examId} graded ${grade} (${status.toUpperCase()}).`
    );
  };

  const handleTogglePassFail = (candidate: ExamCandidate, status: 'passed' | 'failed') => {
    const now = Date.now();
    const fallbackGrade: GradeValue =
      status === 'failed'
        ? 'F'
        : candidate.grade && isPassingGrade(candidate.grade)
          ? (candidate.grade as GradeValue)
          : 'A';

    updateCandidateRecord(
      candidate,
      {
        status,
        grade: fallbackGrade,
        examinerName: (defaultExaminer.trim() || 'Sensei Maruti Jadhav').slice(0, 120),
        gradedAt: now
      },
      `${candidate.examId} marked ${status.toUpperCase()}.`
    );
  };

  const handleSaveRemarks = (candidate: ExamCandidate) => {
    const trimmed = (remarkDrafts[candidate.id] || '').trim().slice(0, 500);
    if (trimmed === (candidate.remarks || '')) return;
    updateCandidateRecord(candidate, { remarks: trimmed }, `Saved remarks for ${candidate.examId}.`);
  };

  const handlePublishAllGraded = async () => {
    const targets = candidates.filter(
      (c) => (c.status === 'passed' || c.status === 'failed') && !c.isPublished
    );
    if (targets.length === 0 && selectedEvent && !selectedEvent.resultsPublished) {
      await handleToggleEventField(selectedEvent, 'resultsPublished', true);
      return;
    }
    if (targets.length === 0) {
      flashStatus('All graded results are already published.');
      return;
    }

    setBulkPublishing(true);
    try {
      const now = Date.now();
      for (const c of targets) {
        await updateDoc(doc(db, 'exam_candidates', c.id), {
          isPublished: true,
          updatedAt: now
        });
      }
      if (selectedEvent && !selectedEvent.resultsPublished) {
        await updateDoc(doc(db, 'exam_events', selectedEvent.id), {
          resultsPublished: true,
          updatedAt: now
        });
        setEvents((prev) =>
          prev.map((ev) =>
            ev.id === selectedEvent.id ? { ...ev, resultsPublished: true, updatedAt: now } : ev
          )
        );
      }
      setCandidates((prev) =>
        prev.map((c) =>
          c.status === 'passed' || c.status === 'failed'
            ? { ...c, isPublished: true, updatedAt: now }
            : c
        )
      );
      flashStatus(`Published ${targets.length} graded result(s) for parents!`);
    } catch (err) {
      console.error('Publish all failed:', err);
      flashError('Some results could not be published. Please retry.');
    } finally {
      setBulkPublishing(false);
    }
  };

  const handleDeleteCandidate = async (candidateId: string) => {
    try {
      await deleteDoc(doc(db, 'exam_candidates', candidateId));
      setCandidates((prev) => prev.filter((c) => c.id !== candidateId));
      setConfirmDeleteCandId(null);
      flashStatus('Candidate registration removed.');
    } catch (err) {
      console.error('Delete candidate failed:', err);
      flashError('Failed to remove candidate.');
    }
  };

  const stats = useMemo(() => {
    const total = candidates.length;
    const present = candidates.filter((c) => c.attendance === 'present').length;
    const passed = candidates.filter((c) => c.status === 'passed').length;
    const failed = candidates.filter((c) => c.status === 'failed').length;
    return { total, present, passed, failed };
  }, [candidates]);

  const filteredCandidates = useMemo(() => {
    const raw = searchTerm.trim();
    const { examId: normalizedQueryId } = raw ? normalizeExamBadgeQuery(raw) : { examId: null };
    const qLower = raw.toLowerCase();

    return candidates.filter((c) => {
      if (activeFilter === 'present' && c.attendance !== 'present') return false;
      if (activeFilter === 'absent' && c.attendance !== 'absent') return false;
      if (activeFilter === 'passed' && c.status !== 'passed') return false;
      if (activeFilter === 'failed' && c.status !== 'failed') return false;
      if (activeFilter === 'ungraded' && c.status !== 'registered') return false;

      if (!raw) return true;
      if (normalizedQueryId && c.examId.toUpperCase() === normalizedQueryId) return true;
      return (
        c.examId.toLowerCase().includes(qLower) ||
        String(c.badgeNumber).includes(qLower) ||
        c.studentName.toLowerCase().includes(qLower) ||
        (c.parentName || '').toLowerCase().includes(qLower) ||
        (c.schoolName || '').toLowerCase().includes(qLower) ||
        c.branch.toLowerCase().includes(qLower)
      );
    });
  }, [candidates, activeFilter, searchTerm]);

  const beltExamPublicUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/#belt-exam` : 'https://lionskarateclubpune.in/#belt-exam';

  const handleCopyRegistrationLink = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(beltExamPublicUrl).catch(() => {});
    }
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2500);
  };

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <div className="bg-slate-950 border border-zinc-800 rounded-2xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-widest text-amber-400">
            <ClipboardCheck className="w-4 h-4" />
            <span>Standalone Belt Exam Desk (Temporary Badge Flow)</span>
          </div>
          <h2 className="font-title text-xl sm:text-2xl font-black text-white uppercase">
            Exam Events &amp; Badge Grading (<span className="font-mono text-amber-400">EX-001</span>)
          </h2>
          <p className="text-xs text-zinc-400 max-w-2xl">
            Isolated from club admissions. Create next month&apos;s exam event, track badge numbers written on students&apos; hands or chest tags, grade A+ to F, and publish pass-only PDF certificates.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleCopyRegistrationLink}
            className="px-3.5 py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs font-heading font-bold uppercase text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer"
          >
            {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedLink ? 'Exam Link Copied' : 'Copy #belt-exam Link'}</span>
          </button>
          <button
            type="button"
            onClick={() => setShowCreateForm((v) => !v)}
            className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-heading font-black uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{showCreateForm ? 'Close Form' : 'New Exam Event'}</span>
          </button>
        </div>
      </div>

      {/* Feedback Alerts */}
      {statusMessage && (
        <div className="p-3.5 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-xs text-emerald-300 font-medium flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}
      {errorMessage && (
        <div className="p-3.5 rounded-xl bg-red-500/15 border border-red-500/40 text-xs text-red-300 font-medium flex items-center gap-2">
          <XCircle className="w-4 h-4 text-red-400 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Create New Exam Event Form */}
      {showCreateForm && (
        <form
          onSubmit={handleCreateEvent}
          className="bg-slate-950 border border-amber-500/40 rounded-2xl p-6 space-y-4 shadow-xl"
        >
          <h3 className="font-heading font-black text-sm uppercase tracking-wider text-amber-400">
            Create Upcoming Belt Exam Session
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="text-[11px] font-mono uppercase text-zinc-400 block mb-1">
                Exam Title *
              </label>
              <input
                type="text"
                required
                maxLength={140}
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="e.g. Monthly Belt Grading Exam - May 2027"
                className="w-full bg-black border border-zinc-800 rounded-xl px-3.5 py-2.5 text-xs text-white focus:border-amber-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="text-[11px] font-mono uppercase text-zinc-400 block mb-1">
                Exam Date &amp; Reporting Time *
              </label>
              <input
                type="text"
                required
                maxLength={64}
                value={newDate}
                onChange={(e) => setNewDate(e.target.value)}
                placeholder="e.g. Sunday, 18 May 2027 · 8:30 AM"
                className="w-full bg-black border border-zinc-800 rounded-xl px-3.5 py-2.5 text-xs text-white focus:border-amber-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="text-[11px] font-mono uppercase text-zinc-400 block mb-1">
                Venue / Branch *
              </label>
              <input
                type="text"
                required
                maxLength={300}
                value={newVenue}
                onChange={(e) => setNewVenue(e.target.value)}
                placeholder="e.g. Manaji Nagar HQ Dojo, Narhe, Pune"
                className="w-full bg-black border border-zinc-800 rounded-xl px-3.5 py-2.5 text-xs text-white focus:border-amber-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="text-[11px] font-mono uppercase text-zinc-400 block mb-1">
                Parent Instructions (Optional)
              </label>
              <input
                type="text"
                maxLength={500}
                value={newNotes}
                onChange={(e) => setNewNotes(e.target.value)}
                placeholder="e.g. Wear clean Karate Gi, bring water bottle."
                className="w-full bg-black border border-zinc-800 rounded-xl px-3.5 py-2.5 text-xs text-white focus:border-amber-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <label className="inline-flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={newRegOpen}
                onChange={(e) => setNewRegOpen(e.target.checked)}
                className="w-4 h-4 accent-amber-500"
              />
              <span>Open online registration immediately on #belt-exam</span>
            </label>
            <button
              type="submit"
              disabled={creatingEvent}
              className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-heading font-black text-xs uppercase tracking-wider cursor-pointer"
            >
              {creatingEvent ? 'Creating...' : 'Save & Activate Event'}
            </button>
          </div>
        </form>
      )}

      {/* Active Event Selector & Quick Switches */}
      {eventsLoading ? (
        <div className="bg-slate-950 border border-zinc-800 rounded-2xl p-10 text-center space-y-2">
          <RefreshCw className="w-6 h-6 animate-spin text-amber-500 mx-auto" />
          <p className="text-xs font-mono text-zinc-400 uppercase">Loading exam events...</p>
        </div>
      ) : events.length === 0 ? (
        <div className="bg-slate-950 border border-zinc-800 rounded-2xl p-10 text-center space-y-3">
          <Calendar className="w-8 h-8 text-zinc-500 mx-auto" />
          <p className="text-sm font-bold text-white">No standalone exam event created yet.</p>
          <p className="text-xs text-zinc-400 max-w-md mx-auto">
            Click &ldquo;New Exam Event&rdquo; above to create next month&apos;s grading exam. Once enabled, parents can register and receive EX-001 badge IDs right away.
          </p>
        </div>
      ) : (
        <div className="bg-slate-950 border border-zinc-800 rounded-2xl p-5 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1 flex-1 min-w-0">
              <label className="text-[11px] font-mono uppercase text-zinc-400 block">
                Select Exam Event
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={selectedEventId}
                  onChange={(e) => setSelectedEventId(e.target.value)}
                  className="bg-black border border-zinc-700 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-white min-w-[260px] max-w-full"
                >
                  {events.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {ev.title} ({ev.examDate}){ev.isActive ? ' ★ Active' : ''}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => selectedEventId && fetchCandidates(selectedEventId)}
                  className="p-2.5 rounded-xl bg-black border border-zinc-800 hover:border-zinc-700 text-zinc-300 cursor-pointer"
                  title="Refresh candidate roster"
                >
                  <RefreshCw className={`w-4 h-4 ${candidatesLoading ? 'animate-spin' : ''}`} />
                </button>
              </div>
              {selectedEvent && (
                <p className="text-xs text-zinc-400 flex items-center gap-1.5 pt-1">
                  <MapPin className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span>{selectedEvent.venueDetails}</span>
                </p>
              )}
            </div>

            {selectedEvent && (
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    handleToggleEventField(selectedEvent, 'registrationOpen', !selectedEvent.registrationOpen)
                  }
                  className={`px-3.5 py-2 rounded-xl text-xs font-heading font-black uppercase border inline-flex items-center gap-1.5 cursor-pointer ${
                    selectedEvent.registrationOpen
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                      : 'bg-zinc-900 text-zinc-400 border-zinc-700'
                  }`}
                >
                  {selectedEvent.registrationOpen ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                  <span>{selectedEvent.registrationOpen ? 'Reg Open' : 'Reg Closed'}</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    handleToggleEventField(selectedEvent, 'resultsPublished', !selectedEvent.resultsPublished)
                  }
                  className={`px-3.5 py-2 rounded-xl text-xs font-heading font-black uppercase border inline-flex items-center gap-1.5 cursor-pointer ${
                    selectedEvent.resultsPublished
                      ? 'bg-amber-500 text-slate-950 border-amber-400'
                      : 'bg-zinc-900 text-zinc-400 border-zinc-700'
                  }`}
                >
                  {selectedEvent.resultsPublished ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                  <span>{selectedEvent.resultsPublished ? 'Results Published' : 'Results Hidden'}</span>
                </button>

                {!selectedEvent.isActive && (
                  <button
                    type="button"
                    onClick={() => handleToggleEventField(selectedEvent, 'isActive', true)}
                    className="px-3.5 py-2 rounded-xl text-xs font-heading font-black uppercase bg-zinc-900 hover:bg-zinc-800 text-amber-400 border border-amber-500/30 cursor-pointer"
                  >
                    Set Active
                  </button>
                )}

                {confirmDeleteEventId === selectedEvent.id ? (
                  <div className="inline-flex items-center gap-1.5 bg-red-950/60 border border-red-500/40 px-2.5 py-1.5 rounded-xl">
                    <span className="text-[11px] text-red-300 font-bold">Delete event?</span>
                    <button
                      type="button"
                      onClick={() => handleDeleteEvent(selectedEvent.id)}
                      className="text-[11px] font-black text-white bg-red-600 px-2 py-0.5 rounded cursor-pointer"
                    >
                      Yes
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteEventId(null)}
                      className="text-[11px] text-zinc-300 px-1.5 cursor-pointer"
                    >
                      No
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteEventId(selectedEvent.id)}
                    className="p-2 rounded-xl bg-black border border-zinc-800 text-zinc-500 hover:text-red-400 cursor-pointer"
                    title="Delete exam event"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            )}
          </div>

          {/* KPI Summary Row */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-zinc-800">
            <div className="p-3.5 rounded-xl bg-black border border-zinc-800">
              <span className="text-[11px] font-mono uppercase text-zinc-500 block">Registered</span>
              <span className="font-mono tabular-nums text-2xl font-black text-white">{stats.total}</span>
            </div>
            <div className="p-3.5 rounded-xl bg-black border border-zinc-800">
              <span className="text-[11px] font-mono uppercase text-zinc-500 block">Present</span>
              <span className="font-mono tabular-nums text-2xl font-black text-emerald-400">{stats.present}</span>
            </div>
            <div className="p-3.5 rounded-xl bg-black border border-zinc-800">
              <span className="text-[11px] font-mono uppercase text-zinc-500 block">Passed</span>
              <span className="font-mono tabular-nums text-2xl font-black text-amber-400">{stats.passed}</span>
            </div>
            <div className="p-3.5 rounded-xl bg-black border border-zinc-800">
              <span className="text-[11px] font-mono uppercase text-zinc-500 block">Needs Retry</span>
              <span className="font-mono tabular-nums text-2xl font-black text-red-400">{stats.failed}</span>
            </div>
          </div>
        </div>
      )}

      {/* Candidate Badge Grading Desk */}
      {selectedEvent && (
        <div className="bg-slate-950 border border-zinc-800 rounded-2xl p-5 space-y-4">
          {/* Controls Toolbar */}
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
            <div className="flex flex-col sm:flex-row gap-3 flex-1">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search Badge # (e.g. 15 or EX-015), Name, School..."
                  className="w-full bg-black border border-zinc-800 focus:border-amber-500 rounded-xl pl-10 pr-4 py-2.5 text-xs text-white placeholder:text-zinc-600 focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-2">
                <span className="text-[11px] font-mono text-zinc-500 uppercase whitespace-nowrap">Examiner:</span>
                <input
                  type="text"
                  maxLength={120}
                  value={defaultExaminer}
                  onChange={(e) => setDefaultExaminer(e.target.value)}
                  className="bg-black border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white w-48"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={handlePublishAllGraded}
              disabled={bulkPublishing}
              className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-heading font-black uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{bulkPublishing ? 'Publishing...' : 'Publish All Graded Results'}</span>
            </button>
          </div>

          {/* Filter Buttons */}
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['all', `All (${stats.total})`],
                ['present', `Present (${stats.present})`],
                ['absent', 'Absent'],
                ['passed', `Passed (${stats.passed})`],
                ['failed', `Failed (${stats.failed})`],
                ['ungraded', 'Ungraded']
              ] as [FilterKey, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setActiveFilter(key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-heading font-bold uppercase border cursor-pointer transition-colors ${
                  activeFilter === key
                    ? 'bg-amber-500 text-slate-950 border-amber-400'
                    : 'bg-black text-zinc-400 border-zinc-800 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Candidates List */}
          {candidatesLoading ? (
            <div className="py-12 text-center text-xs font-mono text-zinc-400">
              <RefreshCw className="w-6 h-6 animate-spin text-amber-500 mx-auto mb-2" />
              <span>Loading badge roster...</span>
            </div>
          ) : filteredCandidates.length === 0 ? (
            <div className="py-12 text-center border border-dashed border-zinc-800 rounded-xl space-y-2">
              <Users className="w-7 h-7 text-zinc-600 mx-auto" />
              <p className="text-sm font-semibold text-zinc-300">No exam candidates match this view.</p>
              <p className="text-xs text-zinc-500">
                Share the #belt-exam page with students so their EX-001 badge registrations appear here automatically.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredCandidates.map((cand) => {
                const isSaving = savingId === cand.id;
                const resultShareUrl =
                  typeof window !== 'undefined'
                    ? `${window.location.origin}/#belt-exam?examId=${cand.examId}`
                    : `https://lionskarateclubpune.in/#belt-exam?examId=${cand.examId}`;
                const cleanWaDigits = (cand.parentPhone || '').replace(/\D/g, '');
                const waTarget = cleanWaDigits.length === 10 ? `91${cleanWaDigits}` : cleanWaDigits;

                return (
                  <div
                    key={cand.id}
                    className={`bg-black border rounded-2xl p-4 sm:p-5 space-y-4 transition-colors ${
                      cand.status === 'passed'
                        ? 'border-emerald-500/35'
                        : cand.status === 'failed'
                          ? 'border-red-500/35'
                          : 'border-zinc-800'
                    }`}
                  >
                    {/* Header Row: Badge ID + Student Bio + Attendance + Fee */}
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                      <div className="flex items-start gap-3.5 min-w-0">
                        <div className="px-3 py-2 rounded-xl bg-amber-500/15 border border-amber-500/40 text-center shrink-0">
                          <span className="font-mono tabular-nums text-lg sm:text-xl font-black text-amber-400 block leading-none">
                            {cand.examId}
                          </span>
                          <span className="text-[10px] font-mono text-zinc-400 block mt-1">
                            Badge #{String(cand.badgeNumber).padStart(3, '0')}
                          </span>
                        </div>

                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h4 className="font-heading font-black text-base text-white uppercase truncate">
                              {cand.studentName}
                            </h4>
                            {cand.status === 'passed' && (
                              <span className="text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                                Passed · {cand.grade}
                              </span>
                            )}
                            {cand.status === 'failed' && (
                              <span className="text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded bg-red-500/15 text-red-300 border border-red-500/30">
                                Failed · {cand.grade || 'F'}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-zinc-400">
                            {cand.currentBelt} → <strong className="text-amber-300">{cand.targetBelt}</strong>
                            {' · '}
                            {cand.branch}
                            {cand.schoolName ? ` · School: ${cand.schoolName}` : ''}
                          </p>
                          <p className="text-[11px] font-mono text-zinc-500">
                            Parent: {cand.parentName || '—'} · {cand.parentPhone || '—'}
                          </p>
                        </div>
                      </div>

                      {/* Quick Attendance + Fee + WhatsApp + Delete */}
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={() => handleQuickAttendance(cand, 'present')}
                          className={`px-3 py-1.5 rounded-lg text-xs font-heading font-bold uppercase border cursor-pointer inline-flex items-center gap-1 ${
                            cand.attendance === 'present'
                              ? 'bg-emerald-600 text-white border-emerald-500'
                              : 'bg-zinc-900 text-zinc-400 border-zinc-800 hover:text-emerald-300'
                          }`}
                        >
                          <UserCheck className="w-3.5 h-3.5" />
                          <span>Present</span>
                        </button>
                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={() => handleQuickAttendance(cand, 'absent')}
                          className={`px-3 py-1.5 rounded-lg text-xs font-heading font-bold uppercase border cursor-pointer ${
                            cand.attendance === 'absent'
                              ? 'bg-red-600 text-white border-red-500'
                              : 'bg-zinc-900 text-zinc-400 border-zinc-800 hover:text-red-300'
                          }`}
                        >
                          Absent
                        </button>
                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={() =>
                            updateCandidateRecord(cand, {
                              feesStatus: cand.feesStatus === 'Paid' ? 'Pay at Dojo' : 'Paid'
                            })
                          }
                          className={`px-2.5 py-1.5 rounded-lg text-[11px] font-mono border cursor-pointer ${
                            cand.feesStatus === 'Paid'
                              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                              : 'bg-zinc-900 text-amber-300 border-zinc-800'
                          }`}
                        >
                          {cand.feesStatus === 'Paid' ? 'Fee Paid' : 'Fee Due'}
                        </button>

                        {waTarget && (
                          <a
                            href={`https://wa.me/${waTarget}?text=${encodeURIComponent(
                              cand.status === 'passed' || cand.status === 'failed'
                                ? `🥋 *Lions Karate Club Pune — Belt Exam Result*\n\nStudent: *${cand.studentName}*\nExam ID: *${cand.examId}*\nOutcome: *${cand.status.toUpperCase()}*${cand.grade ? ` (Grade ${cand.grade})` : ''}\n\nCheck result${cand.status === 'passed' ? ' & download PDF pass certificate' : ''}: ${resultShareUrl}`
                                : `🥋 *Lions Karate Club Pune — Exam Reminder*\n\nStudent: *${cand.studentName}*\nTemporary Badge ID: *${cand.examId}* (#${cand.badgeNumber})\nExam: ${cand.examTitle || 'Belt Grading'} (${cand.examDate || ''})`
                            )}`}
                            target="_blank"
                            rel="noreferrer"
                            className="p-2 rounded-lg bg-emerald-600/15 border border-emerald-500/30 text-emerald-400 hover:bg-emerald-600 hover:text-white"
                            title="Message parent on WhatsApp"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                          </a>
                        )}

                        {confirmDeleteCandId === cand.id ? (
                          <div className="inline-flex items-center gap-1 bg-red-950/60 border border-red-500/40 px-2 py-1 rounded-lg">
                            <button
                              type="button"
                              onClick={() => handleDeleteCandidate(cand.id)}
                              className="text-[11px] font-bold text-white bg-red-600 px-2 py-0.5 rounded cursor-pointer"
                            >
                              Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteCandId(null)}
                              className="text-[11px] text-zinc-300 px-1 cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteCandId(cand.id)}
                            className="p-2 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-500 hover:text-red-400 cursor-pointer"
                            title="Remove candidate"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* 1-Tap Grading + Pass/Fail + Remarks + Publish */}
                    <div className="pt-3 border-t border-zinc-900 grid grid-cols-1 xl:grid-cols-12 gap-3 items-center">
                      <div className="xl:col-span-5 flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] font-mono uppercase text-zinc-500 mr-1">Grade:</span>
                        {GRADE_OPTIONS.map((g) => {
                          const selected = cand.grade === g;
                          return (
                            <button
                              key={g}
                              type="button"
                              disabled={isSaving}
                              onClick={() => handleQuickGrade(cand, g)}
                              className={`px-2.5 py-1.5 rounded-lg text-xs font-mono font-black border cursor-pointer transition-colors ${
                                selected
                                  ? g === 'F'
                                    ? 'bg-red-600 text-white border-red-400'
                                    : 'bg-amber-500 text-slate-950 border-amber-300'
                                  : 'bg-zinc-900 text-zinc-300 border-zinc-800 hover:border-amber-500/50'
                              }`}
                            >
                              {g}
                            </button>
                          );
                        })}

                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={() => handleTogglePassFail(cand, 'passed')}
                          className={`ml-1 px-2.5 py-1.5 rounded-lg text-[11px] font-heading font-black uppercase border cursor-pointer ${
                            cand.status === 'passed'
                              ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                              : 'bg-zinc-900 text-emerald-400 border-zinc-800'
                          }`}
                        >
                          Pass
                        </button>
                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={() => handleTogglePassFail(cand, 'failed')}
                          className={`px-2.5 py-1.5 rounded-lg text-[11px] font-heading font-black uppercase border cursor-pointer ${
                            cand.status === 'failed'
                              ? 'bg-red-600 text-white border-red-400'
                              : 'bg-zinc-900 text-red-400 border-zinc-800'
                          }`}
                        >
                          Fail
                        </button>
                      </div>

                      <div className="xl:col-span-5 flex items-center gap-2">
                        <input
                          type="text"
                          maxLength={500}
                          value={remarkDrafts[cand.id] ?? ''}
                          onChange={(e) =>
                            setRemarkDrafts((prev) => ({ ...prev, [cand.id]: e.target.value }))
                          }
                          onBlur={() => handleSaveRemarks(cand)}
                          placeholder="Optional remarks (e.g. Sharp Kata & Kihon)..."
                          className="flex-1 bg-slate-950 border border-zinc-800 focus:border-amber-500 rounded-lg px-3 py-1.5 text-xs text-white placeholder:text-zinc-600 focus:outline-none"
                        />
                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={() => handleSaveRemarks(cand)}
                          className="px-2.5 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-[11px] font-bold text-zinc-200 cursor-pointer shrink-0"
                        >
                          Save
                        </button>
                      </div>

                      <div className="xl:col-span-2 flex justify-end">
                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={() =>
                            updateCandidateRecord(
                              cand,
                              { isPublished: !cand.isPublished },
                              `${cand.examId} ${!cand.isPublished ? 'published' : 'hidden'} on Result page.`
                            )
                          }
                          className={`px-3 py-1.5 rounded-lg text-[11px] font-heading font-black uppercase border inline-flex items-center gap-1.5 cursor-pointer ${
                            cand.isPublished
                              ? 'bg-amber-500/15 text-amber-300 border-amber-500/40'
                              : 'bg-zinc-900 text-zinc-400 border-zinc-800 hover:text-white'
                          }`}
                        >
                          <Award className="w-3.5 h-3.5" />
                          <span>{cand.isPublished ? 'Published' : 'Draft'}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
