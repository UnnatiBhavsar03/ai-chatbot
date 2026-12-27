/**
 * Generate a concise conversation title from the user's first message.
 */
export function deriveConversationTitle(message, maxLength = 52) {
  const cleaned = String(message || "").replace(/\s+/g, " ").trim();
  if (!cleaned) return "New Chat";
  if (cleaned.length <= maxLength) return cleaned;
  return `${cleaned.slice(0, maxLength - 1).trimEnd()}…`;
}

/**
 * Format an ISO timestamp into a friendly short label for message bubbles.
 */
export function formatMessageTime(isoString) {
  if (!isoString) return "";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

/**
 * Format an ISO timestamp into a compact relative or short date for the sidebar.
 */
export function formatConversationDate(isoString) {
  if (!isoString) return "";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "";

  const now = new Date();
  const isToday = date.toDateString() === now.toDateString();
  if (isToday) {
    return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) {
    return "Yesterday";
  }

  return date.toLocaleDateString([], { month: "short", day: "numeric" });
}

export const PROVIDER_META = {
  gemini: {
    id: "gemini",
    label: "Gemini",
    description: "Google Gemini",
    badgeClass: "bg-sky-500/15 text-sky-300 border-sky-500/25",
    avatarClass: "bg-gradient-to-br from-sky-500 to-indigo-600 text-white",
  },
  groq: {
    id: "groq",
    label: "Groq",
    description: "Groq Fast Inference",
    badgeClass: "bg-amber-500/15 text-amber-300 border-amber-500/25",
    avatarClass: "bg-gradient-to-br from-orange-500 to-amber-500 text-white",
  },
};
