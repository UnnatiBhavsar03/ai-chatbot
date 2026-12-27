"""Flask REST API backend for the AI Chatbot application."""

from __future__ import annotations

import logging
import os
from contextlib import contextmanager
from datetime import datetime
from pathlib import Path
from typing import Any, Iterator

import pymysql
from ai_service import AIProviderError, SUPPORTED_PROVIDERS, generate_ai_reply
from dotenv import load_dotenv
from flask import Flask, Response, jsonify, request
from flask_cors import CORS
from pymysql.cursors import DictCursor
from werkzeug.exceptions import HTTPException

# Load environment variables strictly from backend/.env
BASE_DIR = Path(__file__).resolve().parent
ENV_PATH = BASE_DIR / ".env"
load_dotenv(dotenv_path=ENV_PATH)

# Logging configuration
logging.basicConfig(
    level=os.getenv("LOG_LEVEL", "INFO").upper(),
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger(__name__)


def _parse_int_env(name: str, default: int) -> int:
    """Safely parse an integer environment variable."""
    raw_value = os.getenv(name)
    if raw_value is None or raw_value.strip() == "":
        return default
    try:
        return int(raw_value.strip())
    except ValueError as exc:
        raise ValueError(f"Environment variable {name} must be a valid integer.") from exc


def _parse_cors_origins() -> str | list[str]:
    """Read allowed CORS origins from CORS_ORIGINS env var, defaulting to '*'."""
    raw_origins = os.getenv("CORS_ORIGINS", "*").strip()
    if raw_origins == "*" or raw_origins == "":
        return "*"
    return [origin.strip() for origin in raw_origins.split(",") if origin.strip()]


# Database configuration (loaded from backend/.env)
DB_HOST = os.getenv("DB_HOST", "localhost").strip()
DB_PORT = _parse_int_env("DB_PORT", 3306)
DB_USER = os.getenv("DB_USER", "root").strip()
DB_PASSWORD = os.getenv("DB_PASSWORD", "")
DB_NAME = os.getenv("DB_NAME", "ai_chatbot_db").strip()

# AI provider API keys (kept private in server memory; never expose in responses/logs)
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "").strip()
GROQ_API_KEY = os.getenv("GROQ_API_KEY", "").strip()

ALLOWED_PROVIDERS = SUPPORTED_PROVIDERS
DEFAULT_TITLE = "New Chat"
DEFAULT_PROVIDER = "gemini"
MAX_TITLE_LENGTH = 255
MAX_MESSAGE_LENGTH = 10_000

app = Flask(__name__)
app.json.sort_keys = False

# Enable CORS for API routes
CORS(
    app,
    resources={
        r"/api/*": {
            "origins": _parse_cors_origins(),
            "methods": ["GET", "POST", "DELETE", "OPTIONS"],
            "allow_headers": ["Content-Type", "Authorization"],
        }
    },
)


def _serialize_value(value: Any) -> Any:
    """Convert non-JSON-native database values (e.g., datetime) to JSON-safe types."""
    if isinstance(value, datetime):
        return value.isoformat()
    return value


def _serialize_row(row: dict[str, Any]) -> dict[str, Any]:
    """Serialize all values in a database row dictionary."""
    return {key: _serialize_value(val) for key, val in row.items()}


def _get_db_connection() -> pymysql.connections.Connection:
    """Create a new PyMySQL connection using settings from backend/.env."""
    return pymysql.connect(
        host=DB_HOST,
        port=DB_PORT,
        user=DB_USER,
        password=DB_PASSWORD,
        database=DB_NAME,
        charset="utf8mb4",
        cursorclass=DictCursor,
        autocommit=False,
        connect_timeout=5,
        read_timeout=10,
        write_timeout=10,
    )


@contextmanager
def db_cursor() -> Iterator[tuple[pymysql.connections.Connection, DictCursor]]:
    """Context manager yielding (connection, cursor) with safe cleanup and rollback."""
    connection = _get_db_connection()
    cursor = connection.cursor()
    try:
        yield connection, cursor
    except Exception:
        connection.rollback()
        raise
    finally:
        cursor.close()
        connection.close()


def _parse_conversation_id(raw_id: str) -> tuple[int | None, tuple[Response, int] | None]:
    """Validate that a route conversation ID is a positive 32-bit integer."""
    if not (raw_id.isascii() and raw_id.isdigit()):
        return None, (
            jsonify({"error": "Invalid conversation ID. It must be a positive integer."}),
            400,
        )
    conversation_id = int(raw_id)
    if conversation_id <= 0 or conversation_id > 2_147_483_647:
        return None, (
            jsonify({"error": "Invalid conversation ID. It must be between 1 and 2147483647."}),
            400,
        )
    return conversation_id, None


