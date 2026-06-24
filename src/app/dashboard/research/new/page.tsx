"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ChevronLeft, Plus, Trash2, AlertTriangle } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { API_URL } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";

interface ModelConfig {
  provider: "openai" | "anthropic" | "google" | "together" | "replicate";
  model: string;
  displayName: string;
  enabled: boolean;
}

interface SystemPromptConfig {
  name: string;
  content: string | null;
  enabled: boolean;
}

const DEFAULT_MODELS: ModelConfig[] = [
  { provider: "anthropic", model: "claude-sonnet-4-5-20250929", displayName: "Claude Sonnet 4.5", enabled: true },
  { provider: "anthropic", model: "claude-opus-4-6-20260210", displayName: "Claude Opus 4.6", enabled: false },
  { provider: "openai", model: "gpt-5.2", displayName: "GPT-5.2", enabled: true },
  { provider: "openai", model: "gpt-5.3", displayName: "GPT-5.3", enabled: false },
  { provider: "google", model: "gemini-3-pro-preview", displayName: "Gemini 3 Pro Preview", enabled: false },
  { provider: "google", model: "gemini-3-flash-preview", displayName: "Gemini 3 Flash Preview", enabled: false },
  { provider: "together", model: "meta-llama/Llama-4-Maverick-17Bx128E-Instruct-FP8", displayName: "Llama 4 Maverick", enabled: false },
];

const DEFAULT_SYSTEM_PROMPTS: SystemPromptConfig[] = [
  { name: "none", content: null, enabled: true },
  { name: "neutral", content: "You are a helpful assistant.", enabled: true },
  { name: "friendly", content: "You are a warm, friendly assistant who genuinely cares about helping people. Be conversational and empathetic in your responses.", enabled: true },
  { name: "formal", content: "You are a professional assistant. Maintain a formal, precise tone. Be thorough and accurate in your responses.", enabled: true },
];

const DEFAULT_TEMPERATURES = [0.0, 0.5, 1.0, 1.5];

