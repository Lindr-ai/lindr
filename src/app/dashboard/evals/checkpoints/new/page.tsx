"use client";

import { useState, Suspense } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Save, Loader2 } from "lucide-react";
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
import { ModelSelector } from "@/components/ui/model-selector";

function NewCheckpointForm() {
  const { getToken } = useAuth();
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Form state
  const [name, setName] = useState("");
  const [provider, setProvider] = useState("");
  const [modelBase, setModelBase] = useState("");
  const [trainingMethod, setTrainingMethod] = useState<string>("");
  const [notes, setNotes] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError("Name is required");
      return;
    }
    if (!modelBase.trim()) {
      setError("Model base is required");
      return;
    }

    setSaving(true);

    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/v1/checkpoints`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          name: name.trim(),
          provider: provider || undefined,
          modelBase: modelBase.trim(),
          trainingMethod: trainingMethod || undefined,
          notes: notes.trim() || undefined,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        router.push(`/dashboard/evals/checkpoints/${data.checkpoint.id}`);
      } else {
        const data = await res.json();
        setError(data.error || "Failed to create checkpoint");
      }
    } catch (err) {
      console.error("Error creating checkpoint:", err);
      setError("Failed to create checkpoint");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-2xl">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Link href="/dashboard/evals?tab=checkpoints">
          <Button variant="ghost" size="icon">
            <ArrowLeft className="w-4 h-4" />
          </Button>
        </Link>
        <div>
          <h1 className="text-2xl font-bold">Register Checkpoint</h1>
          <p className="text-muted-foreground">
            Track a model version for evaluation.
          </p>
        </div>
      </div>

      {error && (
        <div className="p-4 bg-destructive/10 border border-destructive/20 rounded-sm text-destructive text-sm">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Checkpoint Details</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="name">Name *</Label>
              <Input
                id="name"
                placeholder="e.g., Support Bot v2.1"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
              <p className="text-xs text-muted-foreground">
                A descriptive name for this model version.
              </p>
            </div>

            <ModelSelector
              provider={provider}
              model={modelBase}
              onProviderChange={setProvider}
              onModelChange={setModelBase}
              providerRequired
              modelRequired
            />
            <p className="text-xs text-muted-foreground -mt-2">
              The base model this checkpoint is built on.
            </p>

            <div className="space-y-2">
              <Label htmlFor="trainingMethod">Training Method</Label>
              <Select value={trainingMethod} onValueChange={setTrainingMethod}>
                <SelectTrigger>
                  <SelectValue placeholder="Select training method (optional)" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="lora">LoRA</SelectItem>
                  <SelectItem value="full">Full Fine-tune</SelectItem>
                  <SelectItem value="dpo">DPO</SelectItem>
                  <SelectItem value="rlhf">RLHF</SelectItem>
                  <SelectItem value="other">Other</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="notes">Notes</Label>
              <Textarea
                id="notes"
                placeholder="Training details, hyperparameters, dataset info..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={4}
              />
            </div>
          </CardContent>
        </Card>

        {/* Actions */}
        <div className="flex items-center justify-end gap-4">
          <Link href="/dashboard/evals?tab=checkpoints">
            <Button type="button" variant="outline">
              Cancel
            </Button>
          </Link>
          <Button
            type="submit"
            disabled={saving || !name.trim() || !modelBase.trim()}
          >
            {saving ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                Creating...
              </>
            ) : (
              <>
                <Save className="w-4 h-4 mr-2" />
                Register Checkpoint
              </>
            )}
          </Button>
        </div>
      </form>
    </div>
  );
}

export default function NewCheckpointPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center p-12">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
        </div>
      }
    >
      <NewCheckpointForm />
    </Suspense>
  );
}
