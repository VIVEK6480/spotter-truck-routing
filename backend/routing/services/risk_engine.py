from enum import IntEnum
from typing import Dict, Any, List, Tuple


class RiskLevel(IntEnum):
    LOW = 1
    MODERATE = 2
    HIGH = 3
    SEVERE = 4
    NO_TRAVEL = 5


RISK_LABELS = {
    RiskLevel.LOW: "Low",
    RiskLevel.MODERATE: "Moderate",
    RiskLevel.HIGH: "High",
    RiskLevel.SEVERE: "Severe",
    RiskLevel.NO_TRAVEL: "No Travel",
}


def classify_wind(wind_mph: float) -> RiskLevel:
    if wind_mph < 25:
        return RiskLevel.LOW
    if wind_mph < 35:
        return RiskLevel.MODERATE
    if wind_mph < 45:
        return RiskLevel.HIGH
    if wind_mph < 55:
        return RiskLevel.SEVERE
    return RiskLevel.NO_TRAVEL


def classify_rain(rain_in_hr: float) -> RiskLevel:
    if rain_in_hr < 0.10:
        return RiskLevel.LOW
    if rain_in_hr <= 0.25:
        return RiskLevel.MODERATE
    if rain_in_hr <= 0.50:
        return RiskLevel.HIGH
    if rain_in_hr <= 1.00:
        return RiskLevel.SEVERE
    return RiskLevel.NO_TRAVEL


def classify_snow(snow_in_hr: float) -> RiskLevel:
    if snow_in_hr < 0.5:
        return RiskLevel.LOW
    if snow_in_hr <= 1.0:
        return RiskLevel.MODERATE
    if snow_in_hr <= 2.0:
        return RiskLevel.HIGH
    if snow_in_hr <= 3.0:
        return RiskLevel.SEVERE
    return RiskLevel.NO_TRAVEL


def evaluate_checkpoint_risk(
    wind_mph: float,
    rain_in_hr: float,
    snow_in_hr: float,
    load_weight_lb: float,
) -> Dict[str, Any]:
    """Evaluate weather + load weight overrides at a single checkpoint."""
    wind_risk = classify_wind(wind_mph)
    rain_risk = classify_rain(rain_in_hr)
    snow_risk = classify_snow(snow_in_hr)

    base_risk = max(wind_risk, rain_risk, snow_risk)
    final_risk = base_risk
    load_escalated = False
    reasons: List[str] = []

    if wind_risk > RiskLevel.LOW:
        reasons.append(f"Wind {wind_mph:.1f} mph ({RISK_LABELS[wind_risk]})")
    if rain_risk > RiskLevel.LOW:
        reasons.append(f"Rain {rain_in_hr:.2f} in/hr ({RISK_LABELS[rain_risk]})")
    if snow_risk > RiskLevel.LOW:
        reasons.append(f"Snow {snow_in_hr:.2f} in/hr ({RISK_LABELS[snow_risk]})")

    if wind_mph >= 55:
        final_risk = max(final_risk, RiskLevel.NO_TRAVEL)
        reasons.append("Wind >= 55 mph: No Travel for any load")
    elif 45 <= wind_mph < 55 and load_weight_lb > 30000:
        if final_risk < RiskLevel.NO_TRAVEL:
            load_escalated = True
        final_risk = max(final_risk, RiskLevel.NO_TRAVEL)
        reasons.append("Load > 30,000 lb + 45-54 mph wind -> Escalated to No Travel")
    elif 35 <= wind_mph < 45 and load_weight_lb > 40000:
        if final_risk < RiskLevel.SEVERE:
            load_escalated = True
        final_risk = max(final_risk, RiskLevel.SEVERE)
        reasons.append("Load > 40,000 lb + 35-44 mph wind -> Escalated to Severe")

    if not reasons:
        reasons.append("Clear / favorable driving conditions")

    return {
        "risk_score": int(final_risk),
        "risk_level": RISK_LABELS[final_risk],
        "load_escalated": load_escalated,
        "reasons": reasons,
        "breakdown": {
            "wind_risk": RISK_LABELS[wind_risk],
            "rain_risk": RISK_LABELS[rain_risk],
            "snow_risk": RISK_LABELS[snow_risk],
        },
    }


def summarize_and_rank_routes(
    routes: List[Dict[str, Any]],
    interval_miles: float,
) -> Tuple[List[Dict[str, Any]], str]:
    """
    Rank routes by priority:
    1. Fewest No Travel miles
    2. Fewest Severe miles
    3. Fewest High miles
    4. Lowest average risk
    5. Shortest travel time
    """
    for route in routes:
        checkpoints = route["checkpoints"]
        total_miles = route["distance_miles"]
        n = len(checkpoints)

        miles_by_risk = {label: 0.0 for label in RISK_LABELS.values()}
        total_score = 0

        for idx, cp in enumerate(checkpoints):
            if idx < n - 1:
                seg_miles = (
                    checkpoints[idx + 1]["distance_from_start_miles"]
                    - cp["distance_from_start_miles"]
                )
            else:
                seg_miles = max(0.0, total_miles - cp["distance_from_start_miles"])
                if n == 1:
                    seg_miles = total_miles

            miles_by_risk[cp["risk_level"]] += seg_miles
            total_score += cp["risk_score"]

        avg_risk = round(total_score / n, 2) if n > 0 else 1.0
        max_risk_score = max((cp["risk_score"] for cp in checkpoints), default=1)

        route["summary"] = {
            "no_travel_miles": round(miles_by_risk["No Travel"], 1),
            "severe_miles": round(miles_by_risk["Severe"], 1),
            "high_miles": round(miles_by_risk["High"], 1),
            "moderate_miles": round(miles_by_risk["Moderate"], 1),
            "low_miles": round(miles_by_risk["Low"], 1),
            "avg_risk": avg_risk,
            "max_risk_level": RISK_LABELS[RiskLevel(max_risk_score)],
            "has_no_travel": miles_by_risk["No Travel"] > 0
            or max_risk_score == RiskLevel.NO_TRAVEL,
        }

    ranked = sorted(
        routes,
        key=lambda r: (
            r["summary"]["no_travel_miles"],
            r["summary"]["severe_miles"],
            r["summary"]["high_miles"],
            r["summary"]["avg_risk"],
            r["duration_seconds"],
        ),
    )

    best = ranked[0]
    for idx, route in enumerate(ranked):
        route["rank"] = idx + 1
        route["is_recommended"] = idx == 0

    if best["summary"]["has_no_travel"]:
        reason = (
            f"WARNING: All routes encounter No Travel conditions. {best['name']} is the least hazardous "
            f"option ({best['summary']['no_travel_miles']} No Travel mi, avg risk {best['summary']['avg_risk']}/5). "
            "Consider delaying departure."
        )
    else:
        reason = (
            f"{best['name']} is recommended with {best['summary']['severe_miles']} Severe mi, "
            f"{best['summary']['high_miles']} High mi, {best['summary']['avg_risk']}/5 avg risk, "
            f"and {round(best['duration_seconds'] / 3600, 1)} hrs travel time."
        )

    best["recommendation_reason"] = reason
    return ranked, best["id"]