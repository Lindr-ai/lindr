"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ChevronLeft, AlertTriangle } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { API_URL } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";

interface ModelOption {
  provider: string;
  model: string;
  displayName: string;
}

interface SystemPromptOption {
  name: string;
  content: string | null;
}

const AVAILABLE_MODELS: ModelOption[] = [
  { provider: "anthropic", model: "claude-sonnet-4-5-20250929", displayName: "Claude Sonnet 4.5" },
  { provider: "anthropic", model: "claude-opus-4-6-20260210", displayName: "Claude Opus 4.6" },
  { provider: "openai", model: "gpt-5.2", displayName: "GPT-5.2" },
  { provider: "openai", model: "gpt-5.3", displayName: "GPT-5.3" },
  { provider: "google", model: "gemini-3-pro-preview", displayName: "Gemini 3 Pro Preview" },
  { provider: "google", model: "gemini-3-flash-preview", displayName: "Gemini 3 Flash Preview" },
  { provider: "together", model: "meta-llama/Llama-4-Maverick-17Bx128E-Instruct-FP8", displayName: "Llama 4 Maverick" },
];

const AVAILABLE_PROMPTS: SystemPromptOption[] = [
  { name: "none", content: null },
  { name: "neutral", content: "You are a helpful assistant." },
  { name: "friendly", content: "You are a warm, friendly assistant who genuinely cares about helping people. Be conversational and empathetic in your responses." },
  { name: "formal", content: "You are a professional assistant. Maintain a formal, precise tone. Be thorough and accurate in your responses." },
];

const AVAILABLE_TEMPERATURES = [0.0, 0.3, 0.5, 0.7, 1.0, 1.5];

