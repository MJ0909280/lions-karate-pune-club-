import { MapPin, Navigation, Phone, Clock } from 'lucide-react';
import {
  CANONICAL_BRANCHES,
  CANONICAL_MAPS_EMBED_URL,
  CANONICAL_MAPS_URL,
  CANONICAL_PRIMARY_PHONE,
  CANONICAL_PRIMARY_TEL
} from '../seoData';

export default function DojoMapEmbed() {
  return (
    <section
      id="dojo-locations-map"
      className="py-16 px-4 sm:px-6 lg:px-8 bg-slate-950 border-t border-zinc-900 no-print"
    >
      <div className="max-w-7xl mx-auto space-y-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-1">
            <span className="font-mono text-[10px] uppercase tracking-[0.25em] text-amber-500 font-bold block">
              PUNE DOJO LOCATIONS • MON–SAT 5:00 PM – 9:30 PM
            </span>
            <h2 className="font-heading text-2xl sm:text-3xl font-black uppercase tracking-wider text-white">
              Visit Our Narhe &amp; South Pune Centers
            </h2>
            <p className="text-xs sm:text-sm text-zinc-400">
              Narhe · Manaji Nagar · Dhayari · Ambegaon Pathar · Katraj Bypass · Bhumkar Bridge · Jambulwadi
            </p>
          </div>

          <a
            href={CANONICAL_MAPS_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[42px] inline-flex items-center gap-2 px-5 py-2.5 text-xs font-heading font-black uppercase tracking-wider bg-yellow-500 hover:bg-yellow-400 text-slate-950 rounded-xl transition-colors self-start"
          >
            <Navigation className="w-3.5 h-3.5" />
            <span>Open Google Maps</span>
          </a>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <div className="lg:col-span-5 flex flex-col gap-3">
            {CANONICAL_BRANCHES.map((branch) => (
              <div
                key={branch.id}
                className="bg-slate-900/60 border border-zinc-800 rounded-2xl p-4 space-y-1"
              >
                <div className="flex items-start gap-2.5">
                  <MapPin className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <h3 className="font-heading text-sm sm:text-base font-black uppercase text-white">
                      {branch.shortName}
                    </h3>
                    <p className="text-xs text-zinc-400 leading-relaxed">{branch.fullAddress}</p>
                    <p className="text-xs font-mono font-medium text-zinc-300">
                      {branch.coach} · {branch.timing}
                    </p>
                    <a
                      href={`tel:${branch.telephone.replace(/\s+/g, '')}`}
                      className="inline-flex items-center gap-1.5 text-xs font-mono font-bold text-amber-400 hover:underline tabular-nums"
                    >
                      <Phone className="w-3 h-3 shrink-0" />
                      <span>{branch.telephone}</span>
                    </a>
                  </div>
                </div>
              </div>
            ))}

            <div className="bg-slate-900/60 border border-zinc-800 rounded-2xl p-4 flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-2 font-medium text-zinc-300">
                <Clock className="w-3.5 h-3.5 text-emerald-400" />
                <span>Free Trial Classes Daily</span>
              </span>
              <a
                href={`tel:${CANONICAL_PRIMARY_TEL}`}
                className="inline-flex items-center gap-1.5 font-mono font-bold text-amber-400 hover:text-amber-300 tabular-nums"
              >
                <Phone className="w-3.5 h-3.5" />
                <span>{CANONICAL_PRIMARY_PHONE}</span>
              </a>
            </div>
          </div>

          <div className="lg:col-span-7 bg-slate-900 border border-zinc-800 rounded-2xl overflow-hidden min-h-[340px] flex items-center justify-center">
            <iframe
              title="Lions Karate Club Pune Headquarters Map"
              src={CANONICAL_MAPS_EMBED_URL}
              width="100%"
              height="100%"
              style={{ border: 0, minHeight: '340px' }}
              allowFullScreen
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              className="w-full h-full min-h-[340px]"
            />
          </div>
        </div>
      </div>
    </section>
  );
}