def _validate_create_conversation_payload() -> tuple[tuple[str, str] | None, tuple[Response, int] | None]:
    """Validate optional JSON body for POST /api/conversations."""
    raw_body = request.get_data(cache=True, as_text=True).strip()
    if not raw_body:
        return (DEFAULT_TITLE, DEFAULT_PROVIDER), None

    if not request.is_json:
        return None, (
            jsonify({"error": "Content-Type must be application/json when sending a request body."}),
            400,
        )

    data = request.get_json(silent=True)
    if data is None or not isinstance(data, dict):
        return None, (
            jsonify({"error": "Request body must be a valid JSON object."}),
            400,
        )

    # Validate title
    raw_title = data.get("title", DEFAULT_TITLE)
    if raw_title is None:
        title = DEFAULT_TITLE
    elif not isinstance(raw_title, str):
        return None, (jsonify({"error": "Field 'title' must be a string."}), 400)
    else:
        title = raw_title.strip() or DEFAULT_TITLE

    if len(title) > MAX_TITLE_LENGTH:
        return None, (
            jsonify({"error": f"Field 'title' must not exceed {MAX_TITLE_LENGTH} characters."}),
            400,
        )

    # Validate provider
    raw_provider = data.get("provider", DEFAULT_PROVIDER)
    if raw_provider is None:
        provider = DEFAULT_PROVIDER
    elif not isinstance(raw_provider, str):
        return None, (jsonify({"error": "Field 'provider' must be a string."}), 400)
    else:
        provider = raw_provider.strip().lower() or DEFAULT_PROVIDER

    if provider not in ALLOWED_PROVIDERS:
        allowed = ", ".join(sorted(ALLOWED_PROVIDERS))
        return None, (
            jsonify({"error": f"Field 'provider' must be one of: {allowed}."}),
            400,
        )

    return (title, provider), None


def _validate_chat_payload() -> tuple[tuple[str, str | None, int] | None, tuple[Response, int] | None]:
    """Validate JSON body for POST /api/chat."""
    if not request.is_json:
        return None, (
            jsonify({"error": "Content-Type must be application/json."}),
            400,
        )

    data = request.get_json(silent=True)
    if data is None or not isinstance(data, dict):
        return None, (
            jsonify({"error": "Request body must be a valid JSON object."}),
            400,
        )

    # Validate message (required)
    raw_message = data.get("message")
    if not isinstance(raw_message, str):
        return None, (
            jsonify({"error": "Field 'message' is required and must be a string."}),
            400,
        )
    message = raw_message.strip()
    if not message:
        return None, (
            jsonify({"error": "Field 'message' must not be empty."}),
            400,
        )
    if len(message) > MAX_MESSAGE_LENGTH:
        return None, (
            jsonify({"error": f"Field 'message' must not exceed {MAX_MESSAGE_LENGTH} characters."}),
            400,
        )

    # Validate conversation_id (required, positive 32-bit integer)
    raw_conversation_id = data.get("conversation_id")
    if isinstance(raw_conversation_id, bool) or raw_conversation_id is None:
        return None, (
            jsonify({"error": "Field 'conversation_id' is required and must be a positive integer."}),
            400,
        )
    if not isinstance(raw_conversation_id, int):
        return None, (
            jsonify({"error": "Field 'conversation_id' must be a positive integer."}),
            400,
        )
    if raw_conversation_id <= 0 or raw_conversation_id > 2_147_483_647:
        return None, (
            jsonify({"error": "Field 'conversation_id' must be between 1 and 2147483647."}),
            400,
        )

    # Validate provider (optional -> falls back to conversation's stored provider)
    provider: str | None = None
    if "provider" in data and data["provider"] is not None:
        raw_provider = data["provider"]
        if not isinstance(raw_provider, str):
            return None, (
                jsonify({"error": "Field 'provider' must be a string."}),
                400,
            )
        normalized_provider = raw_provider.strip().lower()
        if not normalized_provider or normalized_provider not in ALLOWED_PROVIDERS:
            allowed = ", ".join(sorted(ALLOWED_PROVIDERS))
            return None, (
                jsonify({"error": f"Field 'provider' must be one of: {allowed}."}),
                400,
            )
        provider = normalized_provider

    return (message, provider, raw_conversation_id), None


# ---------------------------------------------------------------------------
# REST API Endpoints
# ---------------------------------------------------------------------------