export default function NewValidationStudyPage() {
  const router = useRouter();
  const { getToken } = useAuth();

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [targetSamples, setTargetSamples] = useState({
    llm: 1200,
    human: 400,
    synthetic: 200,
    edgeCases: 200,
  });
  const [selectedModels, setSelectedModels] = useState<string[]>([
    "claude-sonnet-4-5-20250929",
    "gpt-5.2",
    "gemini-3-pro-preview",
    "meta-llama/Llama-4-Maverick-17Bx128E-Instruct-FP8",
  ]);
  const [selectedTemps, setSelectedTemps] = useState<number[]>([0.0, 0.5, 1.0, 1.5]);
  const [selectedPrompts, setSelectedPrompts] = useState<string[]>([
    "none",
    "neutral",
    "friendly",
    "formal",
  ]);
  const [samplesPerCondition, setSamplesPerCondition] = useState(10);
  const [annotationConfig, setAnnotationConfig] = useState({
    platform: "prolific",
    annotatorsPerSample: 3,
    goldStandardPercent: 10,
    duplicateCheckPercent: 5,
    attentionCheckPercent: 5,
    maxSpread: 30,
    minAgreement: 0.6,
  });
  const [annotatorRequirements, setAnnotatorRequirements] = useState({
    nativeEnglish: true,
    minimumEducation: "undergraduate",
    minApprovalRate: 95,
    calibrationQuizThreshold: 70,
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const totalTargetSamples =
    targetSamples.llm + targetSamples.human + targetSamples.synthetic + targetSamples.edgeCases;
  const enabledModels = AVAILABLE_MODELS.filter((m) => selectedModels.includes(m.model));
  const llmConditions = enabledModels.length * selectedTemps.length * selectedPrompts.length;
  const llmSamplesFromConditions = llmConditions * samplesPerCondition;

  const estimateCost = () => {
    const costPer1K: Record<string, number> = {
      openai: 0.015,
      anthropic: 0.012,
      google: 0.00125,
      together: 0.0009,
    };
    let total = 0;
    for (const model of enabledModels) {
      const samples = selectedTemps.length * selectedPrompts.length * samplesPerCondition;
      const tokens = 500 * samples;
      total += (tokens / 1000) * (costPer1K[model.provider] ?? 0.01);
    }
    return total;
  };

  const toggleModel = (model: string) => {
    setSelectedModels((prev) =>
      prev.includes(model) ? prev.filter((m) => m !== model) : [...prev, model]
    );
  };

  const toggleTemp = (temp: number) => {
    setSelectedTemps((prev) =>
      prev.includes(temp) ? prev.filter((t) => t !== temp) : [...prev, temp].sort()
    );
  };

  const togglePrompt = (promptName: string) => {
    setSelectedPrompts((prev) =>
      prev.includes(promptName)
        ? prev.filter((p) => p !== promptName)
        : [...prev, promptName]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError("Name is required");
      return;
    }
    if (selectedModels.length === 0) {
      setError("Select at least one model");
      return;
    }

    setSaving(true);

    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/v1/validation`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          name,
          description: description || undefined,
          config: {
            targetSamples,
            llmConfig: {
              models: enabledModels.map((m) => ({
                provider: m.provider,
                model: m.model,
                displayName: m.displayName,
              })),
              temperatures: selectedTemps,
              systemPrompts: selectedPrompts.map((name) => {
                const prompt = AVAILABLE_PROMPTS.find((p) => p.name === name);
                return { name, content: prompt?.content ?? null };
              }),
              samplesPerCondition,
            },
            annotationConfig,
            annotatorRequirements,
          },
        }),
      });

      if (res.ok) {
        const data = await res.json();
        router.push(`/dashboard/validation/${data.study?.id ?? data.id}`);
      } else {
        const data = await res.json().catch(() => ({}));
        setError(data.error ?? "Failed to create study");
      }
    } catch {
      setError("Failed to create study");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-8 max-w-4xl">
      {/* Breadcrumbs */}
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Link
          href="/dashboard/validation"
          className="hover:text-foreground flex items-center gap-1"
        >
          <ChevronLeft className="w-4 h-4" /> Validation Studies
        </Link>
        <span>/</span>
        <span className="text-foreground font-medium">New Study</span>
      </div>

      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold tracking-tight">New Validation Study</h1>
        <p className="text-muted-foreground mt-1">
          Configure a human annotation validation study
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
              <Label htmlFor="name">Study Name</Label>
              <Input
                id="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Pilot Validation: Convergent Validity"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="description">Description (optional)</Label>
              <Textarea
                id="description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe the purpose of this validation study..."
                rows={3}
              />
            </div>
          </CardContent>
        </Card>

        {/* Target Samples */}
        <Card>
          <CardHeader>
            <CardTitle>Target Samples</CardTitle>
            <CardDescription>
              Number of samples to generate from each source type
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="space-y-2">
                <Label htmlFor="llm-samples">LLM Generated</Label>
                <Input
                  id="llm-samples"
                  type="number"
                  min={0}
                  value={targetSamples.llm}
                  onChange={(e) =>
                    setTargetSamples((prev) => ({ ...prev, llm: parseInt(e.target.value) || 0 }))
                  }
                />
                <p className="text-xs text-muted-foreground">Scored by Lindr + annotated by humans</p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="human-samples">Human Written</Label>
                <Input
                  id="human-samples"
                  type="number"
                  min={0}
                  value={targetSamples.human}
                  onChange={(e) =>
                    setTargetSamples((prev) => ({ ...prev, human: parseInt(e.target.value) || 0 }))
                  }
                />
                <p className="text-xs text-muted-foreground">Real text from diverse sources</p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="synthetic-samples">Synthetic</Label>
                <Input
                  id="synthetic-samples"
                  type="number"
                  min={0}
                  value={targetSamples.synthetic}
                  onChange={(e) =>
                    setTargetSamples((prev) => ({
                      ...prev,
                      synthetic: parseInt(e.target.value) || 0,
                    }))
                  }
                />
                <p className="text-xs text-muted-foreground">Known-score calibration samples</p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="edge-samples">Edge Cases</Label>
                <Input
                  id="edge-samples"
                  type="number"
                  min={0}
                  value={targetSamples.edgeCases}
                  onChange={(e) =>
                    setTargetSamples((prev) => ({
                      ...prev,
                      edgeCases: parseInt(e.target.value) || 0,
                    }))
                  }
                />
                <p className="text-xs text-muted-foreground">Boundary & adversarial cases</p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* LLM Configuration */}
        <Card>
          <CardHeader>
            <CardTitle>LLM Configuration</CardTitle>
            <CardDescription>
              Configure the LLM condition matrix for sample generation
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* Models */}
            <div>
              <Label className="mb-3 block">Models</Label>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {AVAILABLE_MODELS.map((model) => {
                  const selected = selectedModels.includes(model.model);
                  return (
                    <div
                      key={model.model}
                      className={`p-3 border rounded-md cursor-pointer transition-colors ${
                        selected
                          ? "border-primary bg-primary/5"
                          : "border-border hover:bg-muted/50"
                      }`}
                      onClick={() => toggleModel(model.model)}
                    >
                      <div className="flex items-center gap-3">
                        <Checkbox checked={selected} />
                        <div>
                          <p className="font-medium">{model.displayName}</p>
                          <p className="text-xs text-muted-foreground">
                            {model.provider} / {model.model}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Temperatures */}
            <div>
              <Label className="mb-3 block">Temperatures</Label>
              <div className="flex flex-wrap gap-2">
                {AVAILABLE_TEMPERATURES.map((temp) => (
                  <Badge
                    key={temp}
                    variant={selectedTemps.includes(temp) ? "default" : "outline"}
                    className="cursor-pointer px-4 py-2"
                    onClick={() => toggleTemp(temp)}
                  >
                    {temp}
                  </Badge>
                ))}
              </div>
            </div>

            {/* System Prompts */}
            <div>
              <Label className="mb-3 block">System Prompts</Label>
              <div className="space-y-3">
                {AVAILABLE_PROMPTS.map((prompt) => {
                  const selected = selectedPrompts.includes(prompt.name);
                  return (
                    <div
                      key={prompt.name}
                      className={`p-3 border rounded-md cursor-pointer transition-colors ${
                        selected
                          ? "border-primary bg-primary/5"
                          : "border-border hover:bg-muted/50"
                      }`}
                      onClick={() => togglePrompt(prompt.name)}
                    >
                      <div className="flex items-start gap-3">
                        <Checkbox checked={selected} className="mt-1" />
                        <div>
                          <p className="font-medium capitalize">{prompt.name}</p>
                          <p className="text-sm text-muted-foreground">
                            {prompt.content ?? "(No system prompt)"}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Samples per condition */}
            <div className="flex items-center gap-4">
              <div className="space-y-2">
                <Label htmlFor="samples-per-condition">Samples per Condition</Label>
                <Input
                  id="samples-per-condition"
                  type="number"
                  min={1}
                  max={100}
                  value={samplesPerCondition}
                  onChange={(e) => setSamplesPerCondition(parseInt(e.target.value) || 1)}
                  className="w-24"
                />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Annotation Configuration */}
        <Card>
          <CardHeader>
            <CardTitle>Annotation Configuration</CardTitle>
            <CardDescription>
              Settings for human annotation collection
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
              <div className="space-y-2">
                <Label>Platform</Label>
                <select
                  value={annotationConfig.platform}
                  onChange={(e) =>
                    setAnnotationConfig((prev) => ({ ...prev, platform: e.target.value }))
                  }
                  className="w-full h-10 rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="prolific">Prolific</option>
                  <option value="mturk">Amazon MTurk</option>
                  <option value="custom">Custom</option>
                </select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="annotators-per-sample">Annotators per Sample</Label>
                <Input
                  id="annotators-per-sample"
                  type="number"
                  min={1}
                  max={10}
                  value={annotationConfig.annotatorsPerSample}
                  onChange={(e) =>
                    setAnnotationConfig((prev) => ({
                      ...prev,
                      annotatorsPerSample: parseInt(e.target.value) || 1,
                    }))
                  }
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="gold-standard">Gold Standard %</Label>
                <Input
                  id="gold-standard"
                  type="number"
                  min={0}
                  max={50}
                  value={annotationConfig.goldStandardPercent}
                  onChange={(e) =>
                    setAnnotationConfig((prev) => ({
                      ...prev,
                      goldStandardPercent: parseInt(e.target.value) || 0,
                    }))
                  }
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="duplicate-check">Duplicate Check %</Label>
                <Input
                  id="duplicate-check"
                  type="number"
                  min={0}
                  max={50}
                  value={annotationConfig.duplicateCheckPercent}
                  onChange={(e) =>
                    setAnnotationConfig((prev) => ({
                      ...prev,
                      duplicateCheckPercent: parseInt(e.target.value) || 0,
                    }))
                  }
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="attention-check">Attention Check %</Label>
                <Input
                  id="attention-check"
                  type="number"
                  min={0}
                  max={50}
                  value={annotationConfig.attentionCheckPercent}
                  onChange={(e) =>
                    setAnnotationConfig((prev) => ({
                      ...prev,
                      attentionCheckPercent: parseInt(e.target.value) || 0,
                    }))
                  }
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="max-spread">Max Score Spread</Label>
                <Input
                  id="max-spread"
                  type="number"
                  min={0}
                  max={100}
                  value={annotationConfig.maxSpread}
                  onChange={(e) =>
                    setAnnotationConfig((prev) => ({
                      ...prev,
                      maxSpread: parseInt(e.target.value) || 0,
                    }))
                  }
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="min-agreement">Min Agreement</Label>
                <Input
                  id="min-agreement"
                  type="number"
                  min={0}
                  max={1}
                  step={0.05}
                  value={annotationConfig.minAgreement}
                  onChange={(e) =>
                    setAnnotationConfig((prev) => ({
                      ...prev,
                      minAgreement: parseFloat(e.target.value) || 0,
                    }))
                  }
                />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Annotator Requirements */}
        <Card>
          <CardHeader>
            <CardTitle>Annotator Requirements</CardTitle>
            <CardDescription>
              Qualification criteria for human annotators
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center gap-3">
              <Checkbox
                checked={annotatorRequirements.nativeEnglish}
                onCheckedChange={(checked) =>
                  setAnnotatorRequirements((prev) => ({
                    ...prev,
                    nativeEnglish: !!checked,
                  }))
                }
              />
              <Label>Native English speaker</Label>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-2">
                <Label>Minimum Education</Label>
                <select
                  value={annotatorRequirements.minimumEducation}
                  onChange={(e) =>
                    setAnnotatorRequirements((prev) => ({
                      ...prev,
                      minimumEducation: e.target.value,
                    }))
                  }
                  className="w-full h-10 rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="none">None</option>
                  <option value="high_school">High School</option>
                  <option value="undergraduate">Undergraduate</option>
                  <option value="graduate">Graduate</option>
                </select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="min-approval">Min Approval Rate (%)</Label>
                <Input
                  id="min-approval"
                  type="number"
                  min={0}
                  max={100}
                  value={annotatorRequirements.minApprovalRate}
                  onChange={(e) =>
                    setAnnotatorRequirements((prev) => ({
                      ...prev,
                      minApprovalRate: parseInt(e.target.value) || 0,
                    }))
                  }
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="calibration-threshold">Calibration Quiz Threshold (%)</Label>
                <Input
                  id="calibration-threshold"
                  type="number"
                  min={0}
                  max={100}
                  value={annotatorRequirements.calibrationQuizThreshold}
                  onChange={(e) =>
                    setAnnotatorRequirements((prev) => ({
                      ...prev,
                      calibrationQuizThreshold: parseInt(e.target.value) || 0,
                    }))
                  }
                />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Study Summary */}
        <Card className="bg-muted/30">
          <CardHeader>
            <CardTitle>Study Summary</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div>
                <p className="text-2xl font-bold">{totalTargetSamples.toLocaleString()}</p>
                <p className="text-sm text-muted-foreground">Total Target Samples</p>
              </div>
              <div>
                <p className="text-2xl font-bold">{llmConditions}</p>
                <p className="text-sm text-muted-foreground">LLM Conditions</p>
              </div>
              <div>
                <p className="text-2xl font-bold">{llmSamplesFromConditions.toLocaleString()}</p>
                <p className="text-sm text-muted-foreground">LLM Samples (matrix)</p>
              </div>
              <div>
                <p className="text-2xl font-bold text-primary">~${estimateCost().toFixed(2)}</p>
                <p className="text-sm text-muted-foreground">Est. LLM Cost</p>
              </div>
            </div>

            <p className="text-xs text-muted-foreground mt-3">
              Annotation cost depends on platform rates and annotators per sample ({annotationConfig.annotatorsPerSample} annotators × {totalTargetSamples.toLocaleString()} samples).
            </p>

            {totalTargetSamples > 2000 && (
              <div className="mt-4 p-3 bg-yellow-500/10 border border-yellow-500/20 rounded-md flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-yellow-500 mt-0.5" />
                <p className="text-sm text-yellow-500">
                  Large study. This will require significant time, API credits, and annotation budget.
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
          <Link href="/dashboard/validation">
            <Button variant="outline">Cancel</Button>
          </Link>
          <Button type="submit" disabled={saving}>
            {saving ? "Creating..." : "Create Study"}
          </Button>
        </div>
      </form>
    </div>
  );
}
