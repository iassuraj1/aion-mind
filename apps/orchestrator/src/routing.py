"""Rule-based routing brain for Aion Mind."""

from __future__ import annotations

import re
from typing import Any, Literal

from pydantic import BaseModel, Field


DEFAULT_AUTO_MODEL = "gemini-2.5-flash"
FAST_GENERAL_MODEL = "gemini-2.0-flash-lite"
CONSENSUS_MODEL = "consensus"
AUTO_CONSENSUS_CONFIDENCE_THRESHOLD = 0.65

CODING_RE = re.compile(
    r"\b(code|debug|bug|typescript|javascript|python|react|next\.?js|sql|api|"
    r"stack trace|error|exception|function|component)\b"
)
REASONING_RE = re.compile(
    r"\b(reason|analyze|analysis|strategy|plan|architecture|compare|decide|evaluate|"
    r"pros and cons|trade[- ]?off|complex)\b"
)
CREATIVE_RE = re.compile(
    r"\b(write|rewrite|story|essay|copy|caption|brand|tone|creative|poem|"
    r"script|email|pitch)\b"
)
RESEARCH_RE = re.compile(r"\b(research|summarize|explain|learn|overview|details|document|report|notes)\b")
GREETING_RE = re.compile(r"^\s*(hi|hello|hey|thanks|thank you|ok|okay)[!.?\s]*$")
GREETING_WORD_RE = re.compile(r"\b(hi|hello|hey)\b")
VAGUE_GENERAL_RE = re.compile(
    r"\b(help me|what should i|which one|which is better|best way|improve this|"
    r"make this better|do this|this file|my project)\b"
)

MODEL_ALIASES = {
    "llama-3.3-70b": "llama-3.3-70b-versatile",
    "llama-3.1-8b": "llama-3.1-8b-instant",
}

MODEL_LABELS = {
    "gemini-2.5-flash": "Gemini",
    "gemini-2.0-flash": "Gemini",
    "gemini-2.0-flash-lite": "Gemini",
    "claude-sonnet-4-6": "Claude",
    "claude-haiku-4-5": "Claude",
    "gpt-4o": "GPT-4o",
    "gpt-4o-mini": "GPT-4o mini",
    "o1": "OpenAI o1",
    "llama-3.3-70b-versatile": "Llama",
    "llama-3.1-8b-instant": "Llama",
}

ProviderId = Literal["anthropic", "openai", "google", "groq"]


class ProviderAvailability(BaseModel):
    anthropic: bool = False
    openai: bool = False
    google: bool = False
    groq: bool = False


class ChatMessage(BaseModel):
    role: str
    content: Any


class RoutingRule(BaseModel):
    task_type: str
    reason: str
    preferred_models: list[str]
    confidence: float
    temperature: float
    max_tokens: int


class RoutingLearningSignal(BaseModel):
    task_type: str = Field(alias="taskType")
    model: str
    score: float
    upvotes: int = 0
    downvotes: int = 0
    sample_count: int = Field(default=0, alias="sampleCount")

    model_config = {"populate_by_name": True}


class ModelDecision(BaseModel):
    requested_model: str = Field(serialization_alias="requestedModel")
    model: str
    model_label: str = Field(serialization_alias="modelLabel")
    candidate_models: list[str] = Field(serialization_alias="candidateModels")
    candidate_labels: list[str] = Field(serialization_alias="candidateLabels")
    task_type: str = Field(serialization_alias="taskType")
    reason: str
    confidence: float
    is_auto: bool = Field(serialization_alias="isAuto")
    used_fallback: bool = Field(serialization_alias="usedFallback")
    temperature: float
    max_tokens: int = Field(serialization_alias="maxTokens")

    model_config = {"populate_by_name": True}


def infer_provider(model: str) -> ProviderId:
    if model.startswith("claude-"):
        return "anthropic"
    if model.startswith("gpt-") or re.match(r"^o\d", model):
        return "openai"
    if model.startswith("gemini-"):
        return "google"
    if model.startswith(("llama", "mixtral", "whisper-large")):
        return "groq"
    raise ValueError(f'Cannot infer provider for model: "{model}".')