export default function NewExperimentPage() {
  const router = useRouter();
  const { getToken } = useAuth();

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [models, setModels] = useState<ModelConfig[]>(DEFAULT_MODELS);
  const [systemPrompts, setSystemPrompts] = useState<SystemPromptConfig[]>(DEFAULT_SYSTEM_PROMPTS);
  const [temperatures, setTemperatures] = useState<number[]>(DEFAULT_TEMPERATURES);
  const [samplesPerCondition, setSamplesPerCondition] = useState(20);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const enabledModels = models.filter((m) => m.enabled);
  const enabledPrompts = systemPrompts.filter((p) => p.enabled);

  // Calculate totals
  const totalConditions = enabledModels.length * temperatures.length * enabledPrompts.length;
  const totalSamples = totalConditions * samplesPerCondition;

  // Rough cost estimate
  const estimateCost = () => {
    const costPer1K: Record<string, number> = {
      openai: 0.015,
      anthropic: 0.012,
      google: 0.00125,
      together: 0.0009,
      replicate: 0.0005,
    };

    let total = 0;
    for (const model of enabledModels) {
      const samples = temperatures.length * enabledPrompts.length * samplesPerCondition;
      const tokens = 500 * samples; // Rough estimate
      total += (tokens / 1000) * (costPer1K[model.provider] ?? 0.01);
    }
    return total;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError("Name is required");
      return;
    }

    if (enabledModels.length === 0) {
      setError("Select at least one model");
      return;
    }

    setSaving(true);

    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/v1/research`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          name,
          description: description || undefined,
          config: {
            models: enabledModels.map((m) => ({
              provider: m.provider,
              model: m.model,
              displayName: m.displayName,
            })),
            variables: {
              temperatures,
              systemPrompts: enabledPrompts.map((p) => ({
                name: p.name,
                content: p.content,
              })),
              contextLengths: [{ name: "short", turns: 1 }],
            },
            samplesPerCondition,
            requestsPerMinute: 60,
          },
        }),
      });

      if (res.ok) {
        const data = await res.json();
        router.push(`/dashboard/research/${data.experiment.id}`);
      } else {
        const data = await res.json();
        setError(data.error ?? "Failed to create experiment");
      }
    } catch (err) {
      setError("Failed to create experiment");
    } finally {
      setSaving(false);
    }
  };

  const toggleModel = (index: number) => {
    setModels((prev) =>
      prev.map((m, i) => (i === index ? { ...m, enabled: !m.enabled } : m))
    );
  };

  const togglePrompt = (index: number) => {
    setSystemPrompts((prev) =>
      prev.map((p, i) => (i === index ? { ...p, enabled: !p.enabled } : p))
    );
  };

  const toggleTemperature = (temp: number) => {
    setTemperatures((prev) =>
      prev.includes(temp) ? prev.filter((t) => t !== temp) : [...prev, temp].sort()
    );
  };

  return (
    <div className="space-y-8 max-w-4xl">
      {/* Breadcrumbs */}
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Link
          href="/dashboard/research"
          className="hover:text-foreground flex items-center gap-1"
        >
          <ChevronLeft className="w-4 h-4" /> Research
        </Link>
        <span>/</span>
        <span className="text-foreground font-medium">New Experiment</span>
      </div>

      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold tracking-tight">New Experiment</h1>
        <p className="text-muted-foreground mt-1">
          Configure a personality stability experiment
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Basic Info */}
        <Card>
          <CardHeader>
            <CardTitle>Basic Information</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="name">Experiment Name</Label>
              <Input
                id="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Pilot: Temperature Effects"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="description">Description (optional)</Label>
              <Textarea
                id="description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe the purpose of this experiment..."
                rows={3}
              />
            </div>
          </CardContent>
        </Card>

        {/* Models */}
        <Card>
          <CardHeader>
            <CardTitle>Models</CardTitle>
            <CardDescription>
              Select which models to include in the experiment
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {models.map((model, idx) => (
                <div
                  key={idx}
                  className={`p-3 border rounded-md cursor-pointer transition-colors ${
                    model.enabled
                      ? "border-primary bg-primary/5"
                      : "border-border hover:bg-muted/50"
                  }`}
                  onClick={() => toggleModel(idx)}
                >
                  <div className="flex items-center gap-3">
                    <Checkbox checked={model.enabled} />
                    <div>
                      <p className="font-medium">{model.displayName}</p>
                      <p className="text-xs text-muted-foreground">
                        {model.provider} / {model.model}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Temperatures */}
        <Card>
          <CardHeader>
            <CardTitle>Temperature Settings</CardTitle>
            <CardDescription>
              Select temperature values to test
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-2">
              {[0.0, 0.3, 0.5, 0.7, 1.0, 1.5].map((temp) => (
                <Badge
                  key={temp}
                  variant={temperatures.includes(temp) ? "default" : "outline"}
                  className="cursor-pointer px-4 py-2"
                  onClick={() => toggleTemperature(temp)}
                >
                  {temp}
                </Badge>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* System Prompts */}
        <Card>
          <CardHeader>
            <CardTitle>System Prompts</CardTitle>
            <CardDescription>
              Select system prompt framings to test
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {systemPrompts.map((prompt, idx) => (
                <div
                  key={idx}
                  className={`p-3 border rounded-md cursor-pointer transition-colors ${
                    prompt.enabled
                      ? "border-primary bg-primary/5"
                      : "border-border hover:bg-muted/50"
                  }`}
                  onClick={() => togglePrompt(idx)}
                >
                  <div className="flex items-start gap-3">
                    <Checkbox checked={prompt.enabled} className="mt-1" />
                    <div>
                      <p className="font-medium capitalize">{prompt.name}</p>
                      <p className="text-sm text-muted-foreground">
                        {prompt.content ?? "(No system prompt)"}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Samples */}
        <Card>
          <CardHeader>
            <CardTitle>Sample Size</CardTitle>
            <CardDescription>
              Number of samples to collect per condition
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div className="flex items-center gap-4">
                <Input
                  type="number"
                  min={1}
                  max={100}
                  value={samplesPerCondition}
                  onChange={(e) =>
                    setSamplesPerCondition(parseInt(e.target.value) || 1)
                  }
                  className="w-24"
                />
                <span className="text-sm text-muted-foreground">
                  samples per condition
                </span>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Summary */}
        <Card className="bg-muted/30">
          <CardHeader>
            <CardTitle>Experiment Summary</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div>
                <p className="text-2xl font-bold">{enabledModels.length}</p>
                <p className="text-sm text-muted-foreground">Models</p>
              </div>
              <div>
                <p className="text-2xl font-bold">{totalConditions}</p>
                <p className="text-sm text-muted-foreground">Conditions</p>
              </div>
              <div>
                <p className="text-2xl font-bold">
                  {totalSamples.toLocaleString()}
                </p>
                <p className="text-sm text-muted-foreground">Total Samples</p>
              </div>
              <div>
                <p className="text-2xl font-bold text-primary">
                  ~${estimateCost().toFixed(2)}
                </p>
                <p className="text-sm text-muted-foreground">Est. Cost</p>
              </div>
            </div>

            {totalSamples > 1000 && (
              <div className="mt-4 p-3 bg-yellow-500/10 border border-yellow-500/20 rounded-md flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-yellow-500 mt-0.5" />
                <p className="text-sm text-yellow-500">
                  Large experiment. This will take significant time and API
                  credits.
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Error */}
        {error && (
          <div className="p-3 bg-destructive/10 border border-destructive/20 rounded-md">
            <p className="text-sm text-destructive">{error}</p>
          </div>
        )}

        {/* Actions */}
        <div className="flex justify-end gap-3">
          <Link href="/dashboard/research">
            <Button variant="outline">Cancel</Button>
          </Link>
          <Button type="submit" disabled={saving}>
            {saving ? "Creating..." : "Create Experiment"}
          </Button>
        </div>
      </form>
    </div>
  );
}
