from fastapi import APIRouter, Header, HTTPException, status
from pydantic import BaseModel, Field

from ..config import settings
from ..routing import (
    ChatMessage,
    ModelDecision,
    ProviderAvailability,
    RoutingLearningSignal,
    resolve_model_decision,
)

router = APIRouter(prefix="/v1/routing", tags=["routing"])


class RouteRequest(BaseModel):
    requested_model: str | None = Field(default=None, alias="requestedModel")
    messages: list[ChatMessage]
    providers: ProviderAvailability = Field(default_factory=ProviderAvailability)
    learning: list[RoutingLearningSignal] = Field(default_factory=list)


class RouteResponse(BaseModel):
    decision: ModelDecision


def require_internal_secret(secret: str | None) -> None:
    if secret != settings.internal_api_secret:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid internal API secret.",
        )


@router.post("/decision", response_model=RouteResponse, response_model_by_alias=True)
async def route_decision(
    request: RouteRequest,
    x_aion_internal_secret: str | None = Header(default=None),
) -> RouteResponse:
    require_internal_secret(x_aion_internal_secret)
    if not request.messages:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="messages cannot be empty")

    decision = resolve_model_decision(
        request.requested_model,
        request.messages,
        request.providers,
        request.learning,
    )
    return RouteResponse(decision=decision)
