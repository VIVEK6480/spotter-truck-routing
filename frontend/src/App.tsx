import { useState, useCallback } from "react";
import { Truck, AlertCircle } from "lucide-react";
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

  return (
    <div className="h-screen w-screen flex flex-col md:flex-row overflow-hidden bg-[#090d16]">
      <aside className="w-full md:w-[410px] shrink-0 h-[48vh] md:h-full overflow-y-auto border-b md:border-b-0 md:border-r border-slate-800 p-4 space-y-4">
        <header className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-sky-500/15 border border-sky-500/30">
            <Truck className="w-5 h-5 text-sky-400" />
          </div>
          <div>
            <h1 className="text-base font-bold text-white tracking-tight">
              Spotter Weather Routing
            </h1>
            <p className="text-[11px] text-slate-400">
              ETA-aware forecast &amp; load-risk route optimizer
            </p>
          </div>
        </header>

        <RouteForm loading={loading} onSubmit={handleAnalyze} />

        {error && (
          <div className="flex items-start gap-2 text-xs text-red-300 bg-red-950/50 border border-red-800 rounded-lg p-3">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {data && (
          <div>
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Ranked Route Options ({data.routes.length})
              </h2>
              <span className="text-[11px] text-slate-500">Click checkpoints on map</span>
            </div>
            <RouteCards
              routes={data.routes}
              selectedRouteId={selectedRouteId}
              onSelect={handleSelectRoute}
            />
          </div>
        )}
      </aside>

      <main className="flex-1 h-[52vh] md:h-full relative">
        <MapView
          data={data}
          selectedRouteId={selectedRouteId}
          onSelectRoute={handleSelectRoute}
        />
      </main>
    </div>
  );
}