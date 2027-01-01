import { useEffect, useState } from 'react';
import { MessageCircle, Phone, X } from 'lucide-react';

export default function WhatsAppFAB() {
  const [showTooltip, setShowTooltip] = useState(false);

  const whatsappNumber = '919049688172';
  const whatsappMessage =
    'Namaste Sensei! I visited the LIONS KARATE CLUB PUNE website and want to enquire about Admissions, Class Batches, or Free Trial Classes.';
  const whatsappUrl = `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(whatsappMessage)}`;

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setShowTooltip(true);
    }, 3500);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <div className="fixed bottom-4 right-4 z-40 flex flex-col items-end gap-2.5 no-print">
      {showTooltip && (
        <div className="bg-slate-950 border border-zinc-800 text-zinc-100 rounded-2xl px-3.5 py-2.5 shadow-2xl flex items-center gap-2.5 max-w-[240px]">
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noreferrer"
            className="text-[11px] leading-snug hover:text-amber-300 transition-colors"
          >
            <strong className="text-amber-400 block font-heading uppercase tracking-wider">
              Free Trial Class
            </strong>
            <span>Chat with Sensei on WhatsApp!</span>
          </a>
          <button
            type="button"
            onClick={() => setShowTooltip(false)}
            aria-label="Dismiss WhatsApp prompt"
            className="p-1 text-zinc-500 hover:text-white cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <a
        href="tel:+919049688172"
        aria-label="Call Sensei at +91 90496 88172"
        title="Call Sensei (+91 90496 88172)"
        className="flex items-center justify-center w-[52px] h-[52px] rounded-full bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-xl transition-transform duration-150 hover:scale-105"
      >
        <Phone className="w-5 h-5" />
      </a>

      <div className="relative">
        <span className="absolute inset-0 rounded-full bg-emerald-500/40 animate-ping pointer-events-none" />
        <a
          href={whatsappUrl}
          target="_blank"
          rel="noreferrer"
          aria-label="Chat on WhatsApp"
          title="Chat on WhatsApp"
          className="relative flex items-center justify-center w-14 h-14 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white shadow-2xl transition-transform duration-150 hover:scale-105"
        >
          <MessageCircle className="w-6 h-6" />
        </a>
      </div>
    </div>
  );
}
