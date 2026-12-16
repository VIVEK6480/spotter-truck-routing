from datetime import datetime, timedelta, timezone
from rest_framework.decorators import api_view
from rest_framework.response import Response
from rest_framework import status

from .services.external_apis import (
    geocode_suggestions,
    fetch_three_routes,
    fetch_batched_weather,
)
from .services.geo_utils import sample_route_checkpoints, build_corridor_heatmap_points
from .services.risk_engine import evaluate_checkpoint_risk, summarize_and_rank_routes


def _resolve_location(loc):
    if isinstance(loc, str):
        matches = geocode_suggestions(loc, limit=1)
        if not matches:
            raise ValueError(f"Could not geocode location: {loc}")
        return matches[0]
    if isinstance(loc, dict) and "lat" in loc and "lon" in loc:
        return {
            "label": loc.get("label", f"{loc['lat']}, {loc['lon']}"),
            "lat": float(loc["lat"]),
            "lon": float(loc["lon"]),
        }
    raise ValueError("Location must be a string or an object with lat and lon.")


@api_view(["GET"])
def health_check(request):
    return Response({"status": "ok"})


@api_view(["GET"])
def geocode_view(request):
    query = request.GET.get("q", "").strip()
    if len(query) < 2:
        return Response({"results": []})
    try:
        results = geocode_suggestions(query)
        return Response({"results": results})
    except Exception as exc:
        return Response({"error": str(exc)}, status=status.HTTP_502_BAD_GATEWAY)


@api_view(["POST"])
def analyze_routes_view(request):
    data = request.data
    try:
        origin = _resolve_location(data["origin"])
        destination = _resolve_location(data["destination"])
        load_weight = float(data.get("load_weight", 25000))
        interval_miles = float(data.get("interval_miles", 25))
        if interval_miles not in (10, 25, 50):
            interval_miles = 25

        dep_str = data.get("departure_time")
        if dep_str:
            parsed_dt = datetime.fromisoformat(dep_str.replace("Z", "+00:00"))
            if parsed_dt.tzinfo is None:
                dep_dt = parsed_dt.replace(tzinfo=timezone.utc)
            else:
                dep_dt = parsed_dt.astimezone(timezone.utc)
        else:
            dep_dt = datetime.now(timezone.utc)
    except Exception as exc:
        return Response(
            {"error": f"Invalid input: {exc}"}, status=status.HTTP_400_BAD_REQUEST
        )

    try:
        origin_pt = (origin["lat"], origin["lon"])
        dest_pt = (destination["lat"], destination["lon"])

        routes = fetch_three_routes(origin_pt, dest_pt)
        if not routes:
            return Response(
                {"error": "No drivable routes found."}, status=status.HTTP_404_NOT_FOUND
            )

        all_cp_coords = []
        for route in routes:
            cps = sample_route_checkpoints(
                coordinates=route["geometry"]["coordinates"],
                total_distance_miles=route["distance_miles"],
                total_duration_seconds=route["duration_seconds"],
                departure_dt=dep_dt,
                interval_miles=interval_miles,
            )
            route["checkpoints"] = cps
            all_cp_coords.extend([(cp["lat"], cp["lon"]) for cp in cps])

        heatmap_coords = build_corridor_heatmap_points(routes, max_points=45)

        combined_coords = all_cp_coords + heatmap_coords
        weather_by_point = fetch_batched_weather(combined_coords, forecast_days=7)

        cp_weather = weather_by_point[: len(all_cp_coords)]
        hm_weather = weather_by_point[len(all_cp_coords) :]

        cursor = 0
        for route in routes:
            for cp in route["checkpoints"]:
                hourly_map = cp_weather[cursor]
                cursor += 1

                w = hourly_map.get(cp["eta_hour_key"])
                if w is None and hourly_map:
                    w = next(iter(hourly_map.values()))
                w = w or {
                    "wind_mph": 0.0,
                    "rain_in_hr": 0.0,
                    "snow_in_hr": 0.0,
                    "temp_f": 50.0,
                }

                risk_info = evaluate_checkpoint_risk(
                    wind_mph=w["wind_mph"],
                    rain_in_hr=w["rain_in_hr"],
                    snow_in_hr=w["snow_in_hr"],
                    load_weight_lb=load_weight,
                )
                cp["weather"] = w
                cp.update(risk_info)

        ranked_routes, recommended_id = summarize_and_rank_routes(
            routes, interval_miles
        )

        base_hour = dep_dt.replace(minute=0, second=0, microsecond=0)
        heatmap_hours = []
        hourly_frames = []

        for h in range(49):
            dt_h = base_hour + timedelta(hours=h)
            key = dt_h.strftime("%Y-%m-%dT%H:00")
            heatmap_hours.append(dt_h.strftime("%Y-%m-%dT%H:%M:%SZ"))

            frame_scores = []
            for p_idx in range(len(heatmap_coords)):
                w = hm_weather[p_idx].get(key) or {
                    "wind_mph": 0.0,
                    "rain_in_hr": 0.0,
                    "snow_in_hr": 0.0,
                }
                r = evaluate_checkpoint_risk(
                    w["wind_mph"], w["rain_in_hr"], w["snow_in_hr"], load_weight
                )
                frame_scores.append({
                    "s": r["risk_score"],
                    "w": w["wind_mph"],
                    "p": round(w["rain_in_hr"] + w["snow_in_hr"], 2),
                })
            hourly_frames.append(frame_scores)

        return Response({
            "origin": origin,
            "destination": destination,
            "departure_time": dep_dt.strftime("%Y-%m-%dT%H:%M:%SZ"),
            "load_weight": load_weight,
            "interval_miles": interval_miles,
            "recommended_route_id": recommended_id,
            "routes": ranked_routes,
            "heatmap": {
                "points": [[lat, lon] for lat, lon in heatmap_coords],
                "hours": heatmap_hours,
                "frames": hourly_frames,
            },
        })
    except Exception as exc:
        return Response(
            {"error": str(exc)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR
        )