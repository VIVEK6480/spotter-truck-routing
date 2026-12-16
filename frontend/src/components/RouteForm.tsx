import { useState, useEffect, useRef, type FormEvent, type KeyboardEvent } from "react";
import {
  MapPin,
  Truck,
  Clock,
  Compass,
  Loader2,
  ArrowUpDown,
  ShieldAlert,
} from "lucide-react";
import type { GeoPoint, LocationInput } from "../types";
import { searchPlaces } from "../api";

interface Props {
  loading: boolean;
  onSubmit: (params: {
    origin: LocationInput;
    destination: LocationInput;
    departure_time: string;
    load_weight: number;
    interval_miles: number;
  }) => void;
}

interface PhotonFeature {
  properties?: {
    name?: string;
    city?: string;
    state?: string;
    country?: string;
  };
  geometry?: {
    coordinates?: number[];
  };
}

const PRESETS = [
  {
    name: "Denver → Chicago",
    origin: { label: "Denver, Colorado, US", lat: 39.7392, lon: -104.9903 },
    destination: { label: "Chicago, Illinois, US", lat: 41.8781, lon: -87.6298 },
  },
  {
    name: "Denver → Salt Lake",
    origin: { label: "Denver, Colorado, US", lat: 39.7392, lon: -104.9903 },
    destination: { label: "Salt Lake City, Utah, US", lat: 40.7608, lon: -111.891 },
  },
  {
    name: "Seattle → Salt Lake",
    origin: { label: "Seattle, Washington, US", lat: 47.6062, lon: -122.3321 },
    destination: { label: "Salt Lake City, Utah, US", lat: 40.7608, lon: -111.891 },
  },
  {
    name: "Dallas → Atlanta",
    origin: { label: "Dallas, Texas, US", lat: 32.7767, lon: -96.797 },
    destination: { label: "Atlanta, Georgia, US", lat: 33.749, lon: -84.388 },
  },
];

