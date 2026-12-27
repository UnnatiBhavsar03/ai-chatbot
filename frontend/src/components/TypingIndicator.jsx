import { Sparkles, Zap } from "lucide-react";
import { PROVIDER_META } from "../utils/format.js";

export default function TypingIndicator({ provider = "gemini" }) {
  const providerInfo = PROVIDER_META[provider] || PROVIDER_META.gemini;
  const Icon = provider === "groq" ? Zap : Sparkles;

  return (
    <div className="flex justify-start gap-2.5 sm:gap-3" role="status" aria-live="polite">
      <div
        className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full shadow-sm ${providerInfo.avatarClass}`}
      >
        <Icon className="h-4 w-4 animate-pulse" />
      </div>
      <div className="flex items-center gap-2.5 rounded-2xl rounded-tl-sm border border-white/[0.07] bg-zinc-900/75 px-4 py-3 text-sm text-zinc-300">
        <div className="flex items-center gap-1">
          <span className="typing-dot h-2 w-2 rounded-full bg-zinc-400" />
          <span className="typing-dot h-2 w-2 rounded-full bg-zinc-400" />
          <span className="typing-dot h-2 w-2 rounded-full bg-zinc-400" />
        </div>
        <span className="text-xs text-zinc-400">
          {providerInfo.label} is thinking…
        </span>
      </div>
    </div>
  );
}
