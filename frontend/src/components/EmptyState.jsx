import { Code2, Lightbulb, Sparkles, Zap } from "lucide-react";
import { PROVIDER_META } from "../utils/format.js";

const SUGGESTIONS = [
  {
    icon: Lightbulb,
    title: "Explain a concept",
    prompt: "Explain how REST APIs work in simple terms with a quick example.",
  },
  {
    icon: Code2,
    title: "Write Python code",
    prompt: "Write a clean Python function to check if a string is a palindrome.",
  },
  {
    icon: Sparkles,
    title: "Brainstorm ideas",
    prompt: "Give me 3 portfolio project ideas combining React, Flask, and AI.",
  },
  {
    icon: Zap,
    title: "Debug faster",
    prompt: "What are the most common causes of CORS errors between React and Flask?",
  },
];

export default function EmptyState({ provider, onPickPrompt }) {
  const info = PROVIDER_META[provider] || PROVIDER_META.gemini;
  const Icon = provider === "groq" ? Zap : Sparkles;

  return (
    <div className="mx-auto flex h-full max-w-3xl flex-col items-center justify-center px-4 py-10 text-center">
      <div
        className={`mb-5 flex h-14 w-14 items-center justify-center rounded-2xl shadow-lg ${info.avatarClass}`}
      >
        <Icon className="h-7 w-7" />
      </div>

      <h1 className="text-2xl font-semibold tracking-tight text-zinc-100 sm:text-3xl">
        How can I help you today?
      </h1>
      <p className="mt-2 max-w-md text-sm text-zinc-400">
        Chatting with <span className="font-medium text-zinc-200">{info.description}</span>. Switch providers anytime from the top bar.
      </p>

      <div className="mt-8 grid w-full max-w-2xl grid-cols-1 gap-2.5 sm:grid-cols-2">
        {SUGGESTIONS.map(({ icon: ItemIcon, title, prompt }) => (
          <button
            key={title}
            type="button"
            onClick={() => onPickPrompt(prompt)}
            className="group flex flex-col items-start gap-1.5 rounded-2xl border border-white/[0.08] bg-zinc-900/60 p-4 text-left transition hover:border-white/20 hover:bg-zinc-800/70"
          >
            <div className="flex items-center gap-2 text-xs font-medium text-zinc-200">
              <ItemIcon className="h-3.5 w-3.5 text-zinc-400 transition group-hover:text-indigo-300" />
              <span>{title}</span>
            </div>
            <p className="line-clamp-2 text-xs leading-relaxed text-zinc-400">
              {prompt}
            </p>
          </button>
        ))}
      </div>
    </div>
  );
}
