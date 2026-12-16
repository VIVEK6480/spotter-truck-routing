import math
from datetime import datetime, timedelta
from typing import List, Dict, Any, Tuple

EARTH_RADIUS_MILES = 3958.7613


def haversine_miles(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lam = math.radians(lon2 - lon1)
    a = (
        math.sin(d_phi / 2) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(d_lam / 2) ** 2
    )
    return 2 * EARTH_RADIUS_MILES * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def sample_route_checkpoints(
    coordinates: List[List[float]],
    total_distance_miles: float,
    total_duration_seconds: float,
    departure_dt: datetime,
    interval_miles: float,
) -> List[Dict[str, Any]]:
    if not coordinates:
        return []

    checkpoints: List[Dict[str, Any]] = []
    cum_dist = 0.0

    start_lon, start_lat = coordinates[0]
    checkpoints.append({
        "index": 0,
        "lat": round(start_lat, 5),
        "lon": round(start_lon, 5),
        "distance_from_start_miles": 0.0,
        "eta_utc": departure_dt.strftime("%Y-%m-%dT%H:%M:%SZ"),
        "eta_hour_key": departure_dt.strftime("%Y-%m-%dT%H:00"),
    })
    next_target = interval_miles

    for i in range(1, len(coordinates)):
        prev_lon, prev_lat = coordinates[i - 1]
        curr_lon, curr_lat = coordinates[i]
        seg_dist = haversine_miles(prev_lat, prev_lon, curr_lat, curr_lon)

        if seg_dist == 0:
            continue

        while cum_dist + seg_dist >= next_target:
            ratio = (next_target - cum_dist) / seg_dist
            interp_lat = prev_lat + ratio * (curr_lat - prev_lat)
            interp_lon = prev_lon + ratio * (curr_lon - prev_lon)

            progress = min(1.0, next_target / max(total_distance_miles, 0.001))
            eta_dt = departure_dt + timedelta(seconds=progress * total_duration_seconds)

            checkpoints.append({
                "index": len(checkpoints),
                "lat": round(interp_lat, 5),
                "lon": round(interp_lon, 5),
                "distance_from_start_miles": round(next_target, 1),
                "eta_utc": eta_dt.strftime("%Y-%m-%dT%H:%M:%SZ"),
                "eta_hour_key": eta_dt.strftime("%Y-%m-%dT%H:00"),
            })
            next_target += interval_miles

        cum_dist += seg_dist

    end_lon, end_lat = coordinates[-1]
    end_eta = departure_dt + timedelta(seconds=total_duration_seconds)
    if (
        not checkpoints
        or haversine_miles(checkpoints[-1]["lat"], checkpoints[-1]["lon"], end_lat, end_lon) > 2.0
    ):
        checkpoints.append({
            "index": len(checkpoints),
            "lat": round(end_lat, 5),
            "lon": round(end_lon, 5),
            "distance_from_start_miles": round(total_distance_miles, 1),
            "eta_utc": end_eta.strftime("%Y-%m-%dT%H:%M:%SZ"),
            "eta_hour_key": end_eta.strftime("%Y-%m-%dT%H:00"),
        })

    return checkpoints


def build_corridor_heatmap_points(
    routes: List[Dict[str, Any]],
    max_points: int = 45,
) -> List[Tuple[float, float]]:
    sampled: List[Tuple[float, float]] = []
    seen = set()

    for route in routes:
        coords = route["geometry"]["coordinates"]
        if not coords:
            continue
        step = max(1, len(coords) // 10)
        for i in range(0, len(coords), step):
            lon, lat = coords[i]
            key = (round(lat, 1), round(lon, 1))
            if key not in seen:
                seen.add(key)
                sampled.append((round(lat, 4), round(lon, 4)))

    if routes and routes[0]["geometry"]["coordinates"]:
        primary = routes[0]["geometry"]["coordinates"]
        step = max(1, len(primary) // 6)
        for i in range(step, len(primary) - step, step):
            lon, lat = primary[i]
            for d_lat, d_lon in [(0.35, 0.0), (-0.35, 0.0), (0.0, 0.4), (0.0, -0.4)]:
                n_lat, n_lon = round(lat + d_lat, 4), round(lon + d_lon, 4)
                key = (round(n_lat, 1), round(n_lon, 1))
                if key not in seen and len(sampled) < max_points:
                    seen.add(key)
                    sampled.append((n_lat, n_lon))

    return sampled[:max_points]


def compute_detour_waypoint(
    origin: Tuple[float, float],
    dest: Tuple[float, float],
    direction: int = 1,
    offset_fraction: float = 0.14,
) -> Tuple[float, float]:
    mid_lat = (origin[0] + dest[0]) / 2.0
    mid_lon = (origin[1] + dest[1]) / 2.0
    d_lat = dest[0] - origin[0]
    d_lon = dest[1] - origin[1]

    perp_lat = -d_lon * offset_fraction * direction
    perp_lon = d_lat * offset_fraction * direction
    return (round(mid_lat + perp_lat, 5), round(mid_lon + perp_lon, 5))