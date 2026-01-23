"use client";

import { useState, useEffect, Suspense, useCallback } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Upload, Save, Loader2 } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { API_URL } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { Dataset, Checkpoint } from "@/types/evals";

interface Persona {
  id: string;
  name: string;
}

interface Monitor {
  id: string;
  name: string;
}

function NewEvalForm() {
  const { getToken } = useAuth();
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Form state
  const [name, setName] = useState("");
  const [personaId, setPersonaId] = useState("");
  const [context, setContext] = useState<string>("professional");
  const [dataSource, setDataSource] = useState<"dataset" | "manual">("dataset");
  const [datasetId, setDatasetId] = useState("");
  const [manualSamples, setManualSamples] = useState("");
  const [monitorId, setMonitorId] = useState("");
  const [checkpointId, setCheckpointId] = useState("");

  // Dropdown data
  const [personas, setPersonas] = useState<Persona[]>([]);
  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [monitors, setMonitors] = useState<Monitor[]>([]);
  const [checkpoints, setCheckpoints] = useState<Checkpoint[]>([]);
  const [loadingDropdowns, setLoadingDropdowns] = useState(true);

  // File upload state
  const [fileName, setFileName] = useState<string | null>(null);

  const fetchDropdownData = useCallback(async () => {
    try {
      const token = await getToken();
      const headers: HeadersInit = token ? { Authorization: `Bearer ${token}` } : {};

      const [personasRes, datasetsRes, monitorsRes, checkpointsRes] =
        await Promise.all([
          fetch(`${API_URL}/v1/personas`, { headers }),
          fetch(`${API_URL}/v1/datasets`, { headers }),
          fetch(`${API_URL}/v1/monitors`, { headers }),
          fetch(`${API_URL}/v1/checkpoints`, { headers }),
        ]);

      if (personasRes.ok) {
        const data = await personasRes.json();
        setPersonas(data.personas || []);
      }
      if (datasetsRes.ok) {
        const data = await datasetsRes.json();
        setDatasets(data.datasets || []);
      }
      if (monitorsRes.ok) {
        const data = await monitorsRes.json();
        setMonitors(data.monitors || []);
      }
      if (checkpointsRes.ok) {
        const data = await checkpointsRes.json();
        setCheckpoints(data.checkpoints || []);
      }
    } catch (err) {
      console.error("Error fetching dropdown data:", err);
    } finally {
      setLoadingDropdowns(false);
    }
  }, [getToken]);

  useEffect(() => {
    fetchDropdownData();
  }, [fetchDropdownData]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const content = event.target?.result as string;
        // Validate JSON
        JSON.parse(content);
        setManualSamples(content);
        setError(null);
      } catch {
        setError("Invalid JSON file. Please upload a valid JSON file.");
        setManualSamples("");
      }
    };
    reader.readAsText(file);
  };

  const validateSamples = (jsonString: string): boolean => {
    try {
      const parsed = JSON.parse(jsonString);
      if (!Array.isArray(parsed)) {
        setError("Samples must be an array");
        return false;
      }
      if (parsed.length === 0) {
        setError("Samples array cannot be empty");
        return false;
      }
      for (const sample of parsed) {
        if (!sample.id || typeof sample.id !== "string") {
          setError("Each sample must have a string 'id' field");
          return false;
        }
        if (!sample.content && !sample.messages) {
          setError("Each sample must have 'content' or 'messages' field");
          return false;
        }
      }
      return true;
    } catch {
      setError("Invalid JSON format");
      return false;
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError("Name is required");
      return;
    }
    if (!personaId) {
      setError("Persona is required");
      return;
    }

    if (dataSource === "dataset" && !datasetId) {
      setError("Please select a dataset");
      return;
    }

    if (dataSource === "manual") {
      if (!manualSamples.trim()) {
        setError("Please provide samples JSON");
        return;
      }
      if (!validateSamples(manualSamples)) {
        return;
      }
    }

    setSaving(true);

    try {
      const token = await getToken();

      const body: Record<string, unknown> = {
        name: name.trim(),
        personaId,
        context,
      };

      if (dataSource === "dataset") {
        body.datasetId = datasetId;
      } else {
        body.samples = JSON.parse(manualSamples);
      }

      if (monitorId) {
        body.monitorId = monitorId;
      }
      if (checkpointId) {
        body.checkpointId = checkpointId;
      }

      const res = await fetch(`${API_URL}/v1/evals/batch`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(body),
      });

      if (res.ok) {
        const data = await res.json();
        router.push(`/dashboard/evals/${data.evalRun.id}`);
      } else {
        const data = await res.json();
        setError(data.error || "Failed to create evaluation");
      }
    } catch (err) {
      console.error("Error creating eval:", err);
      setError("Failed to create evaluation");
    } finally {
      setSaving(false);
    }
  };

  const canSubmit =
    name.trim() &&
    personaId &&
    ((dataSource === "dataset" && datasetId) ||
      (dataSource === "manual" && manualSamples.trim()));

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Link href="/dashboard/evals">
          <Button variant="ghost" size="icon">
            <ArrowLeft className="w-4 h-4" />
          </Button>
        </Link>
        <div>
          <h1 className="text-2xl font-bold">Run Evaluation</h1>
          <p className="text-muted-foreground">
            Evaluate LLM responses against a target persona.
          </p>
        </div>
      </div>

      {error && (
        <div className="p-4 bg-destructive/10 border border-destructive/20 rounded-sm text-destructive text-sm">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Basic Info */}
        <Card>
          <CardHeader>
            <CardTitle>Basic Information</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="name">Name *</Label>
              <Input
                id="name"
                placeholder="e.g., Support Bot v2.1 Evaluation"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="persona">Target Persona *</Label>
              <Select value={personaId} onValueChange={setPersonaId}>
                <SelectTrigger>
                  <SelectValue
                    placeholder={
                      loadingDropdowns ? "Loading..." : "Select a persona"
                    }
                  />
                </SelectTrigger>
                <SelectContent>
                  {personas.map((persona) => (
                    <SelectItem key={persona.id} value={persona.id}>
                      {persona.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="context">Evaluation Context *</Label>
              <Select value={context} onValueChange={setContext}>
                <SelectTrigger>
                  <SelectValue placeholder="Select context" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="professional">Professional</SelectItem>
                  <SelectItem value="casual">Casual</SelectItem>
                  <SelectItem value="customer_support">Customer Support</SelectItem>
                  <SelectItem value="sales">Sales</SelectItem>
                  <SelectItem value="technical">Technical</SelectItem>
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                The context affects how personality traits are interpreted.
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Data Source */}
        <Card>
          <CardHeader>
            <CardTitle>Evaluation Data</CardTitle>
          </CardHeader>
          <CardContent>
            <Tabs
              value={dataSource}
              onValueChange={(v) => setDataSource(v as "dataset" | "manual")}
            >
              <TabsList className="mb-4">
                <TabsTrigger value="dataset">Use Dataset</TabsTrigger>
                <TabsTrigger value="manual">Manual Input</TabsTrigger>
              </TabsList>

              <TabsContent value="dataset" className="space-y-4">
                <div className="space-y-2">
                  <Label>Select Dataset</Label>
                  <Select value={datasetId} onValueChange={setDatasetId}>
                    <SelectTrigger>
                      <SelectValue
                        placeholder={
                          loadingDropdowns
                            ? "Loading..."
                            : datasets.length === 0
                            ? "No datasets available"
                            : "Select a dataset"
                        }
                      />
                    </SelectTrigger>
                    <SelectContent>
                      {datasets.map((dataset) => (
                        <SelectItem key={dataset.id} value={dataset.id}>
                          {dataset.name} ({dataset.promptCount} prompts)
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {datasets.length === 0 && !loadingDropdowns && (
                    <p className="text-sm text-muted-foreground">
                      No datasets yet.{" "}
                      <Link
                        href="/dashboard/datasets/new"
                        className="text-primary hover:underline"
                      >
                        Create one
                      </Link>
                    </p>
                  )}
                </div>
              </TabsContent>

              <TabsContent value="manual" className="space-y-4">
                <div className="space-y-2">
                  <Label>Upload JSON File</Label>
                  <div className="flex items-center gap-4">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() =>
                        document.getElementById("file-upload")?.click()
                      }
                    >
                      <Upload className="w-4 h-4 mr-2" />
                      Choose File
                    </Button>
                    {fileName && (
                      <span className="text-sm text-muted-foreground">
                        {fileName}
                      </span>
                    )}
                    <input
                      id="file-upload"
                      type="file"
                      accept=".json"
                      onChange={handleFileUpload}
                      className="hidden"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="samples">Or Paste JSON</Label>
                  <Textarea
                    id="samples"
                    placeholder={`[
  {
    "id": "sample-1",
    "content": "The response to evaluate...",
    "messages": [
      { "role": "user", "content": "Hello" },
      { "role": "assistant", "content": "Hi there!" }
    ]
  }
]`}
                    value={manualSamples}
                    onChange={(e) => {
                      setManualSamples(e.target.value);
                      setFileName(null);
                    }}
                    rows={10}
                    className="font-mono text-sm"
                  />
                </div>
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>

        {/* Optional Configuration */}
        <Card>
          <CardHeader>
            <CardTitle>Optional Configuration</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="monitor">Monitor (for response generation)</Label>
                <Select value={monitorId || "none"} onValueChange={(v) => setMonitorId(v === "none" ? "" : v)}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select a monitor (optional)" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">None</SelectItem>
                    {monitors.map((monitor) => (
                      <SelectItem key={monitor.id} value={monitor.id}>
                        {monitor.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">
                  Required if your samples need response generation.
                </p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="checkpoint">Model Checkpoint</Label>
                <Select value={checkpointId || "none"} onValueChange={(v) => setCheckpointId(v === "none" ? "" : v)}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select a checkpoint (optional)" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">None</SelectItem>
                    {checkpoints.map((checkpoint) => (
                      <SelectItem key={checkpoint.id} value={checkpoint.id}>
                        {checkpoint.name} ({checkpoint.modelBase})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">
                  Associate this eval with a specific model version.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Actions */}
        <div className="flex items-center justify-end gap-4">
          <Link href="/dashboard/evals">
            <Button type="button" variant="outline">
              Cancel
            </Button>
          </Link>
          <Button type="submit" disabled={saving || !canSubmit}>
            {saving ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                Running...
              </>
            ) : (
              <>
                <Save className="w-4 h-4 mr-2" />
                Run Evaluation
              </>
            )}
          </Button>
        </div>
      </form>
    </div>
  );
}

export default function NewEvalPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center p-12">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
        </div>
      }
    >
      <NewEvalForm />
    </Suspense>
  );
}
