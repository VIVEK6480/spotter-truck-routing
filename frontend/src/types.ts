export interface GeoPoint {
  label: string;
  lat: number;
  lon: number;
}

export type LocationInput = GeoPoint | string;

export interface Checkpoint {
  index: number;
  lat: number;
  lon: number;
  distance_from_start_miles: number;
  eta_utc: string;
  risk_score: number;
  risk_level: "Low" | "Moderate" | "High" | "Severe" | "No Travel";
  load_escalated: boolean;
  reasons: string[];
  weather: {
    wind_mph: number;
    rain_in_hr: number;
    snow_in_hr: number;
    temp_f: number;
  };
}

export interface RouteOption {
  id: string;
  name: string;
  rank: number;
  is_recommended: boolean;
  recommendation_reason?: string;
  distance_miles: number;
  duration_seconds: number;
  geometry: {
    type: "LineString";
    coordinates: [number, number][];
  };
  checkpoints: Checkpoint[];
  summary: {
    no_travel_miles: number;
    severe_miles: number;
    high_miles: number;
    moderate_miles: number;
    low_miles: number;
    avg_risk: number;
    max_risk_level: string;
    has_no_travel: boolean;
  };
}

export interface HeatmapData {
  points: [number, number][];
  hours: string[];
  frames: { s: number; w: number; p: number }[][];
}

export interface AnalyzeResponse {
  origin: GeoPoint;
  destination: GeoPoint;
  departure_time: string;
  load_weight: number;
  interval_miles: number;
  recommended_route_id: string;
  routes: RouteOption[];
  heatmap: HeatmapData;
}