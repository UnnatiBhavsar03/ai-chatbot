import { Sparkles, Zap } from "lucide-react";

const PROVIDERS = [
  {
    id: "gemini",
    label: "Gemini",
    icon: Sparkles,
    activeClass: "bg-sky-500/20 text-sky-200 ring-1 ring-sky-400/40 shadow-sm",
  },
  {
    id: "groq",
    label: "Groq",
    icon: Zap,
    activeClass: "bg-amber-500/20 text-amber-200 ring-1 ring-amber-400/40 shadow-sm",
  },
];

export default function ProviderSelector({
  value,
  onChange,
  disabled = false,
  providersConfigured = null,
}) {
  return (
    <div
      role="group"
      aria-label="Select AI provider"
      className="inline-flex items-center rounded-xl bg-zinc-900/90 p-1 ring-1 ring-white/10"
    >
      {PROVIDERS.map(({ id, label, icon: Icon, activeClass }) => {
        const isActive = value === id;
        const isConfigured =
          providersConfigured && typeof providersConfigured[id] === "boolean"
            ? providersConfigured[id]
            : true;

        return (
          <button
            key={id}
            type="button"
            disabled={disabled}
            onClick={() => onChange(id)}
            aria-pressed={isActive}
            title={
              isConfigured
                ? `Use ${label}`
                : `${label} API key is not configured on the backend`
            }
            className={`relative inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-all duration-150 sm:px-3 ${
              isActive
                ? activeClass
                : "text-zinc-400 hover:bg-white/5 hover:text-zinc-200"
            } disabled:cursor-not-allowed disabled:opacity-50`}
          >
            <Icon className="h-3.5 w-3.5" />
            <span>{label}</span>
            {!isConfigured && (
              <span
                className="h-1.5 w-1.5 rounded-full bg-rose-400"
                aria-label={`${label} unconfigured`}
              />
            )}
          </button>
        );
      })}
    </div>
  );
}
