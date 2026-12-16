import { ShieldCheck, AlertTriangle, Clock, Route as RouteIcon } from "lucide-react";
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
  Low: "bg-emerald-500/20 text-emerald-300 border-emerald-500/40",
  Moderate: "bg-yellow-500/20 text-yellow-300 border-yellow-500/40",
  High: "bg-orange-500/20 text-orange-300 border-orange-500/40",
  Severe: "bg-red-500/20 text-red-300 border-red-500/40",
  "No Travel": "bg-fuchsia-900/50 text-fuchsia-200 border-fuchsia-500",
};

export function RouteCards({ routes, selectedRouteId, onSelect }: Props) {
  return (
    <div className="space-y-2.5">
      {routes.map((route) => {
        const active = route.id === selectedRouteId;
        const s = route.summary;
        const total = Math.max(route.distance_miles, 1);

        return (
          <div
            key={route.id}
            onClick={() => onSelect(route.id)}
            className={`cursor-pointer rounded-xl p-3.5 border transition ${
              active
                ? "bg-slate-800/90 border-sky-400 ring-1 ring-sky-400/50"
                : "bg-slate-900/70 border-slate-800 hover:border-slate-600"
            }`}
          >
            <div className="flex items-center justify-between mb-1.5">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-sm text-white">{route.name}</span>
                {route.is_recommended && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                    <ShieldCheck className="w-3 h-3" /> Recommended
                  </span>
                )}
              </div>
              <span
                className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                  RISK_BADGE[s.max_risk_level] || RISK_BADGE.Low
                }`}
              >
                Peak: {s.max_risk_level}
              </span>
            </div>

            {route.recommendation_reason && (
              <p className="text-[11px] text-slate-300 mb-2 leading-relaxed">
                {route.recommendation_reason}
              </p>
            )}

            <div className="flex items-center gap-4 text-xs text-slate-300 mb-2.5">
              <span className="flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-sky-400" />
                {formatDuration(route.duration_seconds)}
              </span>
              <span className="flex items-center gap-1">
                <RouteIcon className="w-3.5 h-3.5 text-sky-400" />
                {route.distance_miles} mi
              </span>
              <span className="ml-auto text-slate-400">
                Avg Risk: <strong className="text-white">{s.avg_risk}</strong>/5
              </span>
            </div>

            <div className="w-full h-2 rounded-full overflow-hidden flex bg-slate-800 mb-2">
              <div style={{ width: `${(s.low_miles / total) * 100}%` }} className="bg-emerald-500" />
              <div style={{ width: `${(s.moderate_miles / total) * 100}%` }} className="bg-yellow-400" />
              <div style={{ width: `${(s.high_miles / total) * 100}%` }} className="bg-orange-500" />
              <div style={{ width: `${(s.severe_miles / total) * 100}%` }} className="bg-red-500" />
              <div style={{ width: `${(s.no_travel_miles / total) * 100}%` }} className="bg-fuchsia-600" />
            </div>

            <div className="grid grid-cols-3 gap-1 text-[10px] text-slate-400">
              <span>Severe: <b className="text-red-400">{s.severe_miles} mi</b></span>
              <span>High: <b className="text-orange-400">{s.high_miles} mi</b></span>
              <span>No Travel: <b className="text-fuchsia-400">{s.no_travel_miles} mi</b></span>
            </div>

            {s.has_no_travel && (
              <div className="mt-2 flex items-center gap-1.5 text-[11px] text-fuchsia-300 bg-fuchsia-950/50 border border-fuchsia-700/50 rounded-md px-2 py-1">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                Hazardous No-Travel zone detected along route.
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}