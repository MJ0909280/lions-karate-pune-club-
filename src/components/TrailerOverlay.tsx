import { useEffect } from 'react';
import { motion } from 'motion/react';
import { Shield, X } from 'lucide-react';
import { CANONICAL_OG_IMAGE_URL } from '../seoData';

interface TrailerOverlayProps {
  onEnter: () => void;
}

export default function TrailerOverlay({ onEnter }: TrailerOverlayProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onEnter();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onEnter]);

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label="Lions Karate Club Pune Practice Trailer"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      className="fixed inset-0 z-[10000] bg-black/95 backdrop-blur-md flex flex-col items-center justify-center p-4 sm:p-8"
      onClick={onEnter}
    >
      <div
        className="relative w-full max-w-4xl aspect-video bg-[#141211] border border-zinc-800 shadow-[0_0_60px_rgba(155,27,32,0.35)] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Controls Bar */}
        <div className="h-14 bg-black/90 border-b border-zinc-800 flex items-center justify-between px-4 sm:px-6 z-20 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Shield className="w-4 h-4 text-[#9B1B20] shrink-0" />
            <span className="font-heading text-[10px] sm:text-xs font-black tracking-[0.2em] text-[#F0E6D3] uppercase truncate">
              DOJO PRACTICE TRAILER · LIONS KARATE CLUB PUNE
            </span>
          </div>

          <button
            type="button"
            onClick={onEnter}
            className="min-h-[36px] px-3 py-1.5 text-zinc-200 hover:text-white bg-zinc-900 hover:bg-[#9B1B20] border border-zinc-700 transition-colors font-mono text-[10px] tracking-widest uppercase flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
            <span>CLOSE</span>
          </button>
        </div>

        {/* Video Frame */}
        <div className="flex-grow bg-black flex items-center justify-center overflow-hidden">
          <video
            className="w-full h-full object-contain"
            src="https://res.cloudinary.com/dlzdagymx/video/upload/q_auto/f_auto/v1781891366/WhatsApp_Video_2026-06-19_at_9.51.10_PM_pog0dc.mp4"
            poster={CANONICAL_OG_IMAGE_URL}
            controls
            autoPlay
            preload="auto"
            playsInline
          />
        </div>
      </div>

      <p className="mt-4 text-center font-mono text-[10px] uppercase tracking-[0.22em] text-[#C9A96E]">
        Lions Karate Club Pune — Narhe, Bhumkar Bridge &amp; Jambulwadi Training Highlights
      </p>
    </motion.div>
  );
}