def label_for_model(model: str) -> str:
    return MODEL_LABELS.get(model, model)


def is_model_configured(model: str, providers: ProviderAvailability) -> bool:
    try:
        provider = infer_provider(model)
    except ValueError:
        return False
    return bool(getattr(providers, provider))


def pick_configured_model(
    preferred_models: list[str],
    providers: ProviderAvailability,
) -> tuple[str, bool]:
    for model in preferred_models:
        if is_model_configured(model, providers):
            return model, model != preferred_models[0]
    return DEFAULT_AUTO_MODEL, preferred_models[0] != DEFAULT_AUTO_MODEL


def pick_configured_models(
    preferred_models: list[str],
    providers: ProviderAvailability,
    count: int,
) -> list[str]:
    configured: list[str] = []
    for model in preferred_models:
        if model in configured:
            continue
        if is_model_configured(model, providers):
            configured.append(model)
    return configured[:count] if configured else [DEFAULT_AUTO_MODEL]


def effective_learning_score(signal: RoutingLearningSignal) -> float:
    sample_weight = min(1.0, max(1, signal.sample_count) / 3)
    return signal.score * sample_weight


def learning_signal_for(
    learning: list[RoutingLearningSignal],
    task_type: str,
    model: str,
) -> RoutingLearningSignal | None:
    return next(
        (signal for signal in learning if signal.task_type == task_type and signal.model == model),
        None,
    )


def apply_learning_to_preferred_models(
    preferred_models: list[str],
    task_type: str,
    learning: list[RoutingLearningSignal] | None = None,
) -> tuple[list[str], bool]:
    if not learning:
        return preferred_models, False

    ranked = sorted(
        (
            (
                model,
                index,
                effective_learning_score(signal) if (signal := learning_signal_for(learning, task_type, model)) else 0,
            )
            for index, model in enumerate(preferred_models)
        ),
        key=lambda entry: (-entry[2], entry[1]),
    )
    learned_preferred_models = [entry[0] for entry in ranked]
    changed = any(
        model != preferred_models[index]
        for index, model in enumerate(learned_preferred_models)
    )
    return learned_preferred_models, changed


def message_part_text(part: Any) -> str:
    if not isinstance(part, dict) or part.get("type") != "text":
        return ""
    text = part.get("text")
    return text if isinstance(text, str) else ""


def message_text(message: ChatMessage) -> str:
    content = message.content
    if isinstance(content, str):
        return content
    if isinstance(content, list):
        return " ".join(filter(None, (message_part_text(part) for part in content)))
    return ""


def message_has_image(message: ChatMessage) -> bool:
    content = message.content
    return isinstance(content, list) and any(
        isinstance(part, dict) and part.get("type") == "image" for part in content
    )


def last_user_message(messages: list[ChatMessage]) -> ChatMessage | None:
    return next((message for message in reversed(messages) if message.role == "user"), None)


def matched_intent_count(text: str) -> int:
    return sum(1 for pattern in (CODING_RE, REASONING_RE, CREATIVE_RE, RESEARCH_RE) if pattern.search(text))


def confidence_for_matched_intent(text: str, base_confidence: float) -> float:
    if matched_intent_count(text) > 1:
        return 0.56
    return base_confidence


