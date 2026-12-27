"""AI provider integration service for Google Gemini and Groq."""

from __future__ import annotations

import logging
import os
from typing import Any

import groq
from google import genai
from google.genai import errors as genai_errors
from google.genai import types as genai_types
from groq import Groq

logger = logging.getLogger(__name__)

DEFAULT_GEMINI_MODEL = "gemini-2.5-flash"
DEFAULT_GROQ_MODEL = "openai/gpt-oss-120b"
SUPPORTED_PROVIDERS = {"gemini", "groq"}


class AIProviderError(Exception):
    """Safe application-level error raised when an AI provider call fails."""

    def __init__(self, message: str, status_code: int = 502) -> None:
        super().__init__(message)
        self.message = message
        self.status_code = status_code


def get_gemini_model() -> str:
    """Return the configured Gemini model name from env or default."""
    return os.getenv("GEMINI_MODEL", DEFAULT_GEMINI_MODEL).strip() or DEFAULT_GEMINI_MODEL


def get_groq_model() -> str:
    """Return the configured Groq model name from env or default."""
    return os.getenv("GROQ_MODEL", DEFAULT_GROQ_MODEL).strip() or DEFAULT_GROQ_MODEL


def _build_gemini_contents(
    history: list[dict[str, Any]],
    user_message: str,
) -> list[genai_types.Content]:
    """Convert stored MySQL messages + new prompt into Gemini Content objects."""
    contents: list[genai_types.Content] = []
    for item in history:
        stored_role = item.get("role")
        stored_content = item.get("content")
        if not isinstance(stored_content, str) or not stored_content.strip():
            continue
        gemini_role = "model" if stored_role == "assistant" else "user"
        contents.append(
            genai_types.Content(
                role=gemini_role,
                parts=[genai_types.Part.from_text(text=stored_content)],
            )
        )

    contents.append(
        genai_types.Content(
            role="user",
            parts=[genai_types.Part.from_text(text=user_message)],
        )
    )
    return contents


def _call_gemini(
    api_key: str,
    model: str,
    history: list[dict[str, Any]],
    user_message: str,
) -> str:
    """Send conversation history and user message to Google Gemini."""
    if not api_key:
        raise AIProviderError(
            "Gemini API key is not configured on the server. Set GEMINI_API_KEY in backend/.env.",
            status_code=503,
        )

    contents = _build_gemini_contents(history, user_message)

    try:
        client = genai.Client(api_key=api_key)
        response = client.models.generate_content(model=model, contents=contents)
    except genai_errors.ClientError as exc:
        status_code = getattr(exc, "code", None)
        logger.warning("Gemini client error (status=%s).", status_code)
        if status_code in (401, 403):
            raise AIProviderError(
                "Authentication failed with the Gemini API. Please check your server API key configuration.",
                status_code=502,
            ) from exc
        if status_code == 429:
            raise AIProviderError(
                "Gemini API rate limit or quota exceeded. Please try again later.",
                status_code=429,
            ) from exc
        if status_code == 404:
            raise AIProviderError(
                "The configured Gemini model was not found. Please check GEMINI_MODEL in backend/.env.",
                status_code=502,
            ) from exc
        raise AIProviderError(
            "Gemini API rejected the request. Please try again.",
            status_code=502,
        ) from exc
    except genai_errors.ServerError as exc:
        status_code = getattr(exc, "code", None)
        logger.warning("Gemini server error (status=%s).", status_code)
        raise AIProviderError(
            "Gemini API is temporarily unavailable. Please try again later.",
            status_code=503,
        ) from exc
    except genai_errors.APIError as exc:
        status_code = getattr(exc, "code", None)
        logger.warning("Gemini API error (status=%s).", status_code)
        raise AIProviderError(
            "Failed to communicate with the Gemini API.",
            status_code=502,
        ) from exc
    except Exception as exc:
        logger.error("Unexpected error while calling Gemini (%s).", type(exc).__name__)
        raise AIProviderError(
            "An unexpected error occurred while contacting the Gemini API.",
            status_code=502,
        ) from exc

    reply_text = getattr(response, "text", None)
    if not isinstance(reply_text, str) or not reply_text.strip():
        raise AIProviderError(
            "Gemini API returned an empty response.",
            status_code=502,
        )
    return reply_text.strip()


