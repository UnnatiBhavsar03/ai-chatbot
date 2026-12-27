import { useEffect, useRef } from "react";
import { ArrowUp, Loader2 } from "lucide-react";

const MAX_MESSAGE_LENGTH = 10000;

export default function ChatInput({
  value,
  onChange,
  onSend,
  isSending,
  disabled,
  providerLabel,
}) {
  const textareaRef = useRef(null);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [value]);

  const trimmed = value.trim();
  const isOverLimit = value.length > MAX_MESSAGE_LENGTH;
  const canSend = Boolean(trimmed) && !isSending && !disabled && !isOverLimit;

  const handleKeyDown = (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      if (canSend) {
        onSend();
      }
    }
  };

  return (
    <div className="border-t border-white/[0.06] bg-[#18181b]/95 px-3 pt-3 pb-3 backdrop-blur-md sm:px-6 sm:pb-4">
      <div className="mx-auto max-w-3xl">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (canSend) onSend();
          }}
          className="relative flex items-end gap-2 rounded-2xl border border-white/10 bg-[#232329] px-3 py-2 shadow-lg shadow-black/25 transition focus-within:border-indigo-400/50 focus-within:ring-2 focus-within:ring-indigo-500/20"
        >
          <textarea
            ref={textareaRef}
            rows={1}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={isSending || disabled}
            placeholder={`Message ${providerLabel}…`}
            aria-label="Message input"
            className="max-h-[180px] min-h-[28px] flex-1 resize-none bg-transparent py-1 text-[15px] leading-relaxed text-zinc-100 placeholder-zinc-500 focus:outline-none disabled:opacity-60"
          />
          <button
            type="submit"
            disabled={!canSend}
            aria-label="Send message"
            title={isSending ? "Waiting for response…" : "Send message (Enter)"}
            className={`mb-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition ${
              canSend
                ? "bg-white text-zinc-950 shadow-sm hover:bg-zinc-200 active:scale-95"
                : "cursor-not-allowed bg-zinc-700/70 text-zinc-400"
            }`}
          >
            {isSending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <ArrowUp className="h-4 w-4 stroke-[2.5]" />
            )}
          </button>
        </form>

        <div className="mt-2 flex items-center justify-between px-1 text-[11px] text-zinc-500">
          <span>Enter to send • Shift+Enter for new line</span>
          {value.length > 8000 ? (
            <span className={isOverLimit ? "text-rose-400" : "text-amber-400"}>
              {value.length.toLocaleString()} / {MAX_MESSAGE_LENGTH.toLocaleString()}
            </span>
          ) : (
            <span className="hidden sm:inline">Powered by Flask &amp; MySQL</span>
          )}
        </div>
      </div>
    </div>
  );
}