def choose_rule(messages: list[ChatMessage]) -> RoutingRule:
    user_message = last_user_message(messages)
    text = message_text(user_message).lower() if user_message else ""

    if user_message and message_has_image(user_message):
        return RoutingRule(
            task_type="vision",
            reason="the request included an image that needed visual understanding",
            preferred_models=["gpt-4o", DEFAULT_AUTO_MODEL],
            confidence=0.92,
            temperature=0.4,
            max_tokens=2048,
        )

    if CODING_RE.search(text):
        return RoutingRule(
            task_type="coding",
            reason="this looked like a coding or debugging task",
            preferred_models=["gpt-4o-mini", "claude-sonnet-4-6", DEFAULT_AUTO_MODEL],
            confidence=confidence_for_matched_intent(text, 0.88),
            temperature=0.3,
            max_tokens=3072,
        )

    if REASONING_RE.search(text):
        return RoutingRule(
            task_type="reasoning",
            reason="this needed deeper reasoning and planning",
            preferred_models=["claude-sonnet-4-6", "gpt-4o", DEFAULT_AUTO_MODEL],
            confidence=confidence_for_matched_intent(text, 0.84),
            temperature=0.4,
            max_tokens=3072,
        )

    if CREATIVE_RE.search(text):
        return RoutingRule(
            task_type="creative",
            reason="this was a creative writing task",
            preferred_models=["claude-sonnet-4-6", "gpt-4o", DEFAULT_AUTO_MODEL],
            confidence=confidence_for_matched_intent(text, 0.84),
            temperature=0.8,
            max_tokens=3072,
        )

    if RESEARCH_RE.search(text):
        return RoutingRule(
            task_type="research",
            reason="this was an explanation or research-style task",
            preferred_models=["gpt-4o", "claude-sonnet-4-6", DEFAULT_AUTO_MODEL],
            confidence=confidence_for_matched_intent(text, 0.82),
            temperature=0.5,
            max_tokens=3072,
        )

    is_vague_general = bool(
        VAGUE_GENERAL_RE.search(text)
        and not GREETING_RE.search(text)
        and not GREETING_WORD_RE.search(text)
    )

    return RoutingRule(
        task_type="general",
        reason=(
            "the request was broad enough to benefit from a second opinion"
            if is_vague_general
            else "this was a fast general task"
        ),
        preferred_models=[FAST_GENERAL_MODEL, "gpt-4o-mini", "claude-haiku-4-5", DEFAULT_AUTO_MODEL],
        confidence=0.52 if is_vague_general else 0.83,
        temperature=0.7,
        max_tokens=2048,
    )


def resolve_manual_model(model: str) -> str:
    return MODEL_ALIASES.get(model, model)


def resolve_model_decision(
    requested_model: str | None,
    messages: list[ChatMessage],
    providers: ProviderAvailability,
    learning: list[RoutingLearningSignal] | None = None,
) -> ModelDecision:
    if requested_model and requested_model not in ("auto", CONSENSUS_MODEL):
        model = resolve_manual_model(requested_model)
        label = label_for_model(model)
        return ModelDecision(
            requested_model=requested_model,
            model=model,
            model_label=label,
            candidate_models=[model],
            candidate_labels=[label],
            task_type="manual",
            reason=f"you selected {label}",
            confidence=1,
            is_auto=False,
            used_fallback=False,
            temperature=0.7,
            max_tokens=2048,
        )

    rule = choose_rule(messages)
    preferred_models, learning_changed = apply_learning_to_preferred_models(
        rule.preferred_models,
        rule.task_type,
        learning,
    )
    model, used_fallback = pick_configured_model(preferred_models, providers)
    is_explicit_consensus = requested_model == CONSENSUS_MODEL
    should_compare_candidates = is_explicit_consensus or rule.confidence < AUTO_CONSENSUS_CONFIDENCE_THRESHOLD
    candidate_models = pick_configured_models(preferred_models, providers, 2 if should_compare_candidates else 1)
    reason = (
        f"{rule.reason} and it was the best configured fallback"
        if used_fallback
        else rule.reason
    )
    if learning_changed:
        reason = (
            f"{reason}; recent feedback adjusted {rule.task_type} routing "
            f"toward {label_for_model(model)}"
        )

    return ModelDecision(
        requested_model=requested_model or "auto",
        model=model,
        model_label=label_for_model(model),
        candidate_models=candidate_models,
        candidate_labels=[label_for_model(candidate) for candidate in candidate_models],
        task_type=rule.task_type,
        reason=reason,
        confidence=rule.confidence,
        is_auto=True,
        used_fallback=used_fallback,
        temperature=rule.temperature,
        max_tokens=rule.max_tokens,
    )
