import { useEffect, useMemo, useRef, useState } from "react";
import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { Play, Pause, Flame, Eye, EyeOff, Wind, CloudRain } from "lucide-react";
import type { AnalyzeResponse } from "../types";

interface Props {
  data: AnalyzeResponse | null;
  selectedRouteId: string;
  onSelectRoute: (id: string) => void;
  drawerOpen?: boolean;
}

const RISK_COLORS: Record<number, string> = {
  1: "#10b981",
  2: "#facc15",
  3: "#f97316",
  4: "#ef4444",
  5: "#d946ef",
};

const RISK_NAMES: Record<number, string> = {
  1: "Low",
  2: "Moderate",
  3: "High",
  4: "Severe",
  5: "No Travel",
};

const HEATMAP_BASE_WEIGHT: Record<number, number> = {
  1: 0.24,
  2: 0.48,
  3: 0.70,
  4: 0.87,
  5: 0.98,
};

export function MapView({ data, selectedRouteId, onSelectRoute, drawerOpen = true }: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const [mapReady, setMapReady] = useState(false);

  const [forecastHour, setForecastHour] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [showHeatmap, setShowHeatmap] = useState(true);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: {
        version: 8,
        sources: {
          "esri-dark-base": {
            type: "raster",
            tiles: [
              "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}",
            ],
            tileSize: 256,
            attribution: "&copy; Esri, HERE, Garmin, OpenStreetMap contributors",
          },
          "esri-dark-labels": {
            type: "raster",
            tiles: [
              "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}",
            ],
            tileSize: 256,
          },
        },
        layers: [
          { id: "esri-dark-base-layer", type: "raster", source: "esri-dark-base" },
          { id: "esri-dark-labels-layer", type: "raster", source: "esri-dark-labels" },
        ],
      },
      center: [-94.5, 39.5],
      zoom: 4,
    });

    map.addControl(new maplibregl.NavigationControl(), "top-right");

    map.on("load", () => {
      map.addSource("heatmap-src", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });
      map.addSource("routes-src", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });
      map.addSource("checkpoints-src", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });
      map.addSource("endpoints-src", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });

      map.addLayer({
        id: "weather-heatmap",
        type: "heatmap",
        source: "heatmap-src",
        paint: {
          "heatmap-weight": ["get", "weight"],
          "heatmap-intensity": ["interpolate", ["linear"], ["zoom"], 2, 1.35, 5, 1.65, 8, 2.1],
          "heatmap-radius": ["interpolate", ["linear"], ["zoom"], 2, 38, 5, 56, 8, 84],
          "heatmap-opacity": 0.85,
          "heatmap-color": [
            "interpolate",
            ["linear"],
            ["heatmap-density"],
            0, "rgba(0,0,0,0)",
            0.12, "rgba(16,185,129,0.45)",
            0.28, "rgba(16,185,129,0.78)",
            0.46, "rgba(250,204,21,0.88)",
            0.66, "rgba(249,115,22,0.93)",
            0.83, "rgba(239,68,68,0.96)",
            0.96, "rgba(217,70,239,0.99)",
          ],
        },
      });

      map.addLayer({
        id: "weather-heatmap-aura",
        type: "circle",
        source: "heatmap-src",
        paint: {
          "circle-radius": ["interpolate", ["linear"], ["zoom"], 2, 15, 5, 25, 8, 38],
          "circle-color": ["get", "color"],
          "circle-blur": 0.72,
          "circle-opacity": 0.58,
        },
      });

      map.addLayer({
        id: "routes-alt",
        type: "line",
        source: "routes-src",
        filter: ["==", ["get", "selected"], false],
        layout: { "line-join": "round", "line-cap": "round" },
        paint: {
          "line-color": "#94a3b8",
          "line-width": 3.5,
          "line-opacity": 0.55,
          "line-dasharray": [2, 1.5],
        },
      });

      map.addLayer({
        id: "route-selected-glow",
        type: "line",
        source: "routes-src",
        filter: ["==", ["get", "selected"], true],
        layout: { "line-join": "round", "line-cap": "round" },
        paint: {
          "line-color": "#38bdf8",
          "line-width": 11,
          "line-opacity": 0.3,
        },
      });

      map.addLayer({
        id: "route-selected",
        type: "line",
        source: "routes-src",
        filter: ["==", ["get", "selected"], true],
        layout: { "line-join": "round", "line-cap": "round" },
        paint: {
          "line-color": "#38bdf8",
          "line-width": 4.5,
          "line-opacity": 0.96,
        },
      });

      map.addLayer({
        id: "checkpoints-circle",
        type: "circle",
        source: "checkpoints-src",
        paint: {
          "circle-radius": ["case", ["get", "selected"], 6.5, 4],
          "circle-color": ["get", "color"],
          "circle-stroke-color": "#060911",
          "circle-stroke-width": 1.8,
          "circle-opacity": ["case", ["get", "selected"], 1, 0.42],
        },
      });

      map.addLayer({
        id: "endpoints-circle",
        type: "circle",
        source: "endpoints-src",
        paint: {
          "circle-radius": 9,
          "circle-color": ["get", "color"],
          "circle-stroke-color": "#ffffff",
          "circle-stroke-width": 2.5,
        },
      });

      map.on("click", "routes-alt", (e) => {
        const rid = e.features?.[0]?.properties?.id;
        if (rid) onSelectRoute(rid);
      });

      map.on("click", "checkpoints-circle", (e) => {
        const feat = e.features?.[0];
        if (!feat || feat.geometry.type !== "Point") return;
        const p = feat.properties!;
        const coords = feat.geometry.coordinates as [number, number];
        const etaLocal = new Date(p.eta_utc).toLocaleString([], {
          month: "short",
          day: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        });

        const html = `
          <div style="min-width:225px;font-size:12px;line-height:1.45;">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
              <strong style="font-family:monospace;font-size:13px;">MILE ${p.mile}</strong>
              <span style="padding:2px 8px;border-radius:99px;background:${p.color};color:#060911;font-weight:800;font-size:10px;text-transform:uppercase;">
                ${p.risk_level}
              </span>
            </div>
            <div style="color:#94a3b8;font-size:11px;margin-bottom:8px;">ETA: <strong style="color:#f8fafc">${etaLocal}</strong></div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:5px;background:rgba(30,41,59,0.7);border:1px solid rgba(255,255,255,0.08);padding:7px;border-radius:8px;margin-bottom:7px;font-family:monospace;font-size:11px;">
              <div>Wind: <b>${p.wind} mph</b></div>
              <div>Temp: <b>${p.temp}&deg;F</b></div>
              <div>Rain: <b>${p.rain} in/h</b></div>
              <div>Snow: <b>${p.snow} in/h</b></div>
            </div>
            ${
              p.load_escalated === true || p.load_escalated === "true"
                ? `<div style="color:#fbbf24;font-weight:600;font-size:11px;margin-bottom:4px;">&#9888; Escalated due to payload weight</div>`
                : ""
            }
            <div style="color:#cbd5e1;font-size:11px;">${p.reason}</div>
          </div>
        `;
        new maplibregl.Popup({ offset: 10 }).setLngLat(coords).setHTML(html).addTo(map);
      });

      map.on("mouseenter", "checkpoints-circle", () => (map.getCanvas().style.cursor = "pointer"));
      map.on("mouseleave", "checkpoints-circle", () => (map.getCanvas().style.cursor = ""));
      map.on("mouseenter", "routes-alt", () => (map.getCanvas().style.cursor = "pointer"));
      map.on("mouseleave", "routes-alt", () => (map.getCanvas().style.cursor = ""));

      setMapReady(true);
    });

    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, [onSelectRoute]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !data) return;

    const routeFeatures = data.routes.map((r) => ({
      type: "Feature" as const,
      properties: { id: r.id, selected: r.id === selectedRouteId },
      geometry: r.geometry,
    }));

    const cpFeatures = data.routes.flatMap((r) =>
      r.checkpoints.map((cp) => ({
        type: "Feature" as const,
        properties: {
          selected: r.id === selectedRouteId,
          mile: cp.distance_from_start_miles,
          eta_utc: cp.eta_utc,
          risk_level: cp.risk_level,
          color: RISK_COLORS[cp.risk_score] || "#10b981",
          wind: cp.weather.wind_mph,
          rain: cp.weather.rain_in_hr,
          snow: cp.weather.snow_in_hr,
          temp: cp.weather.temp_f,
          load_escalated: cp.load_escalated,
          reason: cp.reasons.join(" | "),
        },
        geometry: {
          type: "Point" as const,
          coordinates: [cp.lon, cp.lat],
        },
      }))
    );

    const endpointFeatures = [
      {
        type: "Feature" as const,
        properties: { color: "#0ea5e9" },
        geometry: { type: "Point" as const, coordinates: [data.origin.lon, data.origin.lat] },
      },
      {
        type: "Feature" as const,
        properties: { color: "#f43f5e" },
        geometry: { type: "Point" as const, coordinates: [data.destination.lon, data.destination.lat] },
      },
    ];

    (map.getSource("routes-src") as maplibregl.GeoJSONSource)?.setData({
      type: "FeatureCollection",
      features: routeFeatures,
    });
    (map.getSource("checkpoints-src") as maplibregl.GeoJSONSource)?.setData({
      type: "FeatureCollection",
      features: cpFeatures,
    });
    (map.getSource("endpoints-src") as maplibregl.GeoJSONSource)?.setData({
      type: "FeatureCollection",
      features: endpointFeatures,
    });
  }, [data, selectedRouteId, mapReady]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !data) return;

    const bounds = new maplibregl.LngLatBounds();
    data.routes.forEach((r) =>
      r.geometry.coordinates.forEach(([lon, lat]) => bounds.extend([lon, lat]))
    );
    map.fitBounds(bounds, {
      padding: {
        top: 90,
        bottom: 135,
        left: drawerOpen && window.innerWidth >= 768 ? 445 : 65,
        right: 65,
      },
      duration: 900,
    });
    setForecastHour(0);
    setIsPlaying(false);
  }, [data, mapReady, drawerOpen]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !data) return;

    const vis = showHeatmap ? "visible" : "none";
    map.setLayoutProperty("weather-heatmap", "visibility", vis);
    map.setLayoutProperty("weather-heatmap-aura", "visibility", vis);

    const frame = data.heatmap.frames[forecastHour] || [];
    const features = data.heatmap.points.map(([lat, lon], idx) => {
      const cell = frame[idx] || { s: 1, w: 0, p: 0 };
      const base = HEATMAP_BASE_WEIGHT[cell.s] ?? 0.24;
      const subBoost = Math.min(0.11, (cell.w / 60) * 0.08 + cell.p * 0.15);
      const normalizedWeight = Math.min(1, base + subBoost);
      return {
        type: "Feature" as const,
        properties: {
          weight: normalizedWeight,
          color: RISK_COLORS[cell.s] || "#10b981",
        },
        geometry: { type: "Point" as const, coordinates: [lon, lat] },
      };
    });

    (map.getSource("heatmap-src") as maplibregl.GeoJSONSource)?.setData({
      type: "FeatureCollection",
      features,
    });
  }, [data, forecastHour, showHeatmap, mapReady]);

  useEffect(() => {
    if (!isPlaying) return;
    const id = setInterval(() => {
      setForecastHour((h) => (h >= 48 ? 0 : h + 1));
    }, 300);
    return () => clearInterval(id);
  }, [isPlaying]);

  const timelinePeaks = useMemo(() => {
    if (!data?.heatmap.frames) return [];
    return data.heatmap.frames.slice(0, 49).map((frame) => {
      let maxS = 1;
      for (const c of frame) {
        if (c.s > maxS) maxS = c.s;
      }
      return maxS;
    });
  }, [data]);

  const frameStats = useMemo(() => {
    const frame = data?.heatmap.frames[forecastHour] || [];
    if (!frame.length) return { peakWind: 0, peakPrecip: 0, peakRisk: 1 };
    let peakWind = 0;
    let peakPrecip = 0;
    let peakRisk = 1;
    for (const c of frame) {
      if (c.w > peakWind) peakWind = c.w;
      if (c.p > peakPrecip) peakPrecip = c.p;
      if (c.s > peakRisk) peakRisk = c.s;
    }
    return { peakWind, peakPrecip, peakRisk };
  }, [data, forecastHour]);

  const currentTimestamp = data?.heatmap.hours[forecastHour]
    ? new Date(data.heatmap.hours[forecastHour]).toLocaleString([], {
        weekday: "short",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "-";

  const hudLeftOffset = drawerOpen ? "md:left-[428px]" : "md:left-16";

  return (
    <div className="relative w-full h-full">
      <div ref={containerRef} className="w-full h-full" />

      <div
        className={`absolute top-16 md:top-[66px] left-3 ${hudLeftOffset} z-10 transition-all duration-300 bg-[#0a0f1c]/85 backdrop-blur-xl border border-white/10 rounded-xl px-3 py-2 text-[11px] shadow-xl`}
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Hazard Scale
          </span>
          {[
            ["Low", "#10b981"],
            ["Moderate", "#facc15"],
            ["High", "#f97316"],
            ["Severe", "#ef4444"],
            ["No Travel", "#d946ef"],
          ].map(([label, color]) => (
            <span key={label} className="flex items-center gap-1.5 text-slate-200 font-medium">
              <span
                className="w-2 h-2 rounded-full"
                style={{ backgroundColor: color, boxShadow: `0 0 8px ${color}` }}
              />
              {label}
            </span>
          ))}
        </div>
      </div>

      {!data && (
        <div
          className={`pointer-events-none absolute inset-0 ${
            drawerOpen ? "md:pl-[412px]" : ""
          } flex items-center justify-center p-4 transition-all duration-300`}
        >
          <div className="bg-[#0a0f1c]/85 backdrop-blur-xl border border-white/15 rounded-2xl px-6 py-5 text-center max-w-md shadow-[0_24px_60px_rgba(0,0,0,0.75)]">
            <div className="inline-flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-widest text-sky-300 bg-sky-500/15 border border-sky-400/30 px-2.5 py-0.5 rounded-full mb-2">
              Spatio-Temporal Fleet Telemetry
            </div>
            <div className="text-base font-bold text-white mb-1.5">
              Ready to Optimize Corridor Safety
            </div>
            <div className="text-xs text-slate-400 leading-relaxed">
              Configure origin, destination, departure window, and payload weight in the dispatch console, then click{" "}
              <strong className="text-sky-300">Optimize Safe Corridor</strong>.
            </div>
          </div>
        </div>
      )}

      {data && (
        <div
          className={`absolute bottom-4 left-3 right-3 ${hudLeftOffset} md:right-6 z-10 transition-all duration-300 flex justify-center pointer-events-none`}
        >
          <div className="pointer-events-auto w-full max-w-2xl bg-[#0a0f1c]/90 backdrop-blur-xl border border-white/15 rounded-2xl px-4 py-3 shadow-[0_20px_50px_rgba(0,0,0,0.8)]">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                <Flame className="w-4 h-4 text-orange-400" />
                <span>48h Corridor Weather Radar</span>
                <span className="px-2 py-0.5 rounded-md bg-sky-500/20 border border-sky-400/30 text-sky-300 font-mono text-[11px]">
                  +{forecastHour}h
                </span>
                <span className="text-slate-400 font-mono text-[11px] hidden sm:inline">
                  {currentTimestamp}
                </span>
              </div>

              <div className="flex items-center gap-2 text-[11px] font-mono text-slate-200 tabular-nums">
                <span className="flex items-center gap-1 bg-white/5 px-2 py-0.5 rounded-md border border-white/5">
                  <Wind className="w-3.5 h-3.5 text-sky-400" />
                  {frameStats.peakWind} mph
                </span>
                <span className="flex items-center gap-1 bg-white/5 px-2 py-0.5 rounded-md border border-white/5">
                  <CloudRain className="w-3.5 h-3.5 text-cyan-400" />
                  {frameStats.peakPrecip} in/h
                </span>
                <span
                  className="px-2 py-0.5 rounded-full text-[10px] font-sans font-extrabold uppercase text-slate-950"
                  style={{ backgroundColor: RISK_COLORS[frameStats.peakRisk] }}
                >
                  {RISK_NAMES[frameStats.peakRisk]}
                </span>
                <button
                  onClick={() => setIsPlaying((p) => !p)}
                  className="p-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 text-sky-300 border border-sky-400/40 transition"
                  title={isPlaying ? "Pause forecast timeline" : "Play 48h forecast"}
                >
                  {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                </button>
                <button
                  onClick={() => setShowHeatmap((v) => !v)}
                  title={showHeatmap ? "Hide heatmap overlay" : "Show heatmap overlay"}
                  className="p-1.5 rounded-lg bg-slate-800/90 hover:bg-slate-700 text-slate-200 border border-white/10 transition"
                >
                  {showHeatmap ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>

            {timelinePeaks.length > 0 && (
              <div className="grid grid-cols-49 gap-[2px] h-2 mb-1.5 px-0.5" style={{ gridTemplateColumns: `repeat(${timelinePeaks.length}, minmax(0, 1fr))` }}>
                {timelinePeaks.map((riskScore, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setForecastHour(idx)}
                    title={`+${idx}h: Peak ${RISK_NAMES[riskScore]}`}
                    style={{ backgroundColor: RISK_COLORS[riskScore] || "#10b981" }}
                    className={`rounded-xs transition-all ${
                      idx === forecastHour
                        ? "opacity-100 scale-y-125 ring-1 ring-white"
                        : "opacity-45 hover:opacity-85"
                    }`}
                  />
                ))}
              </div>
            )}

            <input
              type="range"
              min={0}
              max={48}
              value={forecastHour}
              onChange={(e) => setForecastHour(Number(e.target.value))}
              className="w-full telemetry-slider"
            />
            <div className="flex justify-between text-[10px] text-slate-400 mt-1 font-mono">
              <span>0h (Departure)</span>
              <span>+12h</span>
              <span>+24h</span>
              <span>+36h</span>
              <span>+48h</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}