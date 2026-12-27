const RAW_BASE_URL =
  import.meta.env.VITE_API_BASE_URL?.trim() || "http://127.0.0.1:5000";

export const API_BASE_URL = RAW_BASE_URL.replace(/\/+$/, "");

/**
 * Perform a JSON request against the Flask backend API.
 * Throws a descriptive Error matching the backend's `{ error }` payload.
 */
async function request(path, options = {}) {
  const url = `${API_BASE_URL}${path}`;
  const headers = {
    ...(options.body ? { "Content-Type": "application/json" } : {}),
    ...(options.headers || {}),
  };

  let response;
  try {
    response = await fetch(url, {
      ...options,
      headers,
    });
  } catch {
    throw new Error(
      `Cannot connect to backend at ${API_BASE_URL}. Make sure the Flask server is running.`
    );
  }

  let data = null;
  const contentType = response.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    try {
      data = await response.json();
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    const serverMessage =
      data && typeof data.error === "string" && data.error.trim()
        ? data.error.trim()
        : `Request failed with status ${response.status}.`;
    const err = new Error(serverMessage);
    err.status = response.status;
    throw err;
  }

  return data;
}

/** GET /api/health */
export function checkHealth() {
  return request("/api/health", { method: "GET" });
}

/** GET /api/conversations */
export function listConversations() {
  return request("/api/conversations", { method: "GET" });
}

/** POST /api/conversations */
export function createConversation({ title = "New Chat", provider = "gemini" } = {}) {
  return request("/api/conversations", {
    method: "POST",
    body: JSON.stringify({ title, provider }),
  });
}

/** GET /api/conversations/<id>/messages */
export function getConversationMessages(conversationId) {
  return request(`/api/conversations/${encodeURIComponent(conversationId)}/messages`, {
    method: "GET",
  });
}

/** DELETE /api/conversations/<id> */
export function deleteConversation(conversationId) {
  return request(`/api/conversations/${encodeURIComponent(conversationId)}`, {
    method: "DELETE",
  });
}

/** POST /api/chat */
export function sendChatMessage({ conversation_id, provider, message }) {
  return request("/api/chat", {
    method: "POST",
    body: JSON.stringify({ conversation_id, provider, message }),
  });
}