// Instant 0ms freight corridor hubs for immediate first-keystroke response
const INSTANT_HUBS: GeoPoint[] = [
  { label: "Atlanta, Georgia, US", lat: 33.749, lon: -84.388 },
  { label: "Austin, Texas, US", lat: 30.2672, lon: -97.7431 },
  { label: "Billings, Montana, US", lat: 45.7833, lon: -108.5007 },
  { label: "Boise, Idaho, US", lat: 43.615, lon: -116.2023 },
  { label: "Boston, Massachusetts, US", lat: 42.3601, lon: -71.0589 },
  { label: "Bozeman, Montana, US", lat: 45.677, lon: -111.0429 },
  { label: "Buffalo, New York, US", lat: 42.8864, lon: -78.8784 },
  { label: "Calgary, Alberta, Canada", lat: 51.0447, lon: -114.0719 },
  { label: "Charlotte, North Carolina, US", lat: 35.2271, lon: -80.8431 },
  { label: "Cheyenne, Wyoming, US", lat: 41.14, lon: -104.8202 },
  { label: "Chicago, Illinois, US", lat: 41.8781, lon: -87.6298 },
  { label: "Cincinnati, Ohio, US", lat: 39.1031, lon: -84.512 },
  { label: "Cleveland, Ohio, US", lat: 41.4993, lon: -81.6944 },
  { label: "Columbus, Ohio, US", lat: 39.9612, lon: -82.9988 },
  { label: "Dallas, Texas, US", lat: 32.7767, lon: -96.797 },
  { label: "Denver, Colorado, US", lat: 39.7392, lon: -104.9903 },
  { label: "Des Moines, Iowa, US", lat: 41.5868, lon: -93.625 },
  { label: "Detroit, Michigan, US", lat: 42.3314, lon: -83.0458 },
  { label: "Edinburgh, Scotland, United Kingdom", lat: 55.9533, lon: -3.1883 },
  { label: "El Paso, Texas, US", lat: 31.7619, lon: -106.485 },
  { label: "Fargo, North Dakota, US", lat: 46.8772, lon: -96.7898 },
  { label: "Glasgow, Scotland, United Kingdom", lat: 55.8642, lon: -4.2518 },
  { label: "Houston, Texas, US", lat: 29.7604, lon: -95.3698 },
  { label: "Indianapolis, Indiana, US", lat: 39.7684, lon: -86.1581 },
  { label: "Inverness, Scotland, United Kingdom", lat: 57.4778, lon: -4.2247 },
  { label: "Jacksonville, Florida, US", lat: 30.3322, lon: -81.6557 },
  { label: "Kansas City, Missouri, US", lat: 39.0997, lon: -94.5786 },
  { label: "Las Vegas, Nevada, US", lat: 36.1699, lon: -115.1398 },
  { label: "Los Angeles, California, US", lat: 34.0522, lon: -118.2437 },
  { label: "Louisville, Kentucky, US", lat: 38.2527, lon: -85.7585 },
  { label: "Memphis, Tennessee, US", lat: 35.1495, lon: -90.049 },
  { label: "Miami, Florida, US", lat: 25.7617, lon: -80.1918 },
  { label: "Milwaukee, Wisconsin, US", lat: 43.0389, lon: -87.9065 },
  { label: "Minneapolis, Minnesota, US", lat: 44.9778, lon: -93.265 },
  { label: "Missoula, Montana, US", lat: 46.8721, lon: -113.994 },
  { label: "Montreal, Quebec, Canada", lat: 45.5017, lon: -73.5673 },
  { label: "Nashville, Tennessee, US", lat: 36.1627, lon: -86.7816 },
  { label: "New Orleans, Louisiana, US", lat: 29.9511, lon: -90.0715 },
  { label: "New York, New York, US", lat: 40.7128, lon: -74.006 },
  { label: "Oklahoma City, Oklahoma, US", lat: 35.4676, lon: -97.5164 },
  { label: "Omaha, Nebraska, US", lat: 41.2565, lon: -95.9345 },
  { label: "Philadelphia, Pennsylvania, US", lat: 39.9526, lon: -75.1652 },
  { label: "Phoenix, Arizona, US", lat: 33.4484, lon: -112.074 },
  { label: "Pittsburgh, Pennsylvania, US", lat: 40.4406, lon: -79.9959 },
  { label: "Portland, Oregon, US", lat: 45.5152, lon: -122.6784 },
  { label: "Reno, Nevada, US", lat: 39.5296, lon: -119.8138 },
  { label: "Sacramento, California, US", lat: 38.5816, lon: -121.4944 },
  { label: "Salt Lake City, Utah, US", lat: 40.7608, lon: -111.891 },
  { label: "San Antonio, Texas, US", lat: 29.4241, lon: -98.4936 },
  { label: "San Diego, California, US", lat: 32.7157, lon: -117.1611 },
  { label: "San Francisco, California, US", lat: 37.7749, lon: -122.4194 },
  { label: "Seattle, Washington, US", lat: 47.6062, lon: -122.3321 },
  { label: "St. Louis, Missouri, US", lat: 38.627, lon: -90.1994 },
  { label: "Tampa, Florida, US", lat: 27.9506, lon: -82.4572 },
  { label: "Toronto, Ontario, Canada", lat: 43.6532, lon: -79.3832 },
  { label: "Vancouver, British Columbia, Canada", lat: 49.2827, lon: -123.1207 },
];

const PLACE_CACHE = new Map<string, GeoPoint[]>();

function matchInstantHubs(query: string): GeoPoint[] {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return [];
  const startsWith: GeoPoint[] = [];
  const includes: GeoPoint[] = [];

  for (const hub of INSTANT_HUBS) {
    const lower = hub.label.toLowerCase();
    if (lower.startsWith(q)) {
      startsWith.push(hub);
    } else if (lower.includes(q)) {
      includes.push(hub);
    }
  }
  return [...startsWith, ...includes].slice(0, 5);
}

function mergePlaces(primary: GeoPoint[], secondary: GeoPoint[]): GeoPoint[] {
  const merged: GeoPoint[] = [...primary];
  for (const item of secondary) {
    const isDup = merged.some(
      (existing) =>
        existing.label.toLowerCase() === item.label.toLowerCase() ||
        (Math.abs(existing.lat - item.lat) < 0.08 && Math.abs(existing.lon - item.lon) < 0.08)
    );
    if (!isDup) {
      merged.push(item);
    }
    if (merged.length >= 6) break;
  }
  return merged;
}

