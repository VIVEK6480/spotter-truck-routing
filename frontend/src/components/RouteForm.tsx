import { useState, useEffect, type FormEvent } from "react";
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

  useEffect(() => {
    setText(typeof value === "string" ? value : value.label);
  }, [value]);

  useEffect(() => {
    const selectedLabel = typeof value === "string" ? "" : value.label;
    if (text.trim().length < 2 || text === selectedLabel) {
      setOptions([]);
      return;
    }
    const timer = setTimeout(async () => {
      const res = await searchPlaces(text);
      setOptions(res);
      setOpen(res.length > 0);
    }, 280);
    return () => clearTimeout(timer);
  }, [text, value]);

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
          onFocus={() => options.length > 0 && setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 180)}
          placeholder={`Search ${label.toLowerCase()}...`}
          className="w-full bg-slate-950/80 border border-white/10 rounded-xl pl-8 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-sky-400/70 focus:ring-2 focus:ring-sky-500/20 transition"
        />
      </div>
      {open && options.length > 0 && (
        <div className="absolute z-40 mt-1.5 w-full bg-[#0c1324]/95 backdrop-blur-xl border border-white/15 rounded-xl shadow-2xl max-h-48 overflow-y-auto divide-y divide-white/5">
          {options.map((opt, idx) => (
            <button
              type="button"
              key={`${opt.lat}-${opt.lon}-${idx}`}
              onMouseDown={() => {
                onChange(opt);
                setText(opt.label);
                setOpen(false);
              }}
              className="w-full text-left px-3 py-2 text-xs text-slate-200 hover:bg-sky-500/15 hover:text-white flex items-center justify-between gap-2 transition"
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