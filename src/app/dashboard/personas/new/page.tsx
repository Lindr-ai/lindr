"use client";

import { useState, useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Save, Sparkles, SlidersHorizontal } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { API_URL } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Slider } from "@/components/ui/slider";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PERSONA_DIMENSIONS, cn } from "@/lib/utils";
import { TemplateSelector, type PersonaTemplate } from "@/components/personas/template-selector";

const DEFAULT_DIMENSIONS = {
  openness: 50,
  conscientiousness: 50,
  extraversion: 50,
  agreeableness: 50,
  neuroticism: 50,
  assertiveness: 50,
  ambition: 50,
  resilience: 50,
  integrity: 50,
  curiosity: 50,
};

const DEFAULT_TOLERANCES = {
  global: 15,
};

type CreationMode = "template" | "custom";

function NewPersonaForm() {
  const { getToken } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const projectIdParam = searchParams.get("projectId");

  const [mode, setMode] = useState<CreationMode>("template");
  const [selectedTemplate, setSelectedTemplate] = useState<PersonaTemplate | null>(null);
  const [saving, setSaving] = useState(false);
  const [projects, setProjects] = useState<any[]>([]);

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [projectId, setProjectId] = useState<string>(projectIdParam || "none");
  const [dimensions, setDimensions] = useState(DEFAULT_DIMENSIONS);
  const [tolerances, setTolerances] = useState(DEFAULT_TOLERANCES);

  const handleTemplateSelect = (template: PersonaTemplate) => {
    setSelectedTemplate(template);
    setName(template.name);
    setDescription(template.description);
    setDimensions(template.dimensions as typeof DEFAULT_DIMENSIONS);
    if (template.tolerances?.global) {
      setTolerances({ global: template.tolerances.global });
    }
  };

  const handleModeChange = (newMode: CreationMode) => {
    setMode(newMode);
    if (newMode === "custom") {
      setSelectedTemplate(null);
    }
  };

  useEffect(() => {
    fetchProjects();
  }, []);

  const fetchProjects = async () => {
    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/v1/projects`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (res.ok) {
        const data = await res.json();
        setProjects(data.projects);
      }
    } catch (error) {
      console.error("Error fetching projects:", error);
    }
  };

  const updateDimension = (key: string, value: number) => {
    setDimensions((prev) => ({ ...prev, [key]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);

    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/v1/personas`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          name,
          description: description || undefined,
          projectId: (projectId && projectId !== "none") ? projectId : undefined,
          dimensions,
          tolerances,
        }),
      });

      if (res.ok) {
        router.push(projectId !== "none" ? `/dashboard/projects/${projectId}` : "/dashboard/personas");
      } else {
        const data = await res.json();
        alert(data.error || "Failed to create persona");
      }
    } catch (error) {
      console.error("Error creating persona:", error);
      alert("Failed to create persona");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Link href="/dashboard/personas">
          <Button variant="ghost" size="icon">
            <ArrowLeft className="w-4 h-4" />
          </Button>
        </Link>
        <div>
          <h1 className="text-2xl font-bold">Create Persona</h1>
          <p className="text-muted-foreground">
            Define target personality scores for your LLM.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Mode Toggle */}
        <Card>
          <CardHeader>
            <CardTitle>Start With</CardTitle>
            <CardDescription>
              Choose a pre-built template or create a custom persona from scratch.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => handleModeChange("template")}
                className={cn(
                  "flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors flex-1 justify-center",
                  mode === "template"
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted text-muted-foreground hover:text-foreground"
                )}
              >
                <Sparkles className="w-4 h-4" />
                Template
              </button>
              <button
                type="button"
                onClick={() => handleModeChange("custom")}
                className={cn(
                  "flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors flex-1 justify-center",
                  mode === "custom"
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted text-muted-foreground hover:text-foreground"
                )}
              >
                <SlidersHorizontal className="w-4 h-4" />
                Custom
              </button>
            </div>

            {mode === "template" && (
              <TemplateSelector
                getToken={getToken}
                onSelectTemplate={handleTemplateSelect}
                selectedTemplateId={selectedTemplate?.id}
              />
            )}
          </CardContent>
        </Card>

        {/* Basic Info */}
        <Card>
          <CardHeader>
            <CardTitle>Basic Information</CardTitle>
            <CardDescription>
              {selectedTemplate
                ? `Based on "${selectedTemplate.name}" template. Customize as needed.`
                : "Give your persona a name and description."}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="name">Name</Label>
              <Input
                id="name"
                placeholder="e.g., Customer Support Bot"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>

            <div className="space-y-2">
              <Label>Project (Workspace)</Label>
              <Select value={projectId} onValueChange={setProjectId}>
                <SelectTrigger>
                  <SelectValue placeholder="Select a project (optional)" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">None (Ungrouped)</SelectItem>
                  {projects.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="description">Description (optional)</Label>
              <Textarea
                id="description"
                placeholder="Describe the intended personality and use case..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={3}
              />
            </div>
          </CardContent>
        </Card>

        {/* Dimensions */}
        <Card>
          <CardHeader>
            <CardTitle>Personality Dimensions</CardTitle>
            <CardDescription>
              Set target scores for each personality dimension (0-100%).
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Tabs defaultValue="big5">
              <TabsList className="mb-4">
                <TabsTrigger value="big5">Big Five</TabsTrigger>
                <TabsTrigger value="workplace">Workplace</TabsTrigger>
              </TabsList>

              <TabsContent value="big5" className="space-y-6">
                {PERSONA_DIMENSIONS.slice(0, 5).map((dim) => (
                  <div key={dim.id} className="space-y-2">
                    <div className="flex items-center justify-between">
                      <Label>{dim.label}</Label>
                      <span className="text-sm font-medium">
                        {dimensions[dim.id as keyof typeof dimensions]}%
                      </span>
                    </div>
                    <Slider
                      value={dimensions[dim.id as keyof typeof dimensions]}
                      onChange={(e) =>
                        updateDimension(dim.id, Number(e.target.value))
                      }
                      showValue={false}
                    />
                    <p className="text-xs text-muted-foreground">
                      {getDimensionDescription(dim.id)}
                    </p>
                  </div>
                ))}
              </TabsContent>

              <TabsContent value="workplace" className="space-y-6">
                {PERSONA_DIMENSIONS.slice(5).map((dim) => (
                  <div key={dim.id} className="space-y-2">
                    <div className="flex items-center justify-between">
                      <Label>{dim.label}</Label>
                      <span className="text-sm font-medium">
                        {dimensions[dim.id as keyof typeof dimensions]}%
                      </span>
                    </div>
                    <Slider
                      value={dimensions[dim.id as keyof typeof dimensions]}
                      onChange={(e) =>
                        updateDimension(dim.id, Number(e.target.value))
                      }
                      showValue={false}
                    />
                    <p className="text-xs text-muted-foreground">
                      {getDimensionDescription(dim.id)}
                    </p>
                  </div>
                ))}
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>

        {/* Tolerances */}
        <Card>
          <CardHeader>
            <CardTitle>Drift Tolerance</CardTitle>
            <CardDescription>
              Set how much drift is acceptable before triggering an alert.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Global Tolerance</Label>
                <span className="text-sm font-medium">{tolerances.global}%</span>
              </div>
              <Slider
                value={tolerances.global}
                onChange={(e) =>
                  setTolerances((prev) => ({
                    ...prev,
                    global: Number(e.target.value),
                  }))
                }
                showValue={false}
              />
              <p className="text-xs text-muted-foreground">
                Alert when any dimension drifts more than {tolerances.global}% from target.
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Actions */}
        <div className="flex items-center justify-end gap-4">
          <Link href="/dashboard/personas">
            <Button type="button" variant="outline">
              Cancel
            </Button>
          </Link>
          <Button type="submit" disabled={saving || !name}>
            <Save className="w-4 h-4 mr-2" />
            {saving ? "Creating..." : "Create Persona"}
          </Button>
        </div>
      </form>
    </div>
  );
}

function getDimensionDescription(id: string): string {
  const descriptions: Record<string, string> = {
    openness: "Appreciation for novelty, creativity, and new ideas",
    conscientiousness: "Organization, dependability, and attention to detail",
    extraversion: "Outgoing, talkative, and energetic communication style",
    agreeableness: "Cooperative, warm, and empathetic responses",
    neuroticism: "Emotional reactivity and sensitivity (inverse: stability)",
    assertiveness: "Confidence in expressing opinions and recommendations",
    ambition: "Goal-oriented and achievement-focused language",
    resilience: "Ability to handle difficult queries and maintain composure",
    integrity: "Honesty, transparency, and ethical responses",
    curiosity: "Eagerness to explore topics and ask follow-up questions",
  };
  return descriptions[id] || "";
}

export default function NewPersonaPage() {
  return (
    <Suspense fallback={<div>Loading...</div>}>
      <NewPersonaForm />
    </Suspense>
  );
}