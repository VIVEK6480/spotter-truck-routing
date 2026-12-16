import { ShieldCheck, AlertTriangle, Clock, Route as RouteIcon, Scale } from "lucide-react";
import type { RouteOption } from "../types";

interface Props {
  routes: RouteOption[];
  selectedRouteId: string;
  onSelect: (id: string) => void;
}

const formatDuration = (sec: number) => {
  const h = Math.floor(sec / 3600);
  const m = Math.round((sec % 3600) / 60);
  return `${h}h ${m}m`;
};

const RISK_BADGE: Record<string, string> = {
  Low: "bg-emerald-500/15 text-emerald-300 border-emerald-400/40",
  Moderate: "bg-yellow-500/15 text-yellow-300 border-yellow-400/40",
  High: "bg-orange-500/15 text-orange-300 border-orange-400/40",
  Severe: "bg-red-500/15 text-red-300 border-red-400/40",
  "No Travel": "bg-fuchsia-500/20 text-fuchsia-200 border-fuchsia-400/60",
};

export function RouteCards({ routes, selectedRouteId, onSelect }: Props) {
  const fastestDuration = routes.length
    ? Math.min(...routes.map((r) => r.duration_seconds))
    : 0;

  return (
    <div className="space-y-2.5">
      {routes.map((route) => {
        const active = route.id === selectedRouteId;
        const s = route.summary;
        const total = Math.max(route.distance_miles, 1);
        const deltaMin = Math.round((route.duration_seconds - fastestDuration) / 60);
        const escalatedCount = route.checkpoints.filter((c) => c.load_escalated).length;

        return (
          <div
            key={route.id}
            onClick={() => onSelect(route.id)}
            className={`cursor-pointer rounded-2xl p-3.5 border transition-all duration-200 ${
              active
                ? "bg-slate-900/95 border-sky-400/80 shadow-[0_0_25px_rgba(56,189,248,0.18)] ring-1 ring-sky-400/40"
                : "bg-slate-950/65 border-white/10 hover:border-white/25 hover:bg-slate-900/75"
            }`}
          >
            <div className="flex items-start justify-between gap-2 mb-2">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={`w-5 h-5 rounded-md text-[11px] font-mono font-bold flex items-center justify-center shrink-0 ${
                    route.is_recommended
                      ? "bg-emerald-400 text-slate-950"
                      : "bg-slate-800 text-slate-300 border border-white/10"
                  }`}
                >
                  #{route.rank}
                </span>
                <div className="truncate">
                  <div className="font-semibold text-xs text-white truncate">
                    {route.name}
                  </div>
                  <div className="text-[10px] font-mono text-slate-400">
                    {deltaMin <= 1 ? (
                      <span className="text-sky-300">Fastest ETA</span>
                    ) : (
                      <span>+{deltaMin}m vs fastest</span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex flex-col items-end gap-1 shrink-0">
                {route.is_recommended && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/40">
                    <ShieldCheck className="w-3 h-3" /> Optimal
                  </span>
                )}
                <span
                  className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                    RISK_BADGE[s.max_risk_level] || RISK_BADGE.Low
                  }`}
                >
                  Peak: {s.max_risk_level}
                </span>
              </div>
            </div>

            {route.recommendation_reason && (
              <p className="text-[11px] text-slate-300/90 bg-white/[0.03] border border-white/5 rounded-lg px-2.5 py-1.5 mb-2.5 leading-relaxed">
                {route.recommendation_reason}
              </p>
            )}

            <div className="grid grid-cols-3 gap-1.5 bg-slate-950/75 border border-white/5 rounded-xl p-2 mb-2.5 text-center tabular-nums">
              <div>
                <div className="text-[9px] uppercase tracking-wider text-slate-500 flex items-center justify-center gap-1">
                  <Clock className="w-2.5 h-2.5 text-sky-400" /> Drive Time
                </div>
                <div className="text-xs font-mono font-semibold text-white mt-0.5">
                  {formatDuration(route.duration_seconds)}
                </div>
              </div>
              <div className="border-x border-white/5">
                <div className="text-[9px] uppercase tracking-wider text-slate-500 flex items-center justify-center gap-1">
                  <RouteIcon className="w-2.5 h-2.5 text-sky-400" /> Distance
                </div>
                <div className="text-xs font-mono font-semibold text-white mt-0.5">
                  {route.distance_miles} mi
                </div>
              </div>
              <div>
                <div className="text-[9px] uppercase tracking-wider text-slate-500">
                  Mean Risk
                </div>
                <div className="text-xs font-mono font-semibold text-white mt-0.5">
                  {s.avg_risk.toFixed(2)}
                  <span className="text-slate-500 text-[10px]">/5</span>
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="w-full h-2 rounded-full overflow-hidden flex bg-slate-950 p-[1px] border border-white/10">
                <div style={{ width: `${(s.low_miles / total) * 100}%` }} className="bg-emerald-400 first:rounded-l-full last:rounded-r-full" />
                <div style={{ width: `${(s.moderate_miles / total) * 100}%` }} className="bg-yellow-400 first:rounded-l-full last:rounded-r-full" />
                <div style={{ width: `${(s.high_miles / total) * 100}%` }} className="bg-orange-500 first:rounded-l-full last:rounded-r-full" />
                <div style={{ width: `${(s.severe_miles / total) * 100}%` }} className="bg-red-500 first:rounded-l-full last:rounded-r-full" />
                <div style={{ width: `${(s.no_travel_miles / total) * 100}%` }} className="bg-fuchsia-500 first:rounded-l-full last:rounded-r-full" />
              </div>

              <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 tabular-nums">
                <span>Low: <b className="text-emerald-400">{s.low_miles}m</b></span>
                <span>Mod: <b className="text-yellow-300">{s.moderate_miles}m</b></span>
                <span>High: <b className="text-orange-400">{s.high_miles}m</b></span>
                <span>Sev: <b className="text-red-400">{s.severe_miles}m</b></span>
              </div>
            </div>

            {escalatedCount > 0 && (
              <div className="mt-2 flex items-center gap-1.5 text-[10px] text-amber-200 bg-amber-500/10 border border-amber-400/25 rounded-lg px-2 py-1">
                <Scale className="w-3 h-3 text-amber-400 shrink-0" />
                <span>{escalatedCount} checkpoint(s) escalated by payload weight</span>
              </div>
            )}

            {s.has_no_travel && (
              <div className="mt-2 flex items-center gap-1.5 text-[10px] font-medium text-fuchsia-200 bg-fuchsia-950/60 border border-fuchsia-500/50 rounded-lg px-2 py-1">
                <AlertTriangle className="w-3.5 h-3.5 text-fuchsia-400 shrink-0" />
                <span>No-Travel wind/storm threshold exceeded ({s.no_travel_miles} mi)</span>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}