@app.route("/api/health", methods=["GET"])
def health_check() -> tuple[Response, int]:
    """Check API health, MySQL connectivity, and provider key availability."""
    providers_configured = {
        "gemini": bool(GEMINI_API_KEY),
        "groq": bool(GROQ_API_KEY),
    }

    try:
        with db_cursor() as (_, cursor):
            cursor.execute("SELECT 1 AS ok")
            cursor.fetchone()
    except pymysql.MySQLError:
        logger.exception("Health check database connection failed.")
        return (
            jsonify(
                {
                    "status": "error",
                    "database": "disconnected",
                    "database_name": DB_NAME,
                    "providers_configured": providers_configured,
                    "error": "Database connection failed.",
                }
            ),
            503,
        )

    return (
        jsonify(
            {
                "status": "ok",
                "database": "connected",
                "database_name": DB_NAME,
                "providers_configured": providers_configured,
            }
        ),
        200,
    )


@app.route("/api/conversations", methods=["POST"])
def create_conversation() -> tuple[Response, int]:
    """Create a new conversation record in MySQL."""
    parsed, error_response = _validate_create_conversation_payload()
    if error_response is not None or parsed is None:
        return error_response  # type: ignore[return-value]

    title, provider = parsed

    try:
        with db_cursor() as (connection, cursor):
            cursor.execute(
                "INSERT INTO conversations (title, provider) VALUES (%s, %s)",
                (title, provider),
            )
            new_id = cursor.lastrowid
            connection.commit()

            cursor.execute(
                "SELECT id, title, provider, created_at FROM conversations WHERE id = %s",
                (new_id,),
            )
            conversation = cursor.fetchone()
    except pymysql.MySQLError:
        logger.exception("Database error while creating conversation.")
        return jsonify({"error": "Failed to create conversation due to a database error."}), 500

    if not conversation:
        return jsonify({"error": "Conversation was created but could not be retrieved."}), 500

    return (
        jsonify(
            {
                "message": "Conversation created successfully.",
                "conversation": _serialize_row(conversation),
            }
        ),
        201,
    )


@app.route("/api/conversations", methods=["GET"])
def list_conversations() -> tuple[Response, int]:
    """Return all conversations ordered from newest to oldest with message counts."""
    query = """
        SELECT
            c.id,
            c.title,
            c.provider,
            c.created_at,
            COUNT(m.id) AS message_count
        FROM conversations c
        LEFT JOIN messages m ON m.conversation_id = c.id
        GROUP BY c.id, c.title, c.provider, c.created_at
        ORDER BY c.created_at DESC, c.id DESC
    """
    try:
        with db_cursor() as (_, cursor):
            cursor.execute(query)
            rows = cursor.fetchall()
    except pymysql.MySQLError:
        logger.exception("Database error while listing conversations.")
        return jsonify({"error": "Failed to fetch conversations due to a database error."}), 500

    conversations = [_serialize_row(row) for row in rows]
    return jsonify({"conversations": conversations, "count": len(conversations)}), 200


@app.route("/api/conversations/<raw_id>/messages", methods=["GET"])
def get_conversation_messages(raw_id: str) -> tuple[Response, int]:
    """Return all messages for a specific conversation ordered chronologically."""
    conversation_id, error_response = _parse_conversation_id(raw_id)
    if error_response is not None or conversation_id is None:
        return error_response  # type: ignore[return-value]

    try:
        with db_cursor() as (_, cursor):
            cursor.execute(
                "SELECT id, title, provider, created_at FROM conversations WHERE id = %s",
                (conversation_id,),
            )
            conversation = cursor.fetchone()
            if not conversation:
                return jsonify({"error": "Conversation not found."}), 404

            cursor.execute(
                """
                SELECT id, conversation_id, role, content, created_at
                FROM messages
                WHERE conversation_id = %s
                ORDER BY created_at ASC, id ASC
                """,
                (conversation_id,),
            )
            rows = cursor.fetchall()
    except pymysql.MySQLError:
        logger.exception("Database error while fetching messages for conversation %s.", conversation_id)
        return jsonify({"error": "Failed to fetch messages due to a database error."}), 500

    messages = [_serialize_row(row) for row in rows]
    return (
        jsonify(
            {
                "conversation": _serialize_row(conversation),
                "messages": messages,
                "count": len(messages),
            }
        ),
        200,
    )


@app.route("/api/conversations/<raw_id>", methods=["DELETE"])
def delete_conversation(raw_id: str) -> tuple[Response, int]:
    """Delete a conversation and its cascaded messages."""
    conversation_id, error_response = _parse_conversation_id(raw_id)
    if error_response is not None or conversation_id is None:
        return error_response  # type: ignore[return-value]

    try:
        with db_cursor() as (connection, cursor):
            cursor.execute(
                "DELETE FROM conversations WHERE id = %s",
                (conversation_id,),
            )
            deleted_count = cursor.rowcount
            connection.commit()
    except pymysql.MySQLError:
        logger.exception("Database error while deleting conversation %s.", conversation_id)
        return jsonify({"error": "Failed to delete conversation due to a database error."}), 500

    if deleted_count == 0:
        return jsonify({"error": "Conversation not found."}), 404

    return (
        jsonify(
            {
                "message": "Conversation deleted successfully.",
                "deleted_id": conversation_id,
            }
        ),
        200,
    )


