import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta
from typing import List, Dict, Any, Tuple
import requests
from django.core.cache import cache
from .geo_utils import compute_detour_waypoint

OSRM_BASE = "https://router.project-osrm.org/route/v1/driving"
OPEN_METEO_BASE = "https://api.open-meteo.com/v1/forecast"
OPEN_METEO_GEO_BASE = "https://geocoding-api.open-meteo.com/v1/search"
MET_NO_BASE = "https://api.met.no/weatherapi/locationforecast/2.0/compact"
NOMINATIM_BASE = "https://nominatim.openstreetmap.org/search"

HEADERS = {"User-Agent": "SpotterTruckRouting/1.0 (https://github.com/VIVEK6480/spotter-truck-routing)"}


def geocode_suggestions(query: str, limit: int = 5) -> List[Dict[str, Any]]:
    clean_q = query.strip()
    if len(clean_q) < 2:
        return []

    cache_key = f"geo_om:{clean_q.lower()}:{limit}"
    cached = cache.get(cache_key)
    if cached is not None:
        return cached

    results: List[Dict[str, Any]] = []
    try:
        resp = requests.get(
            OPEN_METEO_GEO_BASE,
            params={"name": clean_q, "count": limit, "language": "en", "format": "json"},
            headers=HEADERS,
            timeout=4,
        )
        resp.raise_for_status()
        for item in resp.json().get("results", []):
            if "latitude" not in item or "longitude" not in item:
                continue
            parts = [item.get("name"), item.get("admin1"), item.get("country")]
            label = ", ".join(dict.fromkeys([p for p in parts if p]))
            if label:
                results.append(
                    {
                        "label": label,
                        "lat": float(item["latitude"]),
                        "lon": float(item["longitude"]),
                    }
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


def _fetch_met_no_point(lat: float, lon: float) -> Dict[str, Dict[str, float]]:
    try:
        resp = requests.get(
            MET_NO_BASE,
            params={"lat": round(lat, 3), "lon": round(lon, 3)},
            headers=HEADERS,
            timeout=7,
        )
        resp.raise_for_status()
        series = resp.json().get("properties", {}).get("timeseries", [])
        raw_points: List[Tuple[datetime, Dict[str, float]]] = []

        for item in series[:75]:
            t_raw = item.get("time", "")
            if len(t_raw) < 13:
                continue
            dt = datetime.strptime(t_raw[:13], "%Y-%m-%dT%H")
            data = item.get("data", {})
            inst = data.get("instant", {}).get("details", {})

            wind_ms = float(inst.get("wind_speed", 0.0))
            temp_c = float(inst.get("air_temperature", 10.0))
            wind_mph = round(wind_ms * 2.23694, 1)
            temp_f = round(temp_c * 9.0 / 5.0 + 32.0, 1)

            precip_mm = 0.0
            if "next_1_hours" in data:
                precip_mm = float(data["next_1_hours"].get("details", {}).get("precipitation_amount", 0.0))
            elif "next_6_hours" in data:
                precip_mm = float(data["next_6_hours"].get("details", {}).get("precipitation_amount", 0.0)) / 6.0

            precip_in = round(precip_mm / 25.4, 2)
            snow_in = precip_in if temp_f <= 32.0 else 0.0
            rain_in = 0.0 if temp_f <= 32.0 else precip_in

            raw_points.append(
                (
                    dt,
                    {
                        "wind_mph": wind_mph,
                        "rain_in_hr": rain_in,
                        "snow_in_hr": snow_in,
                        "temp_f": temp_f,
                    },
                )
            )

        mapped: Dict[str, Dict[str, float]] = {}
        for idx, (dt, wx) in enumerate(raw_points):
            mapped[dt.strftime("%Y-%m-%dT%H:00")] = wx
            if idx + 1 < len(raw_points):
                next_dt = raw_points[idx + 1][0]
                gap_hours = int((next_dt - dt).total_seconds() // 3600)
                for h in range(1, min(gap_hours, 6)):
                    fill_dt = dt + timedelta(hours=h)
                    mapped[fill_dt.strftime("%Y-%m-%dT%H:00")] = wx
        return mapped
    except Exception:
        return {}


def fetch_batched_weather(
    coords: List[Tuple[float, float]],
    forecast_days: int = 3,
) -> List[Dict[str, Dict[str, float]]]:
    if not coords:
        return []

    days = min(int(forecast_days), 3)
    grid_step = 0.45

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
            cached = cache.get(f"wx_v4:{g_key[0]}:{g_key[1]}")
            if cached:
                cell_map[g_key] = cached
            else:
                cell_map[g_key] = {}
                unique_missing.append(g_key)

    if unique_missing:
        params = {
            "latitude": ",".join(str(pt[0]) for pt in unique_missing),
            "longitude": ",".join(str(pt[1]) for pt in unique_missing),
            "hourly": "wind_speed_10m,rain,snowfall,temperature_2m",
            "wind_speed_unit": "mph",
            "precipitation_unit": "inch",
            "temperature_unit": "fahrenheit",
            "timezone": "UTC",
            "forecast_days": days,
        }
        try:
            resp = requests.get(OPEN_METEO_BASE, params=params, headers=HEADERS, timeout=6)
            if resp.status_code == 200:
                payload = resp.json()
                entries = payload if isinstance(payload, list) else [payload]
                for idx, g_key in enumerate(unique_missing):
                    if idx < len(entries):
                        parsed = _parse_open_meteo_entry(entries[idx])
                        if parsed:
                            cell_map[g_key] = parsed
                            cache.set(f"wx_v4:{g_key[0]}:{g_key[1]}", parsed, timeout=3600)
        except Exception:
            pass

    still_missing = [g_key for g_key in unique_missing if not cell_map.get(g_key)]
    if still_missing:
        with ThreadPoolExecutor(max_workers=6) as pool:
            future_map = {
                pool.submit(_fetch_met_no_point, g_key[0], g_key[1]): g_key
                for g_key in still_missing
            }
            for fut, g_key in future_map.items():
                parsed = fut.result()
                if parsed:
                    cell_map[g_key] = parsed
                    cache.set(f"wx_v4:{g_key[0]}:{g_key[1]}", parsed, timeout=3600)

    fallback_hourly = next((v for v in cell_map.values() if v), {})
    return [cell_map.get(g_key) or fallback_hourly for g_key in point_keys]