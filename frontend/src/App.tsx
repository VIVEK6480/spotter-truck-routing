import { useState, useCallback, useMemo } from "react";
import {
  Truck,
  AlertCircle,
  PanelLeftClose,
  PanelLeftOpen,
  Activity,
  Navigation,
  Scale,
} from "lucide-react";
import type { AnalyzeResponse, LocationInput } from "./types";
import { analyzeTrip } from "./api";
import { RouteForm } from "./components/RouteForm";
import { RouteCards } from "./components/RouteCards";
import { MapView } from "./components/MapView";

export default function App() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<AnalyzeResponse | null>(null);
  const [selectedRouteId, setSelectedRouteId] = useState<string>("");
  const [drawerOpen, setDrawerOpen] = useState<boolean>(true);

  const handleSelectRoute = useCallback((id: string) => {
    setSelectedRouteId(id);
  }, []);

  const handleAnalyze = async (params: {
    origin: LocationInput;
    destination: LocationInput;
    departure_time: string;
    load_weight: number;
    interval_miles: number;
  }) => {
    setLoading(true);
    setError(null);
    try {
      const result = await analyzeTrip(params);
      setData(result);
      setSelectedRouteId(result.recommended_route_id);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  };

  const activeRoute = useMemo(
    () => data?.routes.find((r) => r.id === selectedRouteId) || data?.routes[0],
    [data, selectedRouteId]
  );

  return (
    <div className="h-screen w-screen relative overflow-hidden bg-[#060911] flex flex-col md:block">
      {/* Top Floating Corridor Telemetry Bar */}
      <div
        className={`hidden md:flex fixed top-3.5 ${
          drawerOpen ? "left-[428px]" : "left-16"
        } right-14 z-20 transition-all duration-300 items-center justify-between gap-3 bg-[#0a0f1c]/85 backdrop-blur-xl border border-white/10 rounded-xl px-3.5 py-2 shadow-xl`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="inline-flex items-center gap-1.5 text-[10px] font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-300 border border-emerald-400/30 shrink-0">
            <Activity className="w-3 h-3 animate-pulse" />
            {data ? "Corridor Live" : "Telemetry Ready"}
          </span>

          {data ? (
            <div className="flex items-center gap-2 text-xs text-slate-200 truncate">
              <Navigation className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <span className="font-medium truncate">{data.origin.label.split(",")[0]}</span>
              <span className="text-slate-500">→</span>
              <span className="font-medium truncate">{data.destination.label.split(",")[0]}</span>
            </div>
          ) : (
            <span className="text-xs text-slate-400 truncate">
              Spotter Freight Weather &amp; Load-Risk Intelligence Engine
            </span>
          )}
        </div>

        {data && activeRoute && (
          <div className="flex items-center gap-3 text-[11px] font-mono text-slate-300 shrink-0 tabular-nums">
            <span>
              Selected: <strong className="text-sky-300">{activeRoute.name.split(" ")[1]}</strong>
            </span>
            <span className="text-slate-600">|</span>
            <span>{activeRoute.distance_miles} mi</span>
            <span className="text-slate-600">|</span>
            <span className="inline-flex items-center gap-1 text-amber-300">
              <Scale className="w-3 h-3" />
              {data.load_weight.toLocaleString()} lb
            </span>
          </div>
        )}
      </div>

      {/* Collapsed Drawer Re-Open Button (Desktop) */}
      {!drawerOpen && (
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          title="Open Dispatch Console"
          className="hidden md:flex fixed top-3.5 left-3.5 z-30 items-center justify-center w-10 h-10 rounded-xl bg-[#0a0f1c]/90 backdrop-blur-xl border border-white/15 text-sky-300 hover:bg-slate-800 shadow-2xl transition"
        >
          <PanelLeftOpen className="w-4 h-4" />
        </button>
      )}

      {/* Floating Glassmorphic Dispatch & Route Drawer */}
      <aside
        className={`${
          drawerOpen ? "md:translate-x-0 md:opacity-100" : "md:-translate-x-[430px] md:opacity-0 md:pointer-events-none"
        } w-full md:w-[404px] h-[48vh] md:h-auto md:fixed md:top-3.5 md:bottom-3.5 md:left-3.5 z-30 transition-all duration-300 flex flex-col bg-[#0a0f1c]/90 backdrop-blur-2xl border-b md:border border-white/12 md:rounded-2xl shadow-[0_24px_70px_rgba(0,0,0,0.85)] overflow-hidden shrink-0`}
      >
        <header className="flex items-center justify-between gap-2.5 px-4 py-3 border-b border-white/10 bg-white/[0.02] shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-gradient-to-br from-sky-500/25 to-cyan-400/10 border border-sky-400/35 shadow-[0_0_20px_rgba(56,189,248,0.2)]">
              <Truck className="w-4 h-4 text-sky-300" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-sm font-bold text-white tracking-tight">
                  Spotter Routing
                </h1>
                <span className="text-[9px] font-mono font-bold uppercase px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-400/25">
                  PRO HUD
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                ETA-aware forecast &amp; payload risk engine
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            title="Collapse console for full map"
            className="hidden md:flex p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white border border-white/10 transition"
          >
            <PanelLeftClose className="w-4 h-4" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
          <RouteForm loading={loading} onSubmit={handleAnalyze} />

          {error && (
            <div className="flex items-start gap-2 text-xs text-red-200 bg-red-950/60 border border-red-500/40 rounded-xl p-3">
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {data && (
            <div className="pb-2">
              <div className="flex items-center justify-between mb-2 px-0.5">
                <h2 className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                  Ranked Corridors ({data.routes.length})
                </h2>
                <span className="text-[10px] font-mono text-sky-300/80">
                  Click markers for ETA telemetry
                </span>
              </div>
              <RouteCards
                routes={data.routes}
                selectedRouteId={selectedRouteId}
                onSelect={handleSelectRoute}
              />
            </div>
          )}
        </div>
      </aside>

      {/* Full-Bleed Map Viewport */}
      <main className="flex-1 h-[52vh] md:h-full w-full relative">
        <MapView
          data={data}
          selectedRouteId={selectedRouteId}
          onSelectRoute={handleSelectRoute}
          drawerOpen={drawerOpen}
        />
      </main>
    </div>
  );
}