@app.route("/api/chat", methods=["POST"])
def chat() -> tuple[Response, int]:
    """Send a user message to the selected AI provider and persist both turns."""
    parsed, error_response = _validate_chat_payload()
    if error_response is not None or parsed is None:
        return error_response  # type: ignore[return-value]

    user_message, requested_provider, conversation_id = parsed

    # 1. Verify the conversation exists and load prior message history
    try:
        with db_cursor() as (_, cursor):
            cursor.execute(
                "SELECT id, title, provider, created_at FROM conversations WHERE id = %s",
                (conversation_id,),
            )
            conversation = cursor.fetchone()
            if not conversation:
                return jsonify({"error": "Conversation not found."}), 404

            cursor.execute(
                """
                SELECT role, content
                FROM messages
                WHERE conversation_id = %s
                ORDER BY created_at ASC, id ASC
                """,
                (conversation_id,),
            )
            history = list(cursor.fetchall())
    except pymysql.MySQLError:
        logger.exception("Database error while loading conversation %s for chat.", conversation_id)
        return jsonify({"error": "Failed to load conversation due to a database error."}), 500

    # Determine provider: explicit request value, otherwise the conversation's default provider
    stored_provider = str(conversation.get("provider") or DEFAULT_PROVIDER).strip().lower()
    provider = requested_provider or stored_provider
    if provider not in ALLOWED_PROVIDERS:
        allowed = ", ".join(sorted(ALLOWED_PROVIDERS))
        return jsonify({"error": f"Invalid provider '{provider}'. Must be one of: {allowed}."}), 400

    # 2. Generate AI reply before writing to DB so failed calls leave no orphan user messages
    try:
        reply_text, model_name = generate_ai_reply(
            provider=provider,
            user_message=user_message,
            history=history,
            gemini_api_key=GEMINI_API_KEY,
            groq_api_key=GROQ_API_KEY,
        )
    except AIProviderError as exc:
        return jsonify({"error": exc.message}), exc.status_code

    # 3. Persist both user and assistant messages atomically
    try:
        with db_cursor() as (connection, cursor):
            cursor.execute(
                "INSERT INTO messages (conversation_id, role, content) VALUES (%s, %s, %s)",
                (conversation_id, "user", user_message),
            )
            user_message_id = cursor.lastrowid

            cursor.execute(
                "INSERT INTO messages (conversation_id, role, content) VALUES (%s, %s, %s)",
                (conversation_id, "assistant", reply_text),
            )
            assistant_message_id = cursor.lastrowid

            connection.commit()

            cursor.execute(
                """
                SELECT id, conversation_id, role, content, created_at
                FROM messages
                WHERE id IN (%s, %s)
                ORDER BY id ASC
                """,
                (user_message_id, assistant_message_id),
            )
            saved_rows = cursor.fetchall()
    except pymysql.MySQLError:
        logger.exception("Database error while saving chat messages for conversation %s.", conversation_id)
        return jsonify({"error": "AI response was generated, but failed to save messages to the database."}), 500

    saved_by_id = {row["id"]: _serialize_row(row) for row in saved_rows}
    return (
        jsonify(
            {
                "conversation_id": conversation_id,
                "provider": provider,
                "model": model_name,
                "reply": reply_text,
                "user_message": saved_by_id.get(user_message_id),
                "assistant_message": saved_by_id.get(assistant_message_id),
            }
        ),
        200,
    )


# ---------------------------------------------------------------------------
# Global Error Handlers
# ---------------------------------------------------------------------------


@app.errorhandler(HTTPException)
def handle_http_exception(error: HTTPException) -> tuple[Response, int]:
    """Return JSON responses for standard HTTP errors (400, 404, 405, etc.)."""
    return jsonify({"error": error.description or error.name}), error.code or 500


@app.errorhandler(Exception)
def handle_unexpected_exception(_error: Exception) -> tuple[Response, int]:
    """Catch unhandled errors without exposing internal details or secrets."""
    logger.exception("Unhandled server exception.")
    return jsonify({"error": "An unexpected internal server error occurred."}), 500


if __name__ == "__main__":
    host = os.getenv("FLASK_HOST", "127.0.0.1").strip()
    port = _parse_int_env("FLASK_PORT", 5000)
    debug = os.getenv("FLASK_DEBUG", "true").strip().lower() == "true"
    app.run(host=host, port=port, debug=debug)
