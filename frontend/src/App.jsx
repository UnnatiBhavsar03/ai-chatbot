import { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, Loader2, Menu, PanelLeftOpen, X } from "lucide-react";
import {
  checkHealth,
  createConversation,
  deleteConversation,
  getConversationMessages,
  listConversations,
  sendChatMessage,
} from "./api.js";
import ChatInput from "./components/ChatInput.jsx";
import EmptyState from "./components/EmptyState.jsx";
import MessageBubble from "./components/MessageBubble.jsx";
import ProviderSelector from "./components/ProviderSelector.jsx";
import Sidebar from "./components/Sidebar.jsx";
import TypingIndicator from "./components/TypingIndicator.jsx";
import { deriveConversationTitle, PROVIDER_META } from "./utils/format.js";

export default function App() {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [health, setHealth] = useState(null);
  const [healthError, setHealthError] = useState(null);

  const [conversations, setConversations] = useState([]);
  const [loadingConversations, setLoadingConversations] = useState(true);
  const [conversationsError, setConversationsError] = useState(null);

  const [activeConversation, setActiveConversation] = useState(null);
  const [messages, setMessages] = useState([]);
  const [loadingMessages, setLoadingMessages] = useState(false);

  const [provider, setProvider] = useState("gemini");
  const [inputValue, setInputValue] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [chatError, setChatError] = useState(null);

  const messagesEndRef = useRef(null);
  const loadRequestIdRef = useRef(0);

  const scrollToBottom = useCallback((behavior = "smooth") => {
    messagesEndRef.current?.scrollIntoView({ behavior, block: "end" });
  }, []);

  useEffect(() => {
    scrollToBottom(messages.length <= 2 ? "auto" : "smooth");
  }, [messages, isSending, scrollToBottom]);

  const fetchHealth = useCallback(async () => {
    try {
      const data = await checkHealth();
      setHealth(data);
      setHealthError(null);
    } catch (err) {
      setHealth(null);
      setHealthError(err.message || "Backend health check failed.");
    }
  }, []);

  const fetchConversations = useCallback(async () => {
    setLoadingConversations(true);
    setConversationsError(null);
    try {
      const data = await listConversations();
      setConversations(Array.isArray(data?.conversations) ? data.conversations : []);
    } catch (err) {
      setConversationsError(err.message || "Failed to load conversations.");
    } finally {
      setLoadingConversations(false);
    }
  }, []);

  useEffect(() => {
    fetchHealth();
    fetchConversations();
  }, [fetchHealth, fetchConversations]);

  const handleNewChat = useCallback(() => {
    loadRequestIdRef.current += 1;
    setActiveConversation(null);
    setMessages([]);
    setLoadingMessages(false);
    setChatError(null);
  }, []);

  const handleSelectConversation = useCallback(async (conversation) => {
    const requestId = ++loadRequestIdRef.current;
    setActiveConversation(conversation);
    if (conversation.provider === "gemini" || conversation.provider === "groq") {
      setProvider(conversation.provider);
    }
    setChatError(null);
    setLoadingMessages(true);

    try {
      const data = await getConversationMessages(conversation.id);
      if (loadRequestIdRef.current !== requestId) return;
      if (data?.conversation) {
        setActiveConversation(data.conversation);
      }
      setMessages(Array.isArray(data?.messages) ? data.messages : []);
    } catch (err) {
      if (loadRequestIdRef.current !== requestId) return;
      setMessages([]);
      setChatError(err.message || "Failed to load conversation messages.");
    } finally {
      if (loadRequestIdRef.current === requestId) {
        setLoadingMessages(false);
      }
    }
  }, []);

  const handleDeleteConversation = useCallback(
    async (conversationId) => {
      setDeletingId(conversationId);
      setChatError(null);
      try {
        await deleteConversation(conversationId);
        setConversations((prev) => prev.filter((item) => item.id !== conversationId));
        if (activeConversation?.id === conversationId) {
          handleNewChat();
        }
      } catch (err) {
        setChatError(err.message || "Failed to delete conversation.");
      } finally {
        setDeletingId(null);
      }
    },
    [activeConversation?.id, handleNewChat]
  );

  const handleSendMessage = useCallback(
    async (overrideText) => {
      const text = (typeof overrideText === "string" ? overrideText : inputValue).trim();
      if (!text || isSending) return;

      setChatError(null);
      setIsSending(true);
      if (typeof overrideText !== "string") {
        setInputValue("");
      }

      const activeProvider = provider;
      let targetConversation = activeConversation;
      const tempUserId = `temp-user-${Date.now()}`;
      const optimisticUserMessage = {
        id: tempUserId,
        role: "user",
        content: text,
        created_at: new Date().toISOString(),
      };

      // Show user bubble immediately
      setMessages((prev) => [...prev, optimisticUserMessage]);

      try {
        // Auto-create a conversation on the first message of a new chat
        if (!targetConversation) {
          const created = await createConversation({
            title: deriveConversationTitle(text),
            provider: activeProvider,
          });
          targetConversation = created?.conversation;
          if (!targetConversation?.id) {
            throw new Error("Server did not return a valid conversation.");
          }
          setActiveConversation(targetConversation);
          setConversations((prev) => [
            { ...targetConversation, message_count: 0 },
            ...prev.filter((c) => c.id !== targetConversation.id),
          ]);
        }

        const result = await sendChatMessage({
          conversation_id: targetConversation.id,
          provider: activeProvider,
          message: text,
        });

        const savedUserMsg = result?.user_message || {
          ...optimisticUserMessage,
          conversation_id: targetConversation.id,
        };
        const savedAssistantMsg = result?.assistant_message
          ? {
              ...result.assistant_message,
              provider: result.provider || activeProvider,
              model: result.model,
            }
          : {
              id: `assistant-${Date.now()}`,
              conversation_id: targetConversation.id,
              role: "assistant",
              content: result?.reply || "",
              created_at: new Date().toISOString(),
              provider: result?.provider || activeProvider,
              model: result?.model,
            };

        setMessages((prev) => [
          ...prev.filter((m) => m.id !== tempUserId),
          savedUserMsg,
          savedAssistantMsg,
        ]);

        // Keep sidebar count fresh without losing order
        setConversations((prev) => {
          const exists = prev.some((c) => c.id === targetConversation.id);
          if (!exists) {
            return [{ ...targetConversation, message_count: 2 }, ...prev];
          }
          return prev.map((c) =>
            c.id === targetConversation.id
              ? {
                  ...c,
                  message_count: (Number(c.message_count) || 0) + 2,
                }
              : c
          );
        });
      } catch (err) {
        // Remove optimistic user message and restore text so nothing is lost
        setMessages((prev) => prev.filter((m) => m.id !== tempUserId));
        setInputValue(text);
        setChatError(err.message || "Failed to send message.");
      } finally {
        setIsSending(false);
      }
    },
    [activeConversation, inputValue, isSending, provider]
  );

  const currentProviderInfo = PROVIDER_META[provider] || PROVIDER_META.gemini;

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-[#18181b] text-zinc-100">
      <Sidebar
        isOpen={sidebarOpen}
        isMobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onCollapseDesktop={() => setSidebarOpen(false)}
        conversations={conversations}
        activeConversationId={activeConversation?.id ?? null}
        loadingConversations={loadingConversations}
        conversationsError={conversationsError}
        onRetryConversations={() => {
          fetchHealth();
          fetchConversations();
        }}
        onNewChat={handleNewChat}
        onSelectConversation={handleSelectConversation}
        onDeleteConversation={handleDeleteConversation}
        deletingId={deletingId}
        health={health}
        healthError={healthError}
      />

      {/* Main Chat Area */}
      <main className="flex min-w-0 flex-1 flex-col bg-[#18181b]">
        {/* Top Header */}
        <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-white/[0.06] bg-[#18181b]/90 px-3 backdrop-blur-md sm:px-5">
          <div className="flex min-w-0 items-center gap-2">
            {/* Mobile menu button */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              title="Open menu"
              aria-label="Open menu"
              className="inline-flex rounded-lg p-2 text-zinc-400 transition hover:bg-white/10 hover:text-zinc-100 md:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>

            {/* Desktop reopen sidebar button */}
            {!sidebarOpen && (
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                title="Expand sidebar"
                aria-label="Expand sidebar"
                className="hidden rounded-lg p-2 text-zinc-400 transition hover:bg-white/10 hover:text-zinc-100 md:inline-flex"
              >
                <PanelLeftOpen className="h-4 w-4" />
              </button>
            )}

            <h2 className="truncate text-sm font-semibold text-zinc-100 sm:text-[15px]">
              {activeConversation?.title || "New Chat"}
            </h2>
          </div>

          <div className="shrink-0">
            <ProviderSelector
              value={provider}
              onChange={setProvider}
              disabled={isSending}
              providersConfigured={health?.providers_configured ?? null}
            />
          </div>
        </header>

        {/* Scrollable Message List */}
        <div className="flex-1 overflow-y-auto">
          {loadingMessages ? (
            <div className="flex h-full items-center justify-center gap-2.5 text-sm text-zinc-400">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Loading conversation…</span>
            </div>
          ) : messages.length === 0 ? (
            <EmptyState
              provider={provider}
              onPickPrompt={(prompt) => handleSendMessage(prompt)}
            />
          ) : (
            <div className="mx-auto max-w-3xl space-y-5 px-3 py-6 sm:px-6 sm:py-8">
              {messages.map((msg) => (
                <MessageBubble
                  key={msg.id}
                  message={msg}
                  fallbackProvider={activeConversation?.provider || provider}
                />
              ))}
              {isSending && <TypingIndicator provider={provider} />}
              <div ref={messagesEndRef} />
            </div>
          )}
        </div>

        {/* Inline Error Banner */}
        {chatError && (
          <div className="px-3 pt-2 sm:px-6">
            <div
              role="alert"
              className="mx-auto flex max-w-3xl items-start justify-between gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200 sm:text-[13px]"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                <p className="leading-relaxed">{chatError}</p>
              </div>
              <button
                type="button"
                onClick={() => setChatError(null)}
                aria-label="Dismiss error"
                className="shrink-0 rounded p-0.5 text-rose-300 transition hover:bg-rose-500/20 hover:text-rose-100"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Composer */}
        <ChatInput
          value={inputValue}
          onChange={setInputValue}
          onSend={() => handleSendMessage()}
          isSending={isSending}
          disabled={loadingMessages}
          providerLabel={currentProviderInfo.label}
        />
      </main>
    </div>
  );
}
