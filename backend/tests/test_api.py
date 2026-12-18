import sys
import unittest
from pathlib import Path
from unittest.mock import patch
from uuid import UUID

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from fastapi.testclient import TestClient

from auth import AuthenticatedUser, get_current_user
from main import app
from services.gemini_vision import _normalize_medicine, _strip_json_fences
from services.safety_service import check_safety

TEST_USER = AuthenticatedUser(
    user_id=UUID("11111111-1111-1111-1111-111111111111"),
    email="test@example.com",
    access_token="fake-token",
)


class RxReaderBackendTests(unittest.TestCase):
    def setUp(self) -> None:
        app.dependency_overrides.clear()
        self.client = TestClient(app)

    def tearDown(self) -> None:
        app.dependency_overrides.clear()

    def test_health_endpoint(self) -> None:
        response = self.client.get("/health")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"status": "ok"})

    def test_config_status_endpoint(self) -> None:
        response = self.client.get("/api/config-status")
        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertIn("gemini_configured", body)
        self.assertIn("supabase_configured", body)
        self.assertIsInstance(body["gemini_configured"], bool)
        self.assertIsInstance(body["supabase_configured"], bool)

    def test_protected_routes_require_bearer_token(self) -> None:
        self.assertEqual(self.client.get("/api/prescriptions").status_code, 401)
        self.assertEqual(self.client.get("/api/allergies").status_code, 401)
        self.assertEqual(
            self.client.post("/api/check-safety", json={"medicines": ["Panadol"]}).status_code,
            401,
        )

    def test_tts_rejects_invalid_language(self) -> None:
        response = self.client.post("/api/tts", json={"text": "Hello", "language": "fr"})
        self.assertEqual(response.status_code, 422)

    def test_check_safety_endpoint_with_mocked_allergies(self) -> None:
        app.dependency_overrides[get_current_user] = lambda: TEST_USER
        with patch(
            "routers.safety.get_user_allergies",
            return_value=[{"allergen": "Penicillin"}],
        ):
            response = self.client.post(
                "/api/check-safety",
                json={
                    "medicines": ["Augmentin 625mg", "Panadol 500mg", "Calpol 500mg", "Brufen", "Disprin"],
                },
            )
        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual(body["checked_allergies"], ["Penicillin"])
        self.assertGreaterEqual(len(body["warnings"]), 3)
        types = {w["type"] for w in body["warnings"]}
        self.assertEqual(types, {"allergy", "interaction"})

    def test_analyze_rejects_invalid_mime_type(self) -> None:
        app.dependency_overrides[get_current_user] = lambda: TEST_USER
        response = self.client.post(
            "/api/analyze",
            files={"file": ("notes.txt", b"hello", "text/plain")},
        )
        self.assertEqual(response.status_code, 400)

    def test_gemini_helpers_prn_and_confidence_rules(self) -> None:
        fenced = '```json\n{"medicines": []}\n```'
        self.assertEqual(_strip_json_fences(fenced), '{"medicines": []}')

        prn_item = _normalize_medicine(
            {
                "drug": "Panadol",
                "dose": "500 mg",
                "frequency": "only if needed for fever",
                "confidence": "unclear",
                "suggested_times": ["08:00", "20:00"],
            }
        )
        self.assertTrue(prn_item.is_prn)
        self.assertEqual(prn_item.suggested_times, [])
        self.assertEqual(prn_item.confidence, "please_confirm")
        self.assertIsNotNone(prn_item.warning)

    def test_safety_service_rules(self) -> None:
        warnings = check_safety(["Omeprazole 20mg", "Clopidogrel 75mg"], [])
        self.assertTrue(
            any(w.type == "interaction" and w.severity == "high" for w in warnings)
        )


if __name__ == "__main__":
    unittest.main()