async function fetchFastPlaces(query: string, signal: AbortSignal): Promise<GeoPoint[]> {
  const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(query)}&limit=6&lang=en`;
  const resp = await fetch(url, { signal });
  if (!resp.ok) throw new Error("Photon request failed");
  const json = (await resp.json()) as { features?: PhotonFeature[] };
  const results: GeoPoint[] = [];

  for (const feat of json.features || []) {
    const props = feat.properties || {};
    const coords = feat.geometry?.coordinates || [];
    if (coords.length < 2) continue;

    const rawParts = [props.name, props.city, props.state, props.country].filter(
      (p): p is string => Boolean(p)
    );
    const dedupedParts = Array.from(new Set(rawParts));
    const label = dedupedParts.join(", ");
    if (label) {
      results.push({
        label,
        lat: Number(coords[1]),
        lon: Number(coords[0]),
      });
    }
  }
  return results;
}

function PlaceInput({
  label,
  dotColor,
  value,
  onChange,
}: {
  label: string;
  dotColor: string;
  value: LocationInput;
  onChange: (p: LocationInput) => void;
}) {
  const displayLabel = typeof value === "string" ? value : value.label;
  const [text, setText] = useState(displayLabel);
  const [options, setOptions] = useState<GeoPoint[]>([]);
  const [open, setOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    setText(typeof value === "string" ? value : value.label);
  }, [value]);

  useEffect(() => {
    const selectedLabel = typeof value === "string" ? "" : value.label;
    const clean = text.trim();

    if (clean.length < 2 || clean === selectedLabel) {
      abortRef.current?.abort();
      setOptions([]);
      setSearching(false);
      setActiveIndex(-1);
      return;
    }

    const cacheKey = clean.toLowerCase();
    const cached = PLACE_CACHE.get(cacheKey);
    if (cached) {
      setOptions(cached);
      setOpen(cached.length > 0);
      setSearching(false);
      setActiveIndex(0);
      return;
    }

    // 1. Show instant local matches immediately (0ms)
    const instant = matchInstantHubs(clean);
    if (instant.length > 0) {
      setOptions(instant);
      setOpen(true);
      setActiveIndex(0);
    }

    // 2. Fetch live global results directly from Photon with fast 130ms debounce
    setSearching(true);
    const timer = setTimeout(async () => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const live = await fetchFastPlaces(clean, controller.signal);
        const combined = mergePlaces(instant, live);
        PLACE_CACHE.set(cacheKey, combined);
        setOptions(combined);
        setOpen(combined.length > 0);
        setActiveIndex(combined.length > 0 ? 0 : -1);
      } catch (err: unknown) {
        if ((err as { name?: string })?.name === "AbortError") return;
        try {
          const fallback = await searchPlaces(clean);
          const combined = mergePlaces(instant, fallback);
          if (combined.length > 0) {
            PLACE_CACHE.set(cacheKey, combined);
          }
          setOptions(combined);
          setOpen(combined.length > 0);
          setActiveIndex(combined.length > 0 ? 0 : -1);
        } catch {
          // Keep instant matches if network fails
        }
      } finally {
        if (!controller.signal.aborted) {
          setSearching(false);
        }
      }
    }, 130);

    return () => {
      clearTimeout(timer);
    };
  }, [text, value]);

  const selectOption = (opt: GeoPoint) => {
    abortRef.current?.abort();
    onChange(opt);
    setText(opt.label);
    setOpen(false);
    setSearching(false);
    setActiveIndex(-1);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (!open || options.length === 0) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % options.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? options.length - 1 : prev - 1));
    } else if (e.key === "Enter" && activeIndex >= 0 && activeIndex < options.length) {
      e.preventDefault();
      selectOption(options[activeIndex]);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  return (
    <div className="relative">
      <div className="flex items-center justify-between mb-1">
        <label className="text-[10px] font-semibold text-slate-400 uppercase tracking-widest flex items-center gap-1.5">
          <span className={`w-2 h-2 rounded-full ${dotColor}`} />
          {label}
        </label>
        {typeof value !== "string" && (
          <span className="text-[10px] font-mono text-slate-500">
            {value.lat.toFixed(2)}°, {value.lon.toFixed(2)}°
          </span>
        )}
      </div>
      <div className="relative group">
        <MapPin className="w-3.5 h-3.5 text-slate-400 group-focus-within:text-sky-400 absolute left-3 top-2.5 transition-colors" />
        <input
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            onChange(e.target.value);
          }}
          onKeyDown={handleKeyDown}
          onFocus={() => options.length > 0 && setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 180)}
          placeholder={`Search ${label.toLowerCase()}...`}
          autoComplete="off"
          className="w-full bg-slate-950/80 border border-white/10 rounded-xl pl-8 pr-8 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-sky-400/70 focus:ring-2 focus:ring-sky-500/20 transition"
        />
        {searching && (
          <Loader2 className="w-3.5 h-3.5 text-sky-400 animate-spin absolute right-2.5 top-2.5" />
        )}
      </div>
      {open && options.length > 0 && (
        <div className="absolute z-40 mt-1.5 w-full bg-[#0c1324]/95 backdrop-blur-xl border border-white/15 rounded-xl shadow-2xl max-h-52 overflow-y-auto divide-y divide-white/5">
          {options.map((opt, idx) => (
            <button
              type="button"
              key={`${opt.lat}-${opt.lon}-${idx}`}
              onMouseEnter={() => setActiveIndex(idx)}
              onMouseDown={() => selectOption(opt)}
              className={`w-full text-left px-3 py-2 text-xs flex items-center justify-between gap-2 transition ${
                idx === activeIndex
                  ? "bg-sky-500/20 text-white"
                  : "text-slate-200 hover:bg-sky-500/15 hover:text-white"
              }`}
            >
              <span className="truncate">{opt.label}</span>
              <span className="text-[10px] font-mono text-slate-500 shrink-0">
                {opt.lat.toFixed(1)}, {opt.lon.toFixed(1)}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function RouteForm({ loading, onSubmit }: Props) {
  const [origin, setOrigin] = useState<LocationInput>(PRESETS[0].origin);
  const [destination, setDestination] = useState<LocationInput>(PRESETS[0].destination);
  const [departure, setDeparture] = useState(() => {
    const now = new Date();
    now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
    return now.toISOString().slice(0, 16);
  });
  const [loadWeight, setLoadWeight] = useState<number>(35000);
  const [intervalMiles, setIntervalMiles] = useState<number>(25);

  const handleSwap = () => {
    setOrigin(destination);
    setDestination(origin);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onSubmit({
      origin,
      destination,
      departure_time: new Date(departure).toISOString(),
      load_weight: loadWeight,
      interval_miles: intervalMiles,
    });
  };

  const loadRuleHint =
    loadWeight > 40000
      ? "Heavy Load Active: 35+ mph wind escalates to Severe; 45+ mph -> No Travel"
      : loadWeight > 30000
      ? "Medium-Heavy Active: 45+ mph wind escalates to No Travel"
      : "Standard Load Thresholds Active";

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-3.5 bg-slate-900/55 p-3.5 rounded-2xl border border-white/10 shadow-inner"
    >
      <div>
        <div className="text-[10px] font-semibold uppercase tracking-widest text-slate-400 mb-1.5">
          Corridor Presets
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {PRESETS.map((p) => {
            const isSelected =
              typeof origin !== "string" &&
              typeof destination !== "string" &&
              origin.label === p.origin.label &&
              destination.label === p.destination.label;
            return (
              <button
                key={p.name}
                type="button"
                onClick={() => {
                  setOrigin(p.origin);
                  setDestination(p.destination);
                }}
                className={`text-[11px] font-medium px-2.5 py-1.5 rounded-lg border text-left truncate transition ${
                  isSelected
                    ? "bg-sky-500/20 border-sky-400/60 text-sky-200 shadow-[0_0_15px_rgba(56,189,248,0.18)]"
                    : "bg-slate-950/60 hover:bg-slate-800/80 text-slate-300 border-white/10"
                }`}
              >
                {p.name}
              </button>
            );
          })}
        </div>
      </div>

      <div className="relative space-y-2.5 bg-slate-950/45 p-3 rounded-xl border border-white/5">
        <PlaceInput
          label="Origin Terminal"
          dotColor="bg-sky-400 shadow-[0_0_8px_#38bdf8]"
          value={origin}
          onChange={setOrigin}
        />

        <div className="flex justify-end -my-1">
          <button
            type="button"
            onClick={handleSwap}
            title="Swap origin & destination"
            className="inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-md bg-slate-900 hover:bg-slate-800 text-slate-300 border border-white/10 transition"
          >
            <ArrowUpDown className="w-3 h-3 text-sky-400" />
            Swap
          </button>
        </div>

        <PlaceInput
          label="Destination Hub"
          dotColor="bg-rose-400 shadow-[0_0_8px_#fb7185]"
          value={destination}
          onChange={setDestination}
        />
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <div>
          <label className="text-[10px] font-semibold text-slate-400 uppercase tracking-widest mb-1 block">
            Departure (Local)
          </label>
          <div className="relative">
            <Clock className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
            <input
              type="datetime-local"
              value={departure}
              onChange={(e) => setDeparture(e.target.value)}
              className="w-full bg-slate-950/80 border border-white/10 rounded-xl pl-8 pr-2 py-2 text-[11px] font-mono text-white focus:outline-none focus:border-sky-400/70"
            />
          </div>
        </div>

        <div>
          <label className="text-[10px] font-semibold text-slate-400 uppercase tracking-widest mb-1 block">
            Payload (lb)
          </label>
          <div className="relative">
            <Truck className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
            <input
              type="number"
              min={0}
              max={80000}
              step={1000}
              value={loadWeight}
              onChange={(e) => setLoadWeight(Number(e.target.value))}
              className="w-full bg-slate-950/80 border border-white/10 rounded-xl pl-8 pr-2 py-2 text-xs font-mono text-white focus:outline-none focus:border-sky-400/70"
            />
          </div>
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="grid grid-cols-4 gap-1 bg-slate-950/80 p-1 rounded-xl border border-white/10">
          {[20000, 35000, 45000, 75000].map((w) => (
            <button
              key={w}
              type="button"
              onClick={() => setLoadWeight(w)}
              className={`py-1 rounded-lg text-[11px] font-mono font-semibold transition ${
                loadWeight === w
                  ? "bg-sky-500/25 text-sky-200 border border-sky-400/50 shadow-sm"
                  : "text-slate-400 hover:text-slate-200 border border-transparent"
              }`}
            >
              {w / 1000}k lb
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5 text-[10px] text-amber-300/90 bg-amber-500/10 border border-amber-400/20 rounded-lg px-2.5 py-1">
          <ShieldAlert className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          <span className="truncate">{loadRuleHint}</span>
        </div>
      </div>

      <div className="flex items-center justify-between text-xs pt-0.5">
        <span className="text-[11px] font-medium text-slate-400 flex items-center gap-1.5">
          <Compass className="w-3.5 h-3.5 text-sky-400" /> Checkpoint Spacing
        </span>
        <div className="flex gap-1 bg-slate-950/80 p-1 rounded-xl border border-white/10">
          {[10, 25, 50].map((mi) => (
            <button
              key={mi}
              type="button"
              onClick={() => setIntervalMiles(mi)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-semibold transition ${
                intervalMiles === mi
                  ? "bg-sky-400 text-slate-950 shadow-[0_0_12px_rgba(56,189,248,0.45)]"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              {mi} mi
            </button>
          ))}
        </div>
      </div>

      <button
        type="submit"
        disabled={loading}
        className="w-full py-2.5 rounded-xl font-semibold text-xs uppercase tracking-wider bg-gradient-to-r from-sky-400 via-cyan-300 to-sky-400 hover:brightness-110 text-slate-950 shadow-[0_8px_25px_rgba(56,189,248,0.35)] border-t border-white/50 flex items-center justify-center gap-2 transition active:scale-[0.99] disabled:opacity-60"
      >
        {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
        {loading ? "Computing ETA Weather & Risk..." : "Optimize Safe Corridor"}
      </button>
    </form>
  );
}