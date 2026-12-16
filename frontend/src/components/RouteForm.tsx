import { useState, useEffect, type FormEvent } from "react";
import { MapPin, Truck, Clock, Compass, Loader2 } from "lucide-react";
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
    name: "Denver -> Chicago",
    origin: { label: "Denver, Colorado, US", lat: 39.7392, lon: -104.9903 },
    destination: { label: "Chicago, Illinois, US", lat: 41.8781, lon: -87.6298 },
  },
  {
    name: "Seattle -> Salt Lake",
    origin: { label: "Seattle, Washington, US", lat: 47.6062, lon: -122.3321 },
    destination: { label: "Salt Lake City, Utah, US", lat: 40.7608, lon: -111.891 },
  },
  {
    name: "Dallas -> Atlanta",
    origin: { label: "Dallas, Texas, US", lat: 32.7767, lon: -96.797 },
    destination: { label: "Atlanta, Georgia, US", lat: 33.749, lon: -84.388 },
  },
];

function PlaceInput({
  label,
  value,
  onChange,
}: {
  label: string;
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
    }, 300);
    return () => clearTimeout(timer);
  }, [text, value]);

  return (
    <div className="relative">
      <label className="text-xs font-medium text-slate-400 uppercase tracking-wider mb-1 block">
        {label}
      </label>
      <div className="relative">
        <MapPin className="w-4 h-4 text-sky-400 absolute left-3 top-2.5" />
        <input
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            onChange(e.target.value);
          }}
          onFocus={() => options.length > 0 && setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 180)}
          placeholder={`Enter ${label.toLowerCase()}...`}
          className="w-full bg-slate-900 border border-slate-700 rounded-lg pl-9 pr-3 py-2 text-sm text-white focus:outline-none focus:border-sky-500"
        />
      </div>
      {open && options.length > 0 && (
        <div className="absolute z-30 mt-1 w-full bg-slate-900 border border-slate-700 rounded-lg shadow-xl max-h-48 overflow-y-auto">
          {options.map((opt, idx) => (
            <button
              type="button"
              key={`${opt.lat}-${opt.lon}-${idx}`}
              onMouseDown={() => {
                onChange(opt);
                setText(opt.label);
                setOpen(false);
              }}
              className="w-full text-left px-3 py-2 text-xs text-slate-200 hover:bg-slate-800 border-b border-slate-800 last:border-0"
            >
              {opt.label}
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

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-3.5 bg-slate-900/70 p-4 rounded-xl border border-slate-800"
    >
      <div className="flex flex-wrap gap-1.5">
        {PRESETS.map((p) => (
          <button
            key={p.name}
            type="button"
            onClick={() => {
              setOrigin(p.origin);
              setDestination(p.destination);
            }}
            className="text-[11px] px-2.5 py-1 rounded-full bg-slate-800 hover:bg-slate-700 text-sky-300 border border-slate-700 transition"
          >
            {p.name}
          </button>
        ))}
      </div>

      <PlaceInput label="Origin" value={origin} onChange={setOrigin} />
      <PlaceInput label="Destination" value={destination} onChange={setDestination} />

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="text-xs font-medium text-slate-400 uppercase tracking-wider mb-1 block">
            Departure
          </label>
          <div className="relative">
            <Clock className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
            <input
              type="datetime-local"
              value={departure}
              onChange={(e) => setDeparture(e.target.value)}
              className="w-full bg-slate-900 border border-slate-700 rounded-lg pl-8 pr-2 py-2 text-xs text-white focus:outline-none focus:border-sky-500"
            />
          </div>
        </div>

        <div>
          <label className="text-xs font-medium text-slate-400 uppercase tracking-wider mb-1 block">
            Load Weight (lb)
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
              className="w-full bg-slate-900 border border-slate-700 rounded-lg pl-8 pr-2 py-2 text-xs text-white focus:outline-none focus:border-sky-500"
            />
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between text-[11px]">
        <span className="text-slate-400">Quick Load:</span>
        <div className="flex gap-1.5">
          {[20000, 35000, 45000, 75000].map((w) => (
            <button
              key={w}
              type="button"
              onClick={() => setLoadWeight(w)}
              className={`px-2 py-0.5 rounded border transition ${
                loadWeight === w
                  ? "bg-sky-500/20 border-sky-500 text-sky-300"
                  : "bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700"
              }`}
            >
              {w / 1000}k lb
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-center justify-between text-xs">
        <span className="text-slate-400 flex items-center gap-1.5">
          <Compass className="w-3.5 h-3.5" /> Sample Every:
        </span>
        <div className="flex gap-1.5">
          {[10, 25, 50].map((mi) => (
            <button
              key={mi}
              type="button"
              onClick={() => setIntervalMiles(mi)}
              className={`px-2.5 py-1 rounded-md font-medium border transition ${
                intervalMiles === mi
                  ? "bg-sky-500 text-slate-950 border-sky-400"
                  : "bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700"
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
        className="w-full py-2.5 rounded-lg font-semibold text-sm bg-gradient-to-r from-sky-500 to-cyan-400 hover:from-sky-400 hover:to-cyan-300 text-slate-950 flex items-center justify-center gap-2 transition disabled:opacity-60"
      >
        {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
        {loading ? "Analyzing 3 Routes & 48h Weather..." : "Analyze Safe Routes"}
      </button>
    </form>
  );
}