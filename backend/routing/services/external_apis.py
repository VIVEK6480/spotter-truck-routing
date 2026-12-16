import time
from concurrent.futures import ThreadPoolExecutor
from typing import List, Dict, Any, Tuple
import requests
from django.core.cache import cache
from .geo_utils import compute_detour_waypoint

OSRM_BASE = "https://router.project-osrm.org/route/v1/driving"
OPEN_METEO_BASE = "https://api.open-meteo.com/v1/forecast"
PHOTON_BASE = "https://photon.komoot.io/api/"
NOMINATIM_BASE = "https://nominatim.openstreetmap.org/search"

HEADERS = {"User-Agent": "SpotterWeatherRouting/1.0"}


def geocode_suggestions(query: str, limit: int = 5) -> List[Dict[str, Any]]:
    clean_q = query.strip()
    if len(clean_q) < 2:
        return []

    cache_key = f"geo:{clean_q.lower()}:{limit}"
    cached = cache.get(cache_key)
    if cached is not None:
        return cached

    results: List[Dict[str, Any]] = []
    try:
        resp = requests.get(
            PHOTON_BASE,
            params={"q": clean_q, "limit": limit},
            headers=HEADERS,
            timeout=5,
        )
        resp.raise_for_status()
        for feat in resp.json().get("features", []):
            props = feat.get("properties", {})
            coords = feat.get("geometry", {}).get("coordinates", [])
            if len(coords) < 2:
                continue
            parts = [
                props.get("name"),
                props.get("city"),
                props.get("state"),
                props.get("country"),
            ]
            label = ", ".join(dict.fromkeys([p for p in parts if p]))
            if label:
                results.append(
                    {"label": label, "lat": float(coords[1]), "lon": float(coords[0])}
                )
    except Exception:
        results = []

    if not results:
        try:
            resp = requests.get(
                NOMINATIM_BASE,
                params={"q": clean_q, "format": "json", "limit": limit},
                headers=HEADERS,
                timeout=5,
            )
            resp.raise_for_status()
            for item in resp.json():
                results.append(
                    {
                        "label": item.get("display_name", clean_q),
                        "lat": float(item["lat"]),
                        "lon": float(item["lon"]),
                    }
                )
        except Exception:
            pass

    if results:
        cache.set(cache_key, results, timeout=86400)
    return results


def _query_osrm(waypoints: List[Tuple[float, float]], alternatives: bool = False) -> List[Dict[str, Any]]:
    coord_str = ";".join(f"{lon},{lat}" for lat, lon in waypoints)
    params = {
        "overview": "simplified",
        "geometries": "geojson",
        "alternatives": "true" if alternatives else "false",
    }
    resp = requests.get(f"{OSRM_BASE}/{coord_str}", params=params, headers=HEADERS, timeout=8)
    resp.raise_for_status()
    data = resp.json()
    if data.get("code") != "Ok":
        return []
    return data.get("routes", [])


def fetch_three_routes(
    origin: Tuple[float, float],
    dest: Tuple[float, float],
) -> List[Dict[str, Any]]:
    cache_key = f"routes_v2:{origin[0]:.4f},{origin[1]:.4f}:{dest[0]:.4f},{dest[1]:.4f}"
    cached = cache.get(cache_key)
    if cached is not None:
        return cached

    raw_routes = _query_osrm([origin, dest], alternatives=True)

    if len(raw_routes) < 3:
        detour_wps = [
            compute_detour_waypoint(origin, dest, direction=1, offset_fraction=0.14),
            compute_detour_waypoint(origin, dest, direction=-1, offset_fraction=0.14),
        ]
        with ThreadPoolExecutor(max_workers=2) as pool:
            futures = [
                pool.submit(_query_osrm, [origin, wp, dest], False)
                for wp in detour_wps
            ]
            for fut in futures:
                if len(raw_routes) >= 3:
                    break
                try:
                    for dr in fut.result():
                        is_dup = any(
                            abs(dr["distance"] - existing["distance"]) < existing["distance"] * 0.015
                            for existing in raw_routes
                        )
                        if not is_dup:
                            raw_routes.append(dr)
                            break
                except Exception:
                    continue

    names = ["Route A (Primary)", "Route B (Alternate)", "Route C (Corridor Alt)"]
    formatted: List[Dict[str, Any]] = []
    for idx, r in enumerate(raw_routes[:3]):
        formatted.append(
            {
                "id": f"route-{idx + 1}",
                "name": names[idx],
                "distance_miles": round(float(r["distance"]) / 1609.344, 1),
                "duration_seconds": float(r["duration"]),
                "geometry": r["geometry"],
            }
        )

    if formatted:
        cache.set(cache_key, formatted, timeout=21600)
    return formatted


