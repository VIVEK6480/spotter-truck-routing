from datetime import datetime, timezone
from django.test import TestCase
from routing.services.risk_engine import (
    evaluate_checkpoint_risk,
    summarize_and_rank_routes,
    RiskLevel,
)
from routing.services.geo_utils import haversine_miles, sample_route_checkpoints


class RiskEngineTests(TestCase):
    def test_clear_conditions(self):
        res = evaluate_checkpoint_risk(10, 0.0, 0.0, 20000)
        self.assertEqual(res["risk_score"], RiskLevel.LOW)
        self.assertFalse(res["load_escalated"])

    def test_wind_55_no_travel_any_load(self):
        res = evaluate_checkpoint_risk(55, 0.0, 0.0, 5000)
        self.assertEqual(res["risk_score"], RiskLevel.NO_TRAVEL)

    def test_load_override_30k_at_45_to_54_mph(self):
        light = evaluate_checkpoint_risk(48, 0.0, 0.0, 28000)
        heavy = evaluate_checkpoint_risk(48, 0.0, 0.0, 35000)
        self.assertEqual(light["risk_score"], RiskLevel.SEVERE)
        self.assertEqual(heavy["risk_score"], RiskLevel.NO_TRAVEL)
        self.assertTrue(heavy["load_escalated"])

    def test_load_override_40k_at_35_to_44_mph(self):
        medium = evaluate_checkpoint_risk(40, 0.0, 0.0, 38000)
        heavy = evaluate_checkpoint_risk(40, 0.0, 0.0, 45000)
        self.assertEqual(medium["risk_score"], RiskLevel.HIGH)
        self.assertEqual(heavy["risk_score"], RiskLevel.SEVERE)
        self.assertTrue(heavy["load_escalated"])

    def test_rain_and_snow_thresholds(self):
        rain_no = evaluate_checkpoint_risk(5, 1.2, 0.0, 10000)
        snow_sev = evaluate_checkpoint_risk(5, 0.0, 2.5, 10000)
        self.assertEqual(rain_no["risk_score"], RiskLevel.NO_TRAVEL)
        self.assertEqual(snow_sev["risk_score"], RiskLevel.SEVERE)

    def test_route_ranking_priority(self):
        routes = [
            {
                "id": "r1",
                "name": "Fast But Severe",
                "distance_miles": 100,
                "duration_seconds": 5000,
                "checkpoints": [
                    {"distance_from_start_miles": 0, "risk_score": 4, "risk_level": "Severe"},
                    {"distance_from_start_miles": 50, "risk_score": 1, "risk_level": "Low"},
                ],
            },
            {
                "id": "r2",
                "name": "Slightly Slower Safe",
                "distance_miles": 110,
                "duration_seconds": 6200,
                "checkpoints": [
                    {"distance_from_start_miles": 0, "risk_score": 2, "risk_level": "Moderate"},
                    {"distance_from_start_miles": 50, "risk_score": 1, "risk_level": "Low"},
                ],
            },
        ]
        ranked, best_id = summarize_and_rank_routes(routes, interval_miles=50)
        self.assertEqual(best_id, "r2")
        self.assertTrue(ranked[0]["is_recommended"])


class GeoAndApiTests(TestCase):
    def test_haversine_distance_accuracy(self):
        dist = haversine_miles(39.7392, -104.9903, 41.8781, -87.6298)
        self.assertTrue(900 < dist < 940)

    def test_checkpoint_eta_progression(self):
        dep = datetime(2026, 12, 16, 12, 0, tzinfo=timezone.utc)
        coords = [[-105.0, 40.0], [-103.0, 40.0]]
        cps = sample_route_checkpoints(
            coordinates=coords,
            total_distance_miles=100.0,
            total_duration_seconds=7200,
            departure_dt=dep,
            interval_miles=50.0,
        )
        self.assertGreaterEqual(len(cps), 3)
        self.assertEqual(cps[0]["eta_hour_key"], "2026-12-16T12:00")
        self.assertEqual(cps[1]["eta_hour_key"], "2026-12-16T13:00")

    def test_health_endpoint(self):
        resp = self.client.get("/api/health/")
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.json(), {"status": "ok"})