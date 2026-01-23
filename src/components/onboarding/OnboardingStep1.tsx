"use client";

import { useState } from "react";
import { useAuth } from "@/lib/auth";
import { ArrowRight, AlertTriangle, Info } from "lucide-react";
import { API_URL } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CopyButton } from "@/components/ui/copy-button";

interface OnboardingStep1Props {
  onComplete: (data: { apiKeyId: string }) => void;
  onApiKeyCreated: (key: string) => void;
}

export function OnboardingStep1({ onComplete, onApiKeyCreated }: OnboardingStep1Props) {
  const { getToken } = useAuth();
  const [keyName, setKeyName] = useState("Quick Start Key");
  const [createdKey, setCreatedKey] = useState<string | null>(null);
  const [createdKeyId, setCreatedKeyId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasCopied, setHasCopied] = useState(false);

  const handleCreate = async () => {
    if (!keyName.trim()) return;

    try {
      setCreating(true);
      setError(null);
      const token = await getToken();

      const response = await fetch(`${API_URL}/v1/onboarding/step/1`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ apiKeyName: keyName }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || "Failed to create API key");
      }

      const data = await response.json();
      setCreatedKey(data.apiKey.key);
      setCreatedKeyId(data.apiKey.id);
      onApiKeyCreated(data.apiKey.key);
    } catch (err) {
      setError(err instanceof Error ? err.message : "An error occurred");
    } finally {
      setCreating(false);
    }
  };

  const handleContinue = () => {
    if (createdKeyId) {
      onComplete({ apiKeyId: createdKeyId });
    }
  };

  return (
    <div className="space-y-4">
      {!createdKey ? (
        <>
          <div className="space-y-2">
            <Label htmlFor="keyName">API Key Name</Label>
            <Input
              id="keyName"
              value={keyName}
              onChange={(e) => setKeyName(e.target.value)}
              placeholder="e.g., Quick Start Key"
            />
          </div>

          <div className="flex items-start gap-2 p-3 bg-muted/50 border border-border/50 text-sm">
            <Info className="w-4 h-4 text-muted-foreground mt-0.5 flex-shrink-0" />
            <p className="text-muted-foreground">
              This key will have <strong className="text-foreground">gateway</strong> and{" "}
              <strong className="text-foreground">read</strong> permissions, which is all you
              need to get started.
            </p>
          </div>

          {error && (
            <div className="p-3 bg-destructive/10 border border-destructive/50 text-destructive text-sm">
              {error}
            </div>
          )}

          <Button
            onClick={handleCreate}
            disabled={creating || !keyName.trim()}
            className="w-full"
          >
            {creating ? "Creating..." : "Create API Key"}
          </Button>
        </>
      ) : (
        <>
          <div className="flex items-start gap-2 p-3 bg-yellow-500/10 border border-yellow-500/50">
            <AlertTriangle className="w-5 h-5 text-yellow-500 flex-shrink-0 mt-0.5" />
            <div className="text-sm">
              <p className="font-medium text-yellow-500">Store this key securely</p>
              <p className="text-muted-foreground mt-1">
                This is the only time you&apos;ll see this key. Copy it now and store it safely.
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <Label>Your API Key</Label>
            <div className="flex items-center gap-2 p-3 bg-muted font-mono text-sm break-all">
              <span className="flex-1">{createdKey}</span>
              <CopyButton value={createdKey} onCopy={() => setHasCopied(true)} />
            </div>
          </div>

          <Button
            onClick={handleContinue}
            disabled={!hasCopied}
            className="w-full"
          >
            {hasCopied ? (
              <>
                I&apos;ve copied my key
                <ArrowRight className="w-4 h-4 ml-2" />
              </>
            ) : (
              "Copy your key to continue"
            )}
          </Button>
        </>
      )}
    </div>
  );
}
