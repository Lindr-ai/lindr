"use client";

import { useState } from "react";
import { useAuth } from "@/lib/auth";
import { API_URL } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const PROVIDERS = [
  { id: "openai", name: "OpenAI", keyPlaceholder: "sk-..." },
  { id: "anthropic", name: "Anthropic", keyPlaceholder: "sk-ant-..." },
  { id: "google", name: "Google AI", keyPlaceholder: "AIza..." },
  { id: "azure", name: "Azure OpenAI", keyPlaceholder: "Your Azure API key" },
  { id: "mistral", name: "Mistral", keyPlaceholder: "Your Mistral API key" },
  { id: "cohere", name: "Cohere", keyPlaceholder: "Your Cohere API key" },
];

interface OnboardingStep2Props {
  onComplete: (data: { monitorId: string; codeSnippets: Record<string, string> }) => void;
}

export function OnboardingStep2({ onComplete }: OnboardingStep2Props) {
  const { getToken } = useAuth();
  const [provider, setProvider] = useState("openai");
  const [providerApiKey, setProviderApiKey] = useState("");
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedProvider = PROVIDERS.find((p) => p.id === provider);

  const handleConnect = async () => {
    if (!providerApiKey.trim()) return;

    try {
      setConnecting(true);
      setError(null);
      const token = await getToken();

      const response = await fetch(`${API_URL}/v1/onboarding/step/2`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          providerType: provider,
          providerApiKey: providerApiKey,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || "Failed to connect provider");
      }

      const data = await response.json();
      onComplete({
        monitorId: data.monitor.id,
        codeSnippets: data.codeSnippets,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "An error occurred");
    } finally {
      setConnecting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label>LLM Provider</Label>
        <Select value={provider} onValueChange={setProvider}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {PROVIDERS.map((p) => (
              <SelectItem key={p.id} value={p.id}>
                {p.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-2">
        <Label htmlFor="providerApiKey">{selectedProvider?.name} API Key</Label>
        <Input
          id="providerApiKey"
          type="password"
          value={providerApiKey}
          onChange={(e) => setProviderApiKey(e.target.value)}
          placeholder={selectedProvider?.keyPlaceholder}
        />
        <p className="text-xs text-muted-foreground">
          Your key is encrypted and stored securely. It&apos;s used to proxy requests through
          Lindr&apos;s gateway.
        </p>
      </div>

      {error && (
        <div className="p-3 bg-destructive/10 border border-destructive/50 text-destructive text-sm">
          {error}
        </div>
      )}

      <Button
        onClick={handleConnect}
        disabled={connecting || !providerApiKey.trim()}
        className="w-full"
      >
        {connecting ? "Connecting..." : "Connect Provider"}
      </Button>
    </div>
  );
}
