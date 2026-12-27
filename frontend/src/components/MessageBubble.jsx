import { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Check, Copy, Sparkles, User, Zap } from "lucide-react";
import { formatMessageTime, PROVIDER_META } from "../utils/format.js";

function CodeBlock({ className, children, ...props }) {
  const [copied, setCopied] = useState(false);
  const match = /language-(\w+)/.exec(className || "");
  const rawText = String(children);
  const isBlock = Boolean(match) || rawText.includes("\n");
  const codeText = rawText.replace(/\n$/, "");

  if (!isBlock) {
    return (
      <code className={className} {...props}>
        {children}
      </code>
    );
  }

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(codeText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API may be unavailable in non-secure contexts
    }
  };

  return (
    <div className="my-3 overflow-hidden rounded-xl border border-white/10 bg-[#0d0d10]">
      <div className="flex items-center justify-between border-b border-white/10 bg-white/[0.03] px-3.5 py-1.5 text-[11px] text-zinc-400">
        <span className="font-mono uppercase tracking-wide">
          {match ? match[1] : "code"}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-zinc-400 transition hover:bg-white/10 hover:text-zinc-100"
        >
          {copied ? (
            <>
              <Check className="h-3 w-3 text-emerald-400" />
              <span className="text-emerald-300">Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3 w-3" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <pre className="overflow-x-auto p-3.5 text-[13px] leading-relaxed">
        <code className="font-mono text-zinc-200" {...props}>
          {codeText}
        </code>
      </pre>
    </div>
  );
}

export default function MessageBubble({ message, fallbackProvider = "gemini" }) {
  const [copiedReply, setCopiedReply] = useState(false);
  const isUser = message.role === "user";
  const providerKey = message.provider || fallbackProvider;
  const providerInfo = PROVIDER_META[providerKey] || PROVIDER_META.gemini;
  const ProviderIcon = providerKey === "groq" ? Zap : Sparkles;

  const handleCopyMessage = async () => {
    try {
      await navigator.clipboard.writeText(message.content || "");
      setCopiedReply(true);
      setTimeout(() => setCopiedReply(false), 1800);
    } catch {
      // Ignore clipboard failures gracefully
    }
  };

  if (isUser) {
    return (
      <div className="flex justify-end gap-2.5 sm:gap-3">
        <div className="max-w-[85%] sm:max-w-[75%]">
          <div className="rounded-2xl rounded-tr-sm bg-[#2b2d36] px-4 py-2.5 text-[15px] leading-relaxed text-zinc-100 shadow-sm ring-1 ring-white/[0.06] whitespace-pre-wrap break-words">
            {message.content}
          </div>
          {message.created_at && (
            <p className="mt-1 pr-1 text-right text-[10px] text-zinc-500">
              {formatMessageTime(message.created_at)}
            </p>
          )}
        </div>
        <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-zinc-700/80 text-zinc-200 ring-1 ring-white/10">
          <User className="h-4 w-4" />
        </div>
      </div>
    );
  }

  return (
    <div className="group flex justify-start gap-2.5 sm:gap-3">
      <div
        className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full shadow-sm ${providerInfo.avatarClass}`}
      >
        <ProviderIcon className="h-4 w-4" />
      </div>

      <div className="min-w-0 max-w-[88%] flex-1 sm:max-w-[82%]">
        <div className="rounded-2xl rounded-tl-sm border border-white/[0.07] bg-zinc-900/75 px-4 py-3 shadow-sm">
          <div className="markdown-body">
            <ReactMarkdown
              remarkPlugins={[remarkGfm]}
              components={{
                code: CodeBlock,
              }}
            >
              {message.content}
            </ReactMarkdown>
          </div>
        </div>

        <div className="mt-1 flex items-center gap-2 pl-1 text-[10px] text-zinc-500">
          <span className="font-medium text-zinc-400">
            {message.model || providerInfo.label}
          </span>
          {message.created_at && (
            <>
              <span>•</span>
              <span>{formatMessageTime(message.created_at)}</span>
            </>
          )}
          <button
            type="button"
            onClick={handleCopyMessage}
            title="Copy response"
            className="ml-1 inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-zinc-500 opacity-100 transition hover:bg-white/10 hover:text-zinc-200 sm:opacity-0 sm:group-hover:opacity-100"
          >
            {copiedReply ? (
              <>
                <Check className="h-3 w-3 text-emerald-400" />
                <span className="text-emerald-300">Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3 w-3" />
                <span>Copy</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
