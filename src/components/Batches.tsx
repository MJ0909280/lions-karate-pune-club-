import { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { collection, getDocs } from 'firebase/firestore';
import { db } from '../firebase';
import { BATCH_TIMINGS, BatchInfo } from '../types';
import MartialButton from './MartialButton';
import {
  Clock,
  Calendar,
  Users,
  CheckCircle2,
  ArrowRight,
  MapPin,
  Laptop,
  Flame
} from 'lucide-react';

interface BatchesProps {
  onSelectBatch: (batchName: string) => void;
}

let cachedBatches: BatchInfo[] | null = null;

function getCohortShortLabel(name: string): string {
  if (name.toLowerCase().includes('little')) return 'Little Tigers';
  if (name.toLowerCase().includes('young')) return 'Young Warriors';
  if (name.toLowerCase().includes('elite')) return 'Elite Dojo';
  return name;
}

export default function Batches({ onSelectBatch }: BatchesProps) {
  const [batches, setBatches] = useState<BatchInfo[]>(() => cachedBatches || BATCH_TIMINGS);
  const [selectedInPersonId, setSelectedInPersonId] = useState<string>(BATCH_TIMINGS[0].id);

  useEffect(() => {
    let active = true;
    const loadBatches = async () => {
      if (cachedBatches) return;
      try {
        const snap = await getDocs(collection(db, 'batches'));
        if (active && !snap.empty) {
          const list: BatchInfo[] = [];
          snap.forEach((docSnap) => {
            list.push({ id: docSnap.id, ...docSnap.data() } as BatchInfo);
          });
          cachedBatches = list;
          setBatches(list);
        }
      } catch {
        // Fallback to static BATCH_TIMINGS
      }
    };
    loadBatches();
    return () => {
      active = false;
    };
  }, []);

  const { inPersonBatches, onlineBatch } = useMemo(() => {
    const online = batches.find(
      (b) => b.id.toLowerCase().includes('online') || b.name.toLowerCase().includes('online')
    );
    const inPerson = batches.filter((b) => b.id !== online?.id);
    return {
      inPersonBatches: inPerson.length > 0 ? inPerson : BATCH_TIMINGS.slice(0, 3),
      onlineBatch: online || BATCH_TIMINGS[3]
    };
  }, [batches]);

  const activeInPersonBatch =
    inPersonBatches.find((b) => b.id === selectedInPersonId) || inPersonBatches[0];

  const timingSlots = useMemo(() => {
    if (!activeInPersonBatch?.timing) return [];
    return activeInPersonBatch.timing
      .split('/')
      .map((s) => s.trim())
      .filter(Boolean);
  }, [activeInPersonBatch]);

  return (
    <div id="batches" className="space-y-8 scroll-mt-24">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-zinc-800/80 pb-5">
        <div className="space-y-1.5">
          <span className="font-mono text-[10px] uppercase tracking-[0.25em] text-amber-500 font-bold flex items-center gap-1.5">
            <Flame className="w-3.5 h-3.5 text-red-500" />
            <span>TRAINING PROGRAMS • PUNE DOJOS &amp; ONLINE</span>
          </span>
          <h2 className="font-heading text-2xl sm:text-3xl font-black uppercase tracking-wider text-white">
            Our Karate Batches &amp; Evening Timings
          </h2>
          <p className="text-zinc-400 text-xs sm:text-sm max-w-2xl">
            Select your child&apos;s age group or evening slot below to open the admission form pre-filled.
          </p>
        </div>
      </div>

      {/* Left: In-Person Pune Dojo Cohorts · Right: Online 1-on-1 Program */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 bg-slate-950 border border-zinc-800 rounded-2xl p-5 sm:p-7 flex flex-col justify-between space-y-6">
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-zinc-400">
              <span className="inline-flex items-center gap-1.5 font-bold text-amber-400 uppercase tracking-wider">
                <MapPin className="w-3.5 h-3.5 text-red-500 shrink-0" />
                <span>In-Person Pune Dojos</span>
              </span>
              <span className="text-zinc-500">Manaji Nagar • Bhumkar Bridge • Jambulwadi</span>
            </div>

            {/* Cohort Selector */}
            <div
              role="tablist"
              aria-label="In-person Pune dojo age groups"
              className="grid grid-cols-1 sm:grid-cols-3 gap-2 p-1.5 bg-slate-900/70 border border-zinc-800 rounded-xl"
            >
              {inPersonBatches.map((batch) => {
                const isSelected = batch.id === activeInPersonBatch.id;
                return (
                  <button
                    key={batch.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => setSelectedInPersonId(batch.id)}
                    className={`min-h-[46px] px-3.5 py-2.5 rounded-lg text-left transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-[#9B1B20] text-white shadow-lg'
                        : 'text-zinc-400 hover:text-white hover:bg-slate-950'
                    }`}
                  >
                    <span className="font-heading font-black text-xs uppercase tracking-wider block truncate">
                      {getCohortShortLabel(batch.name)}
                    </span>
                    <span
                      className={`font-mono text-[10px] block truncate mt-0.5 ${
                        isSelected ? 'text-red-100' : 'text-zinc-500'
                      }`}
                    >
                      {batch.ageGroup}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Active Cohort Details */}
            <AnimatePresence mode="wait">
              <motion.div
                key={activeInPersonBatch.id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.18 }}
                className="space-y-4 pt-1"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="font-heading text-xl sm:text-2xl font-black uppercase text-white tracking-wide">
                    {activeInPersonBatch.name}
                  </h3>
                  <span className="font-mono text-xs font-bold text-amber-400 inline-flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-red-500" />
                    <span>{activeInPersonBatch.ageGroup}</span>
                  </span>
                </div>

                <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed">
                  {activeInPersonBatch.focus}
                </p>

                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-zinc-400">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-zinc-200">
                      <Clock className="w-3.5 h-3.5 text-amber-500" />
                      <span>Tap any evening slot to apply</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-zinc-400">
                      <Calendar className="w-3.5 h-3.5 text-amber-500" />
                      <span>{activeInPersonBatch.days}</span>
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {timingSlots.map((slot) => (
                      <button
                        key={slot}
                        type="button"
                        onClick={() => onSelectBatch(activeInPersonBatch.name)}
                        className="min-h-[44px] px-3 py-2.5 rounded-xl bg-slate-900/60 border border-zinc-800 hover:border-amber-500/60 text-xs font-mono font-bold text-zinc-100 hover:text-amber-300 transition-colors cursor-pointer flex items-center justify-between gap-2 tabular-nums"
                      >
                        <span className="truncate">{slot}</span>
                        <ArrowRight className="w-3.5 h-3.5 text-red-500 shrink-0" />
                      </button>
                    ))}
                  </div>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>

          <div className="pt-5 border-t border-zinc-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <span className="inline-flex items-center gap-2 text-xs font-medium text-emerald-400">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Includes 1 Free Trial Class &amp; Official KAI/WKF Belt Grading</span>
            </span>

            <MartialButton
              id={`apply-batch-${activeInPersonBatch.id}`}
              type="primary"
              className="!py-3 !px-5 !text-[11px] whitespace-nowrap shrink-0"
              onClick={() => onSelectBatch(activeInPersonBatch.name)}
            >
              <span>Apply for {getCohortShortLabel(activeInPersonBatch.name)}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </MartialButton>
          </div>
        </div>

        {/* Right: Online Mentor Coaching */}
        <div className="lg:col-span-5 bg-slate-950 border border-zinc-800 rounded-2xl p-5 sm:p-7 flex flex-col justify-between space-y-6">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2 text-xs font-mono text-zinc-400">
              <span className="inline-flex items-center gap-1.5 font-bold text-yellow-500 uppercase tracking-wider">
                <Laptop className="w-3.5 h-3.5 shrink-0" />
                <span>Live Online Coaching</span>
              </span>
              <span className="text-zinc-500">Flexible Slots</span>
            </div>

            <div>
              <h3 className="font-heading text-xl sm:text-2xl font-black uppercase text-white tracking-wide">
                {onlineBatch.name}
              </h3>
              <p className="font-mono text-xs text-amber-400 font-semibold mt-0.5">
                {onlineBatch.ageGroup}
              </p>
            </div>

            <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed">{onlineBatch.focus}</p>

            <div className="border-t border-b border-zinc-800 py-4 space-y-2.5 text-xs text-zinc-300">
              <div className="flex items-center gap-2.5">
                <Clock className="w-4 h-4 text-amber-500 shrink-0" />
                <span className="font-mono font-semibold text-white">{onlineBatch.timing}</span>
              </div>
              <div className="flex items-center gap-2.5">
                <Calendar className="w-4 h-4 text-amber-500 shrink-0" />
                <span>{onlineBatch.days}</span>
              </div>
              <div className="flex items-center gap-2.5 text-emerald-400 font-medium">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Personal Sensei Attention &amp; Virtual Belt Promotion</span>
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <span className="font-mono text-xs text-zinc-400">Pune &amp; Global Students</span>
            <MartialButton
              id={`apply-batch-${onlineBatch.id}`}
              type="secondary"
              className="!py-3 !px-5 !text-[11px] whitespace-nowrap shrink-0"
              onClick={() => onSelectBatch(onlineBatch.name)}
            >
              <span>Join Online Training</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </MartialButton>
          </div>
        </div>
      </div>
    </div>
  );
}
