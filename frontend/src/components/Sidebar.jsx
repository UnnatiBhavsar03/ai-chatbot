import { useState } from "react";
import {
  Check,
  MessageSquare,
  PanelLeftClose,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";
import { formatConversationDate, PROVIDER_META } from "../utils/format.js";

export default function Sidebar({
  isOpen,
  isMobileOpen,
  onCloseMobile,
  onCollapseDesktop,
  conversations,
  activeConversationId,
  loadingConversations,
  conversationsError,
  onRetryConversations,
  onNewChat,
  onSelectConversation,
  onDeleteConversation,
  deletingId,
  health,
  healthError,
}) {
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  const handleConfirmDelete = async (event, id) => {
    event.stopPropagation();
    setConfirmDeleteId(null);
    await onDeleteConversation(id);
  };

  const handleStartDelete = (event, id) => {
    event.stopPropagation();
    setConfirmDeleteId(id);
  };

  const handleCancelDelete = (event) => {
    event.stopPropagation();
    setConfirmDeleteId(null);
  };

  const isBackendConnected = health?.status === "ok" && health?.database === "connected";

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#121215] text-zinc-200 border-r border-white/[0.07]">
      {/* Top header */}
      <div className="flex items-center justify-between px-3 pt-3 pb-2">
        <div className="flex items-center gap-2.5 px-1.5">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 to-sky-500 text-xs font-bold text-white shadow-sm">
            AI
          </div>
          <span className="text-sm font-semibold tracking-tight text-zinc-100">
            AI Chatbot
          </span>
        </div>

        {/* Collapse on desktop */}
        <button
          type="button"
          onClick={onCollapseDesktop}
          title="Collapse sidebar"
          aria-label="Collapse sidebar"
          className="hidden rounded-lg p-1.5 text-zinc-400 transition hover:bg-white/10 hover:text-zinc-100 md:inline-flex"
        >
          <PanelLeftClose className="h-4 w-4" />
        </button>

        {/* Close drawer on mobile */}
        <button
          type="button"
          onClick={onCloseMobile}
          title="Close menu"
          aria-label="Close menu"
          className="inline-flex rounded-lg p-1.5 text-zinc-400 transition hover:bg-white/10 hover:text-zinc-100 md:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* New Chat Button */}
      <div className="px-3 py-2">
        <button
          type="button"
          onClick={() => {
            setConfirmDeleteId(null);
            onNewChat();
            onCloseMobile();
          }}
          className="flex w-full items-center gap-2.5 rounded-xl border border-white/10 bg-zinc-900/90 px-3 py-2.5 text-sm font-medium text-zinc-100 shadow-sm transition hover:border-white/20 hover:bg-zinc-800/90 active:scale-[0.99]"
        >
          <Plus className="h-4 w-4 text-zinc-300" />
          <span>New Chat</span>
        </button>
      </div>

      {/* Conversations List */}
      <div className="flex items-center justify-between px-4 pt-3 pb-1.5">
        <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
          Conversations
        </span>
        <button
          type="button"
          onClick={onRetryConversations}
          disabled={loadingConversations}
          title="Refresh conversations"
          aria-label="Refresh conversations"
          className="rounded p-1 text-zinc-500 transition hover:bg-white/10 hover:text-zinc-300 disabled:opacity-40"
        >
          <RefreshCw
            className={`h-3 w-3 ${loadingConversations ? "animate-spin" : ""}`}
          />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-2 pb-3">
        {loadingConversations && conversations.length === 0 ? (
          <div className="space-y-2 px-1 py-2">
            {[1, 2, 3, 4].map((n) => (
              <div
                key={n}
                className="h-12 animate-pulse rounded-xl bg-white/[0.04]"
              />
            ))}
          </div>
        ) : conversationsError ? (
          <div className="mx-1 my-2 rounded-xl border border-rose-500/25 bg-rose-500/10 p-3 text-xs text-rose-200">
            <p className="leading-relaxed">{conversationsError}</p>
            <button
              type="button"
              onClick={onRetryConversations}
              className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-rose-500/20 px-2.5 py-1 font-medium text-rose-100 transition hover:bg-rose-500/30"
            >
              <RefreshCw className="h-3 w-3" />
              Retry
            </button>
          </div>
        ) : conversations.length === 0 ? (
          <div className="px-3 py-8 text-center">
            <MessageSquare className="mx-auto mb-2 h-6 w-6 text-zinc-600" />
            <p className="text-xs font-medium text-zinc-400">No conversations yet</p>
            <p className="mt-1 text-[11px] text-zinc-600">
              Send a message to start chatting.
            </p>
          </div>
        ) : (
          <ul className="space-y-1">
            {conversations.map((conv) => {
              const isActive = conv.id === activeConversationId;
              const isConfirming = confirmDeleteId === conv.id;
              const isDeleting = deletingId === conv.id;
              const providerInfo =
                PROVIDER_META[conv.provider] || PROVIDER_META.gemini;

              return (
                <li key={conv.id}>
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => {
                      if (isDeleting) return;
                      setConfirmDeleteId(null);
                      onSelectConversation(conv);
                      onCloseMobile();
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        if (isDeleting) return;
                        setConfirmDeleteId(null);
                        onSelectConversation(conv);
                        onCloseMobile();
                      }
                    }}
                    className={`group relative flex items-start justify-between gap-2 rounded-xl px-2.5 py-2.5 text-left transition ${
                      isActive
                        ? "bg-white/10 text-white"
                        : "text-zinc-300 hover:bg-white/[0.06] hover:text-zinc-100"
                    } ${isDeleting ? "opacity-50" : "cursor-pointer"}`}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-medium leading-snug">
                        {conv.title || "New Chat"}
                      </p>
                      <div className="mt-1 flex items-center gap-2 text-[10px]">
                        <span
                          className={`inline-flex items-center rounded-md border px-1.5 py-0.5 font-medium ${providerInfo.badgeClass}`}
                        >
                          {providerInfo.label}
                        </span>
                        <span className="text-zinc-500">
                          {formatConversationDate(conv.created_at)}
                        </span>
                      </div>
                    </div>

                    {isConfirming ? (
                      <div
                        className="flex shrink-0 items-center gap-1 pt-0.5"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={(e) => handleConfirmDelete(e, conv.id)}
                          title="Confirm delete"
                          aria-label="Confirm delete conversation"
                          className="rounded-md bg-rose-500/20 p-1 text-rose-300 transition hover:bg-rose-500/35 hover:text-rose-100"
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={handleCancelDelete}
                          title="Cancel"
                          aria-label="Cancel delete"
                          className="rounded-md p-1 text-zinc-400 transition hover:bg-white/10 hover:text-zinc-100"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={(e) => handleStartDelete(e, conv.id)}
                        disabled={isDeleting}
                        title="Delete conversation"
                        aria-label={`Delete ${conv.title || "conversation"}`}
                        className={`shrink-0 rounded-md p-1 text-zinc-500 transition hover:bg-rose-500/15 hover:text-rose-300 focus:opacity-100 ${
                          isActive
                            ? "opacity-75 group-hover:opacity-100"
                            : "opacity-0 group-hover:opacity-100"
                        }`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Bottom Backend Status Footer */}
      <div className="border-t border-white/[0.07] px-3.5 py-3">
        <div className="flex items-center gap-2 text-xs">
          <span
            className={`h-2 w-2 shrink-0 rounded-full ${
              isBackendConnected
                ? "bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.65)]"
                : healthError
                  ? "bg-rose-400"
                  : "bg-amber-400"
            }`}
          />
          <span className="truncate font-medium text-zinc-300">
            {isBackendConnected
              ? "Backend & MySQL Connected"
              : healthError
                ? "Backend Offline"
                : "Checking Backend…"}
          </span>
        </div>
        {isBackendConnected && health?.providers_configured && (
          <div className="mt-1.5 flex items-center gap-2 text-[10px] text-zinc-500">
            <span
              className={
                health.providers_configured.gemini
                  ? "text-sky-400/90"
                  : "text-zinc-600"
              }
            >
              Gemini {health.providers_configured.gemini ? "ready" : "missing"}
            </span>
            <span>•</span>
            <span
              className={
                health.providers_configured.groq
                  ? "text-amber-400/90"
                  : "text-zinc-600"
              }
            >
              Groq {health.providers_configured.groq ? "ready" : "missing"}
            </span>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop collapsible sidebar */}
      <aside
        className={`hidden h-full shrink-0 transition-[width] duration-200 ease-out md:block ${
          isOpen ? "w-[272px]" : "w-0 overflow-hidden"
        }`}
      >
        <div className="h-full w-[272px]">{sidebarContent}</div>
      </aside>

      {/* Mobile slide-over drawer */}
      {isMobileOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div
            className="fixed inset-0 bg-black/65 backdrop-blur-[2px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 h-full w-[280px] max-w-[85vw] shadow-2xl">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
}
