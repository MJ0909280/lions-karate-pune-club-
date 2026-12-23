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
      className="py-16 bg-slate-950 border-t border-zinc-900 no-print"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <span className="font-mono text-[10px] uppercase tracking-[0.25em] text-amber-500 font-bold block">
              PUNE DOJO LOCATIONS · MON–SAT 5:00 PM – 9:30 PM
            </span>
            <h2 className="font-heading text-2xl sm:text-3xl font-black uppercase tracking-wider text-white">
              Visit Our Narhe &amp; South Pune Centers
            </h2>
            <p className="text-xs sm:text-sm text-zinc-300">
              Serving Narhe · Manaji Nagar · Dhayari · Ambegaon Pathar · Katraj Bypass · Bhumkar Bridge · Jambulwadi
            </p>
            <p className="text-xs text-zinc-400">
              कराटे आणि सेल्फ डिफेन्स क्लासेस — नऱ्हे, धायरी, आंबेगाव पठार व कात्रज बायपास
            </p>
          </div>

          <a
            href={CANONICAL_MAPS_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-heading font-bold uppercase bg-yellow-500 hover:bg-yellow-400 text-slate-950 rounded transition-colors self-start"
          >
            <Navigation className="w-3.5 h-3.5" />
            <span>Open Google Maps</span>
          </a>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <div className="lg:col-span-5 flex flex-col gap-4">
            {CANONICAL_BRANCHES.map((branch) => (
              <div
                key={branch.id}
                className="bg-slate-900/50 border border-zinc-800 rounded-xl p-4 space-y-1.5"
              >
                <div className="flex items-start gap-2.5">
                  <MapPin className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <h3 className="font-heading text-sm font-black uppercase text-white">
                      {branch.shortName}
                    </h3>
                    <p className="text-xs text-zinc-300 leading-relaxed">{branch.fullAddress}</p>
                    <p className="text-[11px] font-mono text-amber-400">
                      {branch.coach} · {branch.timing}
                    </p>
                    <a
                      href={`tel:${branch.telephone.replace(/\s+/g, '')}`}
                      className="inline-flex items-center gap-1.5 text-[11px] font-mono text-zinc-300 hover:text-amber-400"
                    >
                      <Phone className="w-3 h-3 text-amber-500" />
                      <span>{branch.telephone}</span>
                    </a>
                  </div>
                </div>
              </div>
            ))}

            <div className="bg-slate-900/50 border border-zinc-800 rounded-xl p-4 flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-2 text-zinc-300">
                <Clock className="w-3.5 h-3.5 text-amber-500" />
                <span>Free Trial Classes Daily</span>
              </span>
              <a
                href={`tel:${CANONICAL_PRIMARY_TEL}`}
                className="inline-flex items-center gap-1.5 font-mono font-bold text-white hover:text-amber-400"
              >
                <Phone className="w-3.5 h-3.5" />
                <span>{CANONICAL_PRIMARY_PHONE}</span>
              </a>
            </div>
          </div>

          <div className="lg:col-span-7 bg-slate-900/50 border border-zinc-800 rounded-2xl overflow-hidden min-h-[340px]">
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
