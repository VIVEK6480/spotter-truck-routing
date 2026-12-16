import hashlib
from concurrent.futures import ThreadPoolExecutor
from typing import List, Dict, Any, Tuple
import requests
from django.core.cache import cache
from .geo_utils import compute_detour_waypoint

USER_AGENT = "SpotterWeatherTruckRouting/1.0"
OSRM_BASE = "https://router.project-osrm.org/route/v1/driving"
OPEN_METEO_URL = "https://api.open-meteo.com/v1/forecast"
PHOTON_URL = "https://photon.komoot.io/api/"
NOMINATIM_URL = "https://nominatim.openstreetmap.org/search"


def geocode_suggestions(query: str, limit: int = 5) -> List[Dict[str, Any]]:
    cache_key = f"geo:{hashlib.md5(query.lower().strip().encode()).hexdigest()}"
    cached = cache.get(cache_key)
    if cached is not None:
        return cached

    results = []
    try:
        resp = requests.get(
            PHOTON_URL,
            params={"q": query, "limit": limit, "lang": "en"},
            headers={"User-Agent": USER_AGENT},
            timeout=6,
        )
        resp.raise_for_status()
        for feat in resp.json().get("features", []):
            props = feat.get("properties", {})
            lon, lat = feat["geometry"]["coordinates"]
            parts = [
                props.get("name"),
                props.get("city"),
                props.get("state"),
                props.get("country"),
            ]
            label = ", ".join(dict.fromkeys([p for p in parts if p]))
            results.append({"label": label, "lat": lat, "lon": lon})
    except Exception:
        resp = requests.get(
            NOMINATIM_URL,
            params={"q": query, "format": "json", "limit": limit},
            headers={"User-Agent": USER_AGENT},
            timeout=6,
        )
        resp.raise_for_status()
        for item in resp.json():
            results.append({
                "label": item["display_name"],
                "lat": float(item["lat"]),
                "lon": float(item["lon"]),
            })

    cache.set(cache_key, results, timeout=3600)
    return results


def _osrm_request(
    waypoints: List[Tuple[float, float]], alternatives: int = 3
) -> List[Dict[str, Any]]:
    coord_str = ";".join(f"{lon},{lat}" for lat, lon in waypoints)
    url = f"{OSRM_BASE}/{coord_str}"
    params = {
        "alternatives": str(alternatives) if alternatives > 1 else "false",
        "overview": "full",
        "geometries": "geojson",
    }
    resp = requests.get(
        url, params=params, headers={"User-Agent": USER_AGENT}, timeout=12
    )
    resp.raise_for_status()
    return resp.json().get("routes", [])


def fetch_three_routes(
    origin: Tuple[float, float],
    dest: Tuple[float, float],
) -> List[Dict[str, Any]]:
    """
    Fetch 3 distinct routes from OSRM. If fewer than 3 alternatives are returned,
    generate realistic detour options via perpendicular corridor waypoints.
    """
    raw_routes = _osrm_request([origin, dest], alternatives=3)
    unique_routes: List[Dict[str, Any]] = []

    def is_duplicate(candidate: Dict[str, Any]) -> bool:
        c_dist = candidate["distance"]
        c_dur = candidate["duration"]
        for existing in unique_routes:
            dist_diff = abs(existing["distance"] - c_dist) / max(c_dist, 1)
            dur_diff = abs(existing["duration"] - c_dur)
            if dist_diff < 0.015 and dur_diff < 180:
                return True
        return False

    for r in raw_routes:
        if not is_duplicate(r):
            unique_routes.append(r)

    detour_configs = [(1, 0.12), (-1, 0.12), (1, 0.22), (-1, 0.22)]
    for direction, fraction in detour_configs:
        if len(unique_routes) >= 3:
            break
        try:
            via = compute_detour_waypoint(
                origin, dest, direction=direction, offset_fraction=fraction
            )
            detour_routes = _osrm_request([origin, via, dest], alternatives=1)
            if detour_routes and not is_duplicate(detour_routes[0]):
                unique_routes.append(detour_routes[0])
        except Exception:
            continue

    labels = ["Route A (Primary)", "Route B (Alternate)", "Route C (Corridor Alt)"]
    formatted = []
    for idx, r in enumerate(unique_routes[:3]):
        formatted.append({
            "id": f"route-{idx + 1}",
            "name": labels[idx] if idx < len(labels) else f"Route {idx + 1}",
            "distance_miles": round(r["distance"] / 1609.344, 1),
            "duration_seconds": int(r["duration"]),
            "geometry": r["geometry"],
        })
    return formatted


def _fetch_single_weather_batch(
    batch: List[Tuple[float, float]], forecast_days: int
) -> List[Dict[str, Any]]:
    lats = ",".join(f"{lat:.4f}" for lat, _ in batch)
    lons = ",".join(f"{lon:.4f}" for _, lon in batch)

    cache_key = f"om:{hashlib.md5(f'{lats}|{lons}|{forecast_days}'.encode()).hexdigest()}"
    cached = cache.get(cache_key)
    if cached is not None:
        return cached

    params = {
        "latitude": lats,
        "longitude": lons,
        "hourly": "wind_speed_10m,rain,snowfall,temperature_2m",
        "wind_speed_unit": "mph",
        "precipitation_unit": "inch",
        "temperature_unit": "fahrenheit",
        "timezone": "UTC",
        "forecast_days": forecast_days,
    }
    resp = requests.get(OPEN_METEO_URL, params=params, timeout=15)
    resp.raise_for_status()
    payload = resp.json()

    if isinstance(payload, dict):
        payload = [payload]

    parsed_batch = []
    for item in payload:
        hourly = item.get("hourly", {})
        units = item.get("hourly_units", {})
        snow_is_cm = units.get("snowfall", "inch") == "cm"

        times = hourly.get("time", [])
        winds = hourly.get("wind_speed_10m", [])
        rains = hourly.get("rain", [])
        snows = hourly.get("snowfall", [])
        temps = hourly.get("temperature_2m", [])

        by_hour = {}
        for idx, t in enumerate(times):
            snow_val = float(snows[idx] or 0.0)
            if snow_is_cm:
                snow_val = snow_val / 2.54
            by_hour[t] = {
                "wind_mph": round(float(winds[idx] or 0.0), 1),
                "rain_in_hr": round(float(rains[idx] or 0.0), 3),
                "snow_in_hr": round(snow_val, 3),
                "temp_f": round(float(temps[idx] or 0.0), 1),
            }
        parsed_batch.append(by_hour)

    cache.set(cache_key, parsed_batch, timeout=900)
    return parsed_batch


def fetch_batched_weather(
    points: List[Tuple[float, float]],
    forecast_days: int = 7,
) -> List[Dict[str, Any]]:
    """
    Fetch hourly wind (mph), rain (in/hr), and snow (in/hr) from Open-Meteo
    in parallel batches of 50 coordinates while preserving exact point order.
    """
    if not points:
        return []

    batch_size = 50
    batches = [points[i : i + batch_size] for i in range(0, len(points), batch_size)]

    if len(batches) == 1:
        return _fetch_single_weather_batch(batches[0], forecast_days)

    all_results: List[Dict[str, Any]] = []
    with ThreadPoolExecutor(max_workers=3) as executor:
        futures = [
            executor.submit(_fetch_single_weather_batch, b, forecast_days)
            for b in batches
        ]
        for fut in futures:
            all_results.extend(fut.result())

    return all_results