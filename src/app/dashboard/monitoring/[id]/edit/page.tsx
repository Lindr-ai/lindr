"use client";

import { useState, useEffect, use } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Save, Trash2, Eye, EyeOff } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { API_URL } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { ModelSelector } from "@/components/ui/model-selector";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface Monitor {
  id: string;
  name: string;
  providerType: string;
  personaId: string | null;
  projectId: string | null;
  model: string | null;
  endpointUrl: string | null;
  isActive: boolean;
  samplingRate: number;
}

interface Persona {
  id: string;
  name: string;
}

export default function EditMonitorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { getToken } = useAuth();
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [personas, setPersonas] = useState<Persona[]>([]);
  const [projects, setProjects] = useState<any[]>([]);

  const [name, setName] = useState("");
  const [providerType, setProviderType] = useState<string>("");
  const [personaId, setPersonaId] = useState<string>("");
  const [projectId, setProjectId] = useState<string>("none");
  const [model, setModel] = useState("");
  const [endpointUrl, setEndpointUrl] = useState("");
  const [providerApiKey, setProviderApiKey] = useState("");
  const [showApiKey, setShowApiKey] = useState(false);
  const [isActive, setIsActive] = useState(true);
  const [samplingRate, setSamplingRate] = useState(100);

  useEffect(() => {
    fetchMonitor();
    fetchPersonas();
    fetchProjects();
  }, [id]);

  const fetchMonitor = async () => {
    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/v1/monitors/${id}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (res.ok) {
        const data = await res.json();
        const m = data.monitor;
        setName(m.name);
        setProviderType(m.providerType);
        setPersonaId(m.personaId || "");
        setProjectId(m.projectId || "none");
        setModel(m.model || "");
        setEndpointUrl(m.endpointUrl || "");
        setIsActive(m.isActive);
        setSamplingRate(Math.round(m.samplingRate * 100));
      } else {
        router.push("/dashboard/monitoring");
      }
    } catch (error) {
      console.error("Error fetching monitor:", error);
      router.push("/dashboard/monitoring");
    } finally {
      setLoading(false);
    }
  };

  const fetchPersonas = async () => {
    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/v1/personas`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (res.ok) {
        const data = await res.json();
        setPersonas(data.personas);
      }
    } catch (error) {
      console.error("Error fetching personas:", error);
    }
  };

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);

    try {
      const token = await getToken();
      const payload: Record<string, unknown> = {
        name,
        providerType,
        personaId: personaId || null,
        projectId: (projectId && projectId !== "none") ? projectId : null,
        model: model || null,
        endpointUrl: endpointUrl || null,
        isActive,
        samplingRate: samplingRate / 100,
      };

      // Only include API key if user entered a new one
      if (providerApiKey) {
        payload.apiKeyEncrypted = providerApiKey;
      }

      const res = await fetch(`${API_URL}/v1/monitors/${id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        router.push(`/dashboard/monitoring/${id}`);
      } else {
        const data = await res.json();
        alert(data.error || "Failed to update monitor");
      }
    } catch (error) {
      console.error("Error updating monitor:", error);
      alert("Failed to update monitor");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);

    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/v1/monitors/${id}`, {
        method: "DELETE",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });

      if (res.ok) {
        router.push("/dashboard/monitoring");
      } else {
        const data = await res.json();
        alert(data.error || "Failed to delete monitor");
      }
    } catch (error) {
      console.error("Error deleting monitor:", error);
      alert("Failed to delete monitor");
    } finally {
      setDeleting(false);
    }
  };

  const needsApiKey = ["openai", "anthropic", "google", "azure", "huggingface", "self-hosted"].includes(providerType);

  const getApiKeyLabel = () => {
    switch (providerType) {
      case "openai": return "OpenAI API Key";
      case "anthropic": return "Anthropic API Key";
      case "google": return "Google AI API Key";
      case "azure": return "Azure API Key";
      case "huggingface": return "HuggingFace Token";
      case "self-hosted": return "API Key / Bearer Token";
      default: return "Provider API Key";
    }
  };

  const getApiKeyPlaceholder = () => {
    switch (providerType) {
      case "openai": return "sk-...";
      case "anthropic": return "sk-ant-...";
      case "huggingface": return "hf_...";
      default: return "Enter your API key";
    }
  };

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center p-12">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Link href={`/dashboard/monitoring/${id}`}>
          <Button variant="ghost" size="icon">
            <ArrowLeft className="w-4 h-4" />
          </Button>
        </Link>
        <div>
          <h1 className="text-2xl font-bold">Edit Monitor</h1>
          <p className="text-muted-foreground">
            Update your monitor configuration.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Basic Info */}
        <Card>
          <CardHeader>
            <CardTitle>Monitor Details</CardTitle>
            <CardDescription>
              Configure the LLM endpoint you want to monitor.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="name">Name</Label>
              <Input
                id="name"
                placeholder="e.g., Production OpenAI"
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

            <ModelSelector
              provider={providerType}
              model={model}
              onProviderChange={setProviderType}
              onModelChange={setModel}
              providerRequired
            />

            {(providerType === "self-hosted" || providerType === "azure") && (
              <div className="space-y-2">
                <Label htmlFor="endpoint">Endpoint URL</Label>
                <Input
                  id="endpoint"
                  type="url"
                  placeholder="https://your-model.example.com/v1"
                  value={endpointUrl}
                  onChange={(e) => setEndpointUrl(e.target.value)}
                />
              </div>
            )}
          </CardContent>
        </Card>

        {/* Provider Credentials */}
        {needsApiKey && (
          <Card>
            <CardHeader>
              <CardTitle>Provider Credentials</CardTitle>
              <CardDescription>
                Your API key is encrypted and securely stored. Leave blank to keep the existing key.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="apiKey">{getApiKeyLabel()}</Label>
                <div className="relative">
                  <Input
                    id="apiKey"
                    type={showApiKey ? "text" : "password"}
                    placeholder={getApiKeyPlaceholder()}
                    value={providerApiKey}
                    onChange={(e) => setProviderApiKey(e.target.value)}
                    className="pr-10"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="absolute right-0 top-0 h-full px-3 hover:bg-transparent"
                    onClick={() => setShowApiKey(!showApiKey)}
                  >
                    {showApiKey ? (
                      <EyeOff className="w-4 h-4 text-muted-foreground" />
                    ) : (
                      <Eye className="w-4 h-4 text-muted-foreground" />
                    )}
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">
                  {providerType === "huggingface"
                    ? "Required for accessing HuggingFace Inference API models."
                    : "Required for the gateway to forward requests to this provider."}
                </p>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Persona Selection */}
        <Card>
          <CardHeader>
            <CardTitle>Persona</CardTitle>
            <CardDescription>
              Select the target persona to monitor against.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {personas.length === 0 ? (
              <div className="text-center py-6">
                <p className="text-muted-foreground mb-4">
                  No personas defined yet. Create one first.
                </p>
                <Link href="/dashboard/personas/new">
                  <Button variant="outline">Create Persona</Button>
                </Link>
              </div>
            ) : (
              <Select value={personaId} onValueChange={setPersonaId}>
                <SelectTrigger>
                  <SelectValue placeholder="Select a persona" />
                </SelectTrigger>
                <SelectContent>
                  {personas.map((persona) => (
                    <SelectItem key={persona.id} value={persona.id}>
                      {persona.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </CardContent>
        </Card>

        {/* Monitoring Settings */}
        <Card>
          <CardHeader>
            <CardTitle>Monitoring Settings</CardTitle>
            <CardDescription>
              Configure how requests are monitored.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <Label>Active</Label>
                <p className="text-xs text-muted-foreground">
                  Enable or disable monitoring
                </p>
              </div>
              <Switch checked={isActive} onCheckedChange={setIsActive} />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Sampling Rate</Label>
                <span className="text-sm font-medium">{samplingRate}%</span>
              </div>
              <Slider
                value={samplingRate}
                onChange={(e) => setSamplingRate(Number(e.target.value))}
                showValue={false}
              />
              <p className="text-xs text-muted-foreground">
                Percentage of requests to analyze. Lower values reduce costs.
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Actions */}
        <div className="flex items-center justify-between">
          <Button
            type="button"
            variant="destructive"
            disabled={deleting}
            onClick={() => setShowDeleteDialog(true)}
          >
            <Trash2 className="w-4 h-4 mr-2" />
            {deleting ? "Deleting..." : "Delete Monitor"}
          </Button>

          <div className="flex items-center gap-4">
            <Link href={`/dashboard/monitoring/${id}`}>
              <Button type="button" variant="outline">
                Cancel
              </Button>
            </Link>
            <Button type="submit" disabled={saving || !name || !providerType}>
              <Save className="w-4 h-4 mr-2" />
              {saving ? "Saving..." : "Save Changes"}
            </Button>
          </div>
        </div>
      </form>

      {/* Delete Confirmation Dialog */}
      <Dialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Monitor</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete this monitor? This action cannot be undone.
              All associated session data will be preserved but unlinked.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowDeleteDialog(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                setShowDeleteDialog(false);
                handleDelete();
              }}
            >
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
