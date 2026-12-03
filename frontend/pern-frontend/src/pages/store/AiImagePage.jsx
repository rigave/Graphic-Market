import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Sparkles, Download, RefreshCw, AlertCircle } from "lucide-react";
import { aiApi } from "../../api/ai.api";
import { notify } from "../../lib/notify";
import PageHeader from "../../components/ui/PageHeader";
import Card from "../../components/ui/Card";
import Badge from "../../components/ui/Badge";
import Button, { buttonClass } from "../../components/ui/Button";

const EXAMPLE_PROMPTS = [
  "Diwali festival poster with golden diyas, flat vector style",
  "Minimalist geometric app icon on soft gradient background",
  "Isometric 3D SaaS analytics dashboard illustration",
  "Botanical coffee packaging pattern, warm earthy palette",
];

export default function AiImagePage() {
  const [prompt, setPrompt] = useState("");
  const [image, setImage] = useState("");
  const [usage, setUsage] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    aiApi.usage().then(setUsage).catch(() => {});
  }, []);

  const handleSubmit = async (event) => {
    event?.preventDefault?.();
    if (loading || prompt.trim().length < 3) return;
    setError("");
    setLoading(true);
    try {
      const data = await aiApi.image(prompt);
      setImage(data.image);
      setUsage((current) =>
        current
          ? { ...current, remaining: data.remaining, used: current.limit - data.remaining }
          : current
      );
      notify.success("Image generated");
    } catch (err) {
      setError(err.message);
      notify.error(err.message);
    } finally {
      setLoading(false);
    }
  };

  const noCredits = usage && usage.remaining <= 0;
  const nearLimit = prompt.length >= 450;

  return (
    <div className="container-page py-10 sm:py-12">
      <div className="mx-auto max-w-3xl space-y-6">
        <PageHeader
          title="AI image generator"
          subtitle="Describe what you want and we'll create it."
          actions={
            usage && (
              <Badge tone={usage.remaining > 0 ? "brand" : "warn"}>
                <Sparkles className="h-3.5 w-3.5" /> {usage.remaining}/
                {usage.limit} today
              </Badge>
            )
          }
        />

        <div className="flex flex-wrap gap-2">
          {EXAMPLE_PROMPTS.map((sample) => (
            <button
              key={sample}
              type="button"
              onClick={() => setPrompt(sample)}
              className="rounded-xl border border-line bg-surface px-3 py-1.5 text-left text-xs font-medium text-ink-600 transition-colors hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700 active:bg-brand-100"
            >
              {sample}
            </button>
          ))}
        </div>

        <Card>
          <form onSubmit={handleSubmit} className="space-y-4">
            <textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              rows={4}
              maxLength={500}
              placeholder="A colourful Diwali festival poster with golden diyas, flat vector style"
              className="w-full rounded-2xl border border-line-strong bg-surface p-4 text-sm text-ink-900 placeholder:text-ink-400 transition-[border-color,box-shadow] hover:border-ink-600 focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-100"
            />

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 text-xs">
                <span
                  className={
                    nearLimit
                      ? "font-medium text-accent-700"
                      : "text-ink-500"
                  }
                >
                  {prompt.length}/500
                </span>
                {noCredits && (
                  <span className="text-ink-500">
                    Daily limit reached.{" "}
                    <Link
                      to="/pricing"
                      className="font-medium text-brand-700 hover:underline"
                    >
                      Get more
                    </Link>
                  </span>
                )}
              </div>

              <Button
                type="submit"
                loading={loading}
                disabled={noCredits || prompt.trim().length < 3}
              >
                <Sparkles className="h-4 w-4" />
                {loading ? "Generating..." : "Generate"}
              </Button>
            </div>
          </form>
        </Card>

        {error && (
          <div className="flex items-start gap-2 rounded-card border border-danger-200 bg-danger-50 p-3 text-sm text-danger-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {loading ? (
          <div className="card aspect-square w-full bg-ink-100 motion-safe:animate-pulse" />
        ) : image ? (
          <div className="card p-3 motion-safe:animate-fade-up">
            <img src={image} alt={prompt} className="w-full rounded-xl" />
            <div className="mt-3 flex flex-wrap gap-2">
              <a
                href={image}
                download="ai-image.jpg"
                className={buttonClass({ variant: "secondary", size: "sm" })}
              >
                <Download className="h-4 w-4" /> Download
              </a>
              <Button
                variant="ghost"
                size="sm"
                onClick={handleSubmit}
                disabled={loading || noCredits}
              >
                <RefreshCw className="h-4 w-4" /> Regenerate
              </Button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