def _build_groq_messages(
    history: list[dict[str, Any]],
    user_message: str,
) -> list[dict[str, str]]:
    """Convert stored MySQL messages + new prompt into Groq chat messages."""
    messages: list[dict[str, str]] = []
    for item in history:
        stored_role = item.get("role")
        stored_content = item.get("content")
        if stored_role not in ("user", "assistant"):
            continue
        if not isinstance(stored_content, str) or not stored_content.strip():
            continue
        messages.append({"role": stored_role, "content": stored_content})

    messages.append({"role": "user", "content": user_message})
    return messages


def _call_groq(
    api_key: str,
    model: str,
    history: list[dict[str, Any]],
    user_message: str,
) -> str:
    """Send conversation history and user message to Groq."""
    if not api_key:
        raise AIProviderError(
            "Groq API key is not configured on the server. Set GROQ_API_KEY in backend/.env.",
            status_code=503,
        )

    messages = _build_groq_messages(history, user_message)

    try:
        client = Groq(api_key=api_key, timeout=60.0)
        response = client.chat.completions.create(model=model, messages=messages)
    except groq.AuthenticationError as exc:
        logger.warning("Groq authentication error (status=401).")
        raise AIProviderError(
            "Authentication failed with the Groq API. Please check your server API key configuration.",
            status_code=502,
        ) from exc
    except groq.PermissionDeniedError as exc:
        logger.warning("Groq permission denied (status=403).")
        raise AIProviderError(
            "Groq API denied access to the requested resource.",
            status_code=502,
        ) from exc
    except groq.RateLimitError as exc:
        logger.warning("Groq rate limit reached (status=429).")
        raise AIProviderError(
            "Groq API rate limit or quota exceeded. Please try again later.",
            status_code=429,
        ) from exc
    except groq.NotFoundError as exc:
        logger.warning("Groq model or resource not found (status=404).")
        raise AIProviderError(
            "The configured Groq model was not found. Please check GROQ_MODEL in backend/.env.",
            status_code=502,
        ) from exc
    except groq.APITimeoutError as exc:
        logger.warning("Groq request timed out.")
        raise AIProviderError(
            "Groq API request timed out. Please try again.",
            status_code=504,
        ) from exc
    except groq.APIConnectionError as exc:
        logger.warning("Groq connection error.")
        raise AIProviderError(
            "Could not connect to the Groq API. Please try again later.",
            status_code=503,
        ) from exc
    except groq.APIStatusError as exc:
        status_code = getattr(exc, "status_code", None)
        logger.warning("Groq API status error (status=%s).", status_code)
        raise AIProviderError(
            "Groq API returned an error response. Please try again.",
            status_code=502,
        ) from exc
    except groq.GroqError as exc:
        logger.warning("Groq SDK error (%s).", type(exc).__name__)
        raise AIProviderError(
            "Failed to communicate with the Groq API.",
            status_code=502,
        ) from exc
    except Exception as exc:
        logger.error("Unexpected error while calling Groq (%s).", type(exc).__name__)
        raise AIProviderError(
            "An unexpected error occurred while contacting the Groq API.",
            status_code=502,
        ) from exc

    if not response.choices:
        raise AIProviderError("Groq API returned no completion choices.", status_code=502)

    reply_text = getattr(response.choices[0].message, "content", None)
    if not isinstance(reply_text, str) or not reply_text.strip():
        raise AIProviderError("Groq API returned an empty response.", status_code=502)
    return reply_text.strip()


def generate_ai_reply(
    provider: str,
    user_message: str,
    history: list[dict[str, Any]],
    *,
    gemini_api_key: str,
    groq_api_key: str,
) -> tuple[str, str]:
    """Dispatch a chat request to the selected AI provider.

    Returns a tuple of ``(reply_text, model_name)``.
    """
    normalized_provider = provider.strip().lower()
    if normalized_provider == "gemini":
        model = get_gemini_model()
        reply = _call_gemini(gemini_api_key, model, history, user_message)
        return reply, model
    if normalized_provider == "groq":
        model = get_groq_model()
        reply = _call_groq(groq_api_key, model, history, user_message)
        return reply, model

    allowed = ", ".join(sorted(SUPPORTED_PROVIDERS))
    raise AIProviderError(
        f"Unsupported provider '{provider}'. Must be one of: {allowed}.",
        status_code=400,
    )
