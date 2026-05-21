from fastapi.testclient import TestClient

from src.config import settings
from src.main import app

client = TestClient(app)


def test_route_decision_requires_internal_secret() -> None:
    response = client.post(
        "/v1/routing/decision",
        json={
            "requestedModel": "auto",
            "messages": [{"role": "user", "content": "Hello"}],
            "providers": {"google": True},
        },
    )

    assert response.status_code == 401


def test_route_decision_returns_general_gemini_decision() -> None:
    response = client.post(
        "/v1/routing/decision",
        headers={"x-aion-internal-secret": settings.internal_api_secret},
        json={
            "requestedModel": "auto",
            "messages": [{"role": "user", "content": "Hello"}],
            "providers": {"google": True},
        },
    )

    assert response.status_code == 200
    decision = response.json()["decision"]
    assert decision["model"] == "gemini-2.0-flash-lite"
    assert decision["taskType"] == "general"
    assert decision["confidence"] >= 0.65
    assert decision["candidateModels"] == ["gemini-2.0-flash-lite"]


def test_route_decision_returns_single_candidate_for_high_confidence_auto() -> None:
    response = client.post(
        "/v1/routing/decision",
        headers={"x-aion-internal-secret": settings.internal_api_secret},
        json={
            "requestedModel": "auto",
            "messages": [{"role": "user", "content": "Fix this TypeScript bug"}],
            "providers": {"google": True, "openai": True},
        },
    )

    assert response.status_code == 200
    decision = response.json()["decision"]
    assert decision["model"] == "gpt-4o-mini"
    assert decision["taskType"] == "coding"
    assert decision["confidence"] >= 0.65
    assert decision["candidateModels"] == ["gpt-4o-mini"]


def test_route_decision_uses_feedback_learning_to_reorder_candidates() -> None:
    response = client.post(
        "/v1/routing/decision",
        headers={"x-aion-internal-secret": settings.internal_api_secret},
        json={
            "requestedModel": "auto",
            "messages": [{"role": "user", "content": "Fix this TypeScript bug"}],
            "providers": {"google": True, "openai": True, "anthropic": True},
            "learning": [
                {
                    "taskType": "coding",
                    "model": "gpt-4o-mini",
                    "score": -1,
                    "upvotes": 0,
                    "downvotes": 3,
                    "sampleCount": 3,
                }
            ],
        },
    )

    assert response.status_code == 200
    decision = response.json()["decision"]
    assert decision["model"] == "claude-sonnet-4-6"
    assert decision["candidateModels"] == ["claude-sonnet-4-6"]
    assert "recent feedback adjusted coding routing toward Claude" in decision["reason"]


def test_route_decision_returns_top_2_candidates_for_low_confidence_auto() -> None:
    response = client.post(
        "/v1/routing/decision",
        headers={"x-aion-internal-secret": settings.internal_api_secret},
        json={
            "requestedModel": "auto",
            "messages": [{"role": "user", "content": "Compare options and write a plan to debug this API error"}],
            "providers": {"google": True, "openai": True},
        },
    )

    assert response.status_code == 200
    decision = response.json()["decision"]
    assert decision["model"] == "gpt-4o-mini"
    assert decision["taskType"] == "coding"
    assert decision["confidence"] < 0.65
    assert decision["candidateModels"] == ["gpt-4o-mini", "gemini-2.5-flash"]


def test_route_decision_treats_consensus_as_auto_routing() -> None:
    response = client.post(
        "/v1/routing/decision",
        headers={"x-aion-internal-secret": settings.internal_api_secret},
        json={
            "requestedModel": "consensus",
            "messages": [{"role": "user", "content": "Hello"}],
            "providers": {"google": True, "openai": True},
        },
    )

    assert response.status_code == 200
    decision = response.json()["decision"]
    assert decision["requestedModel"] == "consensus"
    assert decision["isAuto"] is True
    assert decision["model"] == "gemini-2.0-flash-lite"
    assert decision["confidence"] >= 0.65
    assert decision["candidateModels"] == ["gemini-2.0-flash-lite", "gpt-4o-mini"]
