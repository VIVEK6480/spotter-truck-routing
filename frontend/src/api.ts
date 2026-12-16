import type { AnalyzeResponse, GeoPoint, LocationInput } from "./types";

const API_BASE = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000/api";

export async function searchPlaces(query: string): Promise<GeoPoint[]> {
  if (query.trim().length < 2) return [];
  const res = await fetch(`${API_BASE}/geocode/?q=${encodeURIComponent(query)}`);
  if (!res.ok) return [];
  const data = await res.json();
  return data.results || [];
}

export async function analyzeTrip(payload: {
  origin: LocationInput;
  destination: LocationInput;
  departure_time: string;
  load_weight: number;
  interval_miles: number;
}): Promise<AnalyzeResponse> {
  const res = await fetch(`${API_BASE}/analyze/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Failed to analyze routes");
  return data;
}