def _parse_open_meteo_entry(entry: Dict[str, Any]) -> Dict[str, Dict[str, float]]:
    hourly = entry.get("hourly", {})
    times = hourly.get("time", [])
    winds = hourly.get("wind_speed_10m", [])
    rains = hourly.get("rain", [])
    snows = hourly.get("snowfall", [])
    temps = hourly.get("temperature_2m", [])

    mapped: Dict[str, Dict[str, float]] = {}
    for i, t_str in enumerate(times):
        wind_val = float(winds[i]) if i < len(winds) and winds[i] is not None else 0.0
        rain_val = float(rains[i]) if i < len(rains) and rains[i] is not None else 0.0
        snow_cm = float(snows[i]) if i < len(snows) and snows[i] is not None else 0.0
        temp_val = float(temps[i]) if i < len(temps) and temps[i] is not None else 50.0

        mapped[t_str] = {
            "wind_mph": round(wind_val, 1),
            "rain_in_hr": round(rain_val, 2),
            "snow_in_hr": round(snow_cm / 2.54, 2),
            "temp_f": round(temp_val, 1),
        }
    return mapped


def fetch_batched_weather(
    coords: List[Tuple[float, float]],
    forecast_days: int = 3,
) -> List[Dict[str, Dict[str, float]]]:
    if not coords:
        return []

    days = min(int(forecast_days), 3)
    grid_step = 0.35  # ~24-mile spatial grid keeps entire route in 1 fast API call

    point_keys: List[Tuple[float, float]] = []
    unique_missing: List[Tuple[float, float]] = []
    cell_map: Dict[Tuple[float, float], Dict[str, Dict[str, float]]] = {}

    for lat, lon in coords:
        g_key = (
            round(round(lat / grid_step) * grid_step, 3),
            round(round(lon / grid_step) * grid_step, 3),
        )
        point_keys.append(g_key)
        if g_key not in cell_map:
            cached = cache.get(f"wx3:{g_key[0]}:{g_key[1]}")
            if cached is not None:
                cell_map[g_key] = cached
            else:
                cell_map[g_key] = {}
                unique_missing.append(g_key)

    chunk_size = 50
    for start in range(0, len(unique_missing), chunk_size):
        chunk = unique_missing[start : start + chunk_size]
        params = {
            "latitude": ",".join(str(pt[0]) for pt in chunk),
            "longitude": ",".join(str(pt[1]) for pt in chunk),
            "hourly": "wind_speed_10m,rain,snowfall,temperature_2m",
            "wind_speed_unit": "mph",
            "precipitation_unit": "inch",
            "temperature_unit": "fahrenheit",
            "timezone": "UTC",
            "forecast_days": days,
        }

        for attempt in range(2):
            try:
                resp = requests.get(OPEN_METEO_BASE, params=params, headers=HEADERS, timeout=8)
                if resp.status_code == 429:
                    time.sleep(1.0)
                    continue
                resp.raise_for_status()
                payload = resp.json()
                entries = payload if isinstance(payload, list) else [payload]

                for idx, g_key in enumerate(chunk):
                    if idx < len(entries):
                        parsed = _parse_open_meteo_entry(entries[idx])
                        cell_map[g_key] = parsed
                        cache.set(f"wx3:{g_key[0]}:{g_key[1]}", parsed, timeout=3600)
                break
            except Exception:
                time.sleep(0.8)

    fallback_hourly = next((v for v in cell_map.values() if v), {})
    return [cell_map.get(g_key) or fallback_hourly for g_key in point_keys]