import { useState, useEffect } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { Play, Flame, ArrowRight } from 'lucide-react';

interface KataShowcaseProps {
  onOpenPractice?: () => void;
}

let cachedKataVideos: { kataVideoUrl?: string; kataVideoUrl2?: string } | null = null;

export default function KataShowcase({ onOpenPractice }: KataShowcaseProps) {
  const [kataVideoUrl, setKataVideoUrl] = useState<string>(
    () =>
      cachedKataVideos?.kataVideoUrl ||
      'https://res.cloudinary.com/dlzdagymx/video/upload/v1784001539/WhatsApp_Video_2026-07-14_at_9.23.13_AM_sve0ia.mp4'
  );
  const [kataVideoUrl2, setKataVideoUrl2] = useState<string>(
    () =>
      cachedKataVideos?.kataVideoUrl2 ||
      'https://res.cloudinary.com/dlzdagymx/video/upload/v1783699434/Kata_hcvwxf.mp4'
  );

  useEffect(() => {
    let active = true;
    const loadKataVideos = async () => {
      if (cachedKataVideos) return;
      try {
        const snap = await getDoc(doc(db, 'settings', 'video'));
        if (active && snap.exists()) {
          const data = snap.data();
          cachedKataVideos = {
            kataVideoUrl: data.kataVideoUrl,
            kataVideoUrl2: data.kataVideoUrl2
          };
          if (data.kataVideoUrl) setKataVideoUrl(data.kataVideoUrl);
          if (data.kataVideoUrl2) setKataVideoUrl2(data.kataVideoUrl2);
        }
      } catch {
        // Silently keep defaults
      }
    };
    loadKataVideos();
    return () => {
      active = false;
    };
  }, []);

  return (
    <div id="kata" className="space-y-6 scroll-mt-24">
      <div className="border-b border-zinc-800/80 pb-4 space-y-1">
        <span className="font-mono text-[10px] uppercase tracking-[0.25em] text-amber-500 font-bold block">
          OFFICIAL SHOTOKAN SYLLABUS
        </span>
        <h3 className="font-heading text-2xl sm:text-3xl font-black uppercase tracking-wider text-white">
          Kata Showcase &amp; Belt Forms
        </h3>
        <p className="text-zinc-400 text-xs sm:text-sm">
          Watch authentic individual and synchronized team Kata demonstrations practiced at our Pune dojos.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-slate-950 border border-zinc-800 rounded-2xl overflow-hidden shadow-xl">
          <div className="px-4 py-3 border-b border-zinc-800 flex items-center justify-between bg-slate-900/60">
            <span className="font-heading font-bold text-xs sm:text-sm uppercase tracking-wider text-white flex items-center gap-2">
              <Play className="w-4 h-4 text-red-500" />
              <span>Individual Kata Demonstration</span>
            </span>
            <span className="font-mono text-[10px] uppercase tracking-wider text-amber-400">Solo Form</span>
          </div>
          <div className="aspect-video bg-black">
            <video
              src={kataVideoUrl}
              controls
              playsInline
              preload="metadata"
              className="w-full h-full object-contain"
            />
          </div>
        </div>

        <div className="bg-slate-950 border border-zinc-800 rounded-2xl overflow-hidden shadow-xl">
          <div className="px-4 py-3 border-b border-zinc-800 flex items-center justify-between bg-slate-900/60">
            <span className="font-heading font-bold text-xs sm:text-sm uppercase tracking-wider text-white flex items-center gap-2">
              <Play className="w-4 h-4 text-red-500" />
              <span>Synchronized Team Kata</span>
            </span>
            <span className="font-mono text-[10px] uppercase tracking-wider text-amber-400">Group Kata</span>
          </div>
          <div className="aspect-video bg-black">
            <video
              src={kataVideoUrl2}
              controls
              playsInline
              preload="metadata"
              className="w-full h-full object-contain"
            />
          </div>
        </div>
      </div>

      {onOpenPractice && (
        <div className="bg-gradient-to-r from-slate-950 via-[#1a0b0d] to-slate-950 border border-zinc-800 rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <span className="font-mono text-[10px] uppercase tracking-[0.25em] text-amber-500 font-bold inline-flex items-center gap-1.5">
              <Flame className="w-3.5 h-3.5 text-red-500" />
              <span>DAILY HOME ROUTINE • 5 MINUTES</span>
            </span>
            <h4 className="font-heading text-lg sm:text-xl font-black uppercase text-white tracking-wide">
              Ready to Practice at Home?
            </h4>
            <p className="text-xs sm:text-sm text-zinc-400">
              Follow the 3 guided posture photos (Mokuso Breathing, Stances &amp; Kata) with our calm dojo bell timer.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenPractice}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-yellow-500 hover:bg-yellow-400 text-slate-950 font-heading font-black text-xs uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <span>Start 5-Min Practice</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}
