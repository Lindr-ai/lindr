"use client";

import { useState, useEffect } from "react";
import { Key, Plus, Trash2, AlertTriangle, Clock, Shield } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { API_URL } from "@/lib/api";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { CopyButton } from "@/components/ui/copy-button";

interface ApiKey {
  id: string;
  name: string;
  prefix: string;
  lastFour: string | null;
  scopes: string[];
  lastUsedAt: string | null;
  expiresAt: string | null;
  createdAt: string;
}

interface NewKeyResponse {
  apiKey: {
    id: string;
    name: string;
    key: string;
    prefix: string;
    lastFour?: string | null;
    scopes: string[];
    expiresAt: string;
    createdAt: string;
  };
  warning: string;
}

const SCOPE_OPTIONS = [
  { id: "gateway", label: "Gateway", description: "Can use the LLM proxy" },
  { id: "read", label: "Read", description: "Can read personas, monitors, analytics" },
  { id: "write", label: "Write", description: "Can create/update personas, monitors" },
  { id: "admin", label: "Admin", description: "Full access including billing" },
];

export default function ApiKeysPage() {
  const { getToken } = useAuth();
  const [apiKeys, setApiKeys] = useState<ApiKey[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Create key modal
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [newKeyName, setNewKeyName] = useState("");
  const [selectedScopes, setSelectedScopes] = useState<string[]>(["gateway", "read"]);
  const [creating, setCreating] = useState(false);

  // New key display modal
  const [newKeyModalOpen, setNewKeyModalOpen] = useState(false);
  const [newKeyData, setNewKeyData] = useState<NewKeyResponse | null>(null);

  // Revoke confirmation modal
  const [revokeModalOpen, setRevokeModalOpen] = useState(false);
  const [keyToRevoke, setKeyToRevoke] = useState<ApiKey | null>(null);
  const [revoking, setRevoking] = useState(false);

  // Fetch API keys
  useEffect(() => {
    fetchApiKeys();
  }, []);

  async function fetchApiKeys() {
    try {
      setLoading(true);
      const token = await getToken();
      const response = await fetch(`${API_URL}/v1/api-keys`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!response.ok) {
        throw new Error("Failed to fetch API keys");
      }
      const data = await response.json();
      setApiKeys(data.apiKeys);
    } catch (err) {
      setError(err instanceof Error ? err.message : "An error occurred");
    } finally {
      setLoading(false);
    }
  }

  async function createApiKey() {
    if (!newKeyName.trim()) return;

    try {
      setCreating(true);
      const token = await getToken();
      const response = await fetch(`${API_URL}/v1/api-keys`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          name: newKeyName,
          scopes: selectedScopes,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || "Failed to create API key");
      }

      const data: NewKeyResponse = await response.json();
      setNewKeyData(data);
      setCreateModalOpen(false);
      setNewKeyModalOpen(true);
      setNewKeyName("");
      setSelectedScopes(["gateway", "read"]);
      fetchApiKeys();
    } catch (err) {
      setError(err instanceof Error ? err.message : "An error occurred");
    } finally {
      setCreating(false);
    }
  }

  async function revokeApiKey() {
    if (!keyToRevoke) return;

    try {
      setRevoking(true);
      const token = await getToken();
      const response = await fetch(`${API_URL}/v1/api-keys/${keyToRevoke.id}`, {
        method: "DELETE",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });

      if (!response.ok) {
        throw new Error("Failed to revoke API key");
      }

      setRevokeModalOpen(false);
      setKeyToRevoke(null);
      fetchApiKeys();
    } catch (err) {
      setError(err instanceof Error ? err.message : "An error occurred");
    } finally {
      setRevoking(false);
    }
  }

  function toggleScope(scopeId: string) {
    setSelectedScopes((prev) =>
      prev.includes(scopeId)
        ? prev.filter((s) => s !== scopeId)
        : [...prev, scopeId]
    );
  }

  function formatDate(dateString: string | null): string {
    if (!dateString) return "Never";
    return new Date(dateString).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  }

  function formatRelativeTime(dateString: string | null): string {
    if (!dateString) return "Never";
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

    if (diffDays === 0) return "Today";
    if (diffDays === 1) return "Yesterday";
    if (diffDays < 7) return `${diffDays} days ago`;
    if (diffDays < 30) return `${Math.floor(diffDays / 7)} weeks ago`;
    return formatDate(dateString);
  }

  function isExpiringSoon(dateString: string | null): boolean {
    if (!dateString) return false;
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = date.getTime() - now.getTime();
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
    return diffDays <= 30 && diffDays >= 0;
  }

  function maskKey(prefix: string, lastFour?: string | null): string {
    const suffix = lastFour ? `...${lastFour}` : "...";
    return `lindr_prod_${prefix}${suffix}`;
  }

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">API Keys</h1>
          <p className="text-muted-foreground">
            Manage API keys for gateway authentication.
          </p>
        </div>
        <Button onClick={() => setCreateModalOpen(true)}>
          <Plus className="w-4 h-4 mr-2" />
          Create New Key
        </Button>
      </div>

      {/* Error display */}
      {error && (
        <div className="p-4 border border-destructive/50 bg-destructive/10 text-destructive text-sm">
          {error}
          <button
            className="ml-2 underline"
            onClick={() => setError(null)}
          >
            Dismiss
          </button>
        </div>
      )}

      {/* API Keys List */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Key className="w-5 h-5" />
            Active Keys
          </CardTitle>
          <CardDescription>
            Keys are used to authenticate requests to the Lindr gateway.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="text-center py-8 text-muted-foreground">
              Loading...
            </div>
          ) : apiKeys.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              <Key className="w-12 h-12 mx-auto mb-4 opacity-50" />
              <p>No API keys yet</p>
              <p className="text-sm mt-1">
                Create your first API key to start using the gateway.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {apiKeys.map((key) => (
                <div
                  key={key.id}
                  className="p-4 border border-border/50 space-y-3"
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="font-medium">{key.name}</div>
                      <div className="text-sm text-muted-foreground font-mono">
                        {maskKey(key.prefix, key.lastFour)}
                      </div>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-destructive hover:text-destructive hover:bg-destructive/10"
                      onClick={() => {
                        setKeyToRevoke(key);
                        setRevokeModalOpen(true);
                      }}
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {key.scopes.map((scope) => (
                      <Badge key={scope} variant="secondary">
                        <Shield className="w-3 h-3 mr-1" />
                        {scope}
                      </Badge>
                    ))}
                  </div>

                  <div className="flex items-center gap-4 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      Last used: {formatRelativeTime(key.lastUsedAt)}
                    </span>
                    <span
                      className={
                        isExpiringSoon(key.expiresAt)
                          ? "text-yellow-500"
                          : ""
                      }
                    >
                      Expires: {formatDate(key.expiresAt)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Create Key Modal */}
      <Dialog open={createModalOpen} onOpenChange={setCreateModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create New API Key</DialogTitle>
            <DialogDescription>
              Create a new API key to authenticate with the Lindr gateway.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="keyName">Key Name</Label>
              <Input
                id="keyName"
                placeholder="e.g., Production Key, CI/CD Key"
                value={newKeyName}
                onChange={(e) => setNewKeyName(e.target.value)}
              />
            </div>

            <div className="space-y-3">
              <Label>Scopes</Label>
              {SCOPE_OPTIONS.map((scope) => (
                <div
                  key={scope.id}
                  className="flex items-center justify-between p-3 border border-border/50"
                >
                  <div>
                    <div className="font-medium text-sm">{scope.label}</div>
                    <div className="text-xs text-muted-foreground">
                      {scope.description}
                    </div>
                  </div>
                  <Switch
                    checked={selectedScopes.includes(scope.id)}
                    onCheckedChange={() => toggleScope(scope.id)}
                  />
                </div>
              ))}
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setCreateModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              onClick={createApiKey}
              disabled={!newKeyName.trim() || selectedScopes.length === 0 || creating}
            >
              {creating ? "Creating..." : "Create Key"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* New Key Display Modal */}
      <Dialog open={newKeyModalOpen} onOpenChange={setNewKeyModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>API Key Created</DialogTitle>
            <DialogDescription>
              Copy your new API key now. You won't be able to see it again.
            </DialogDescription>
          </DialogHeader>

          {newKeyData && (
            <div className="space-y-4 py-4">
              <div className="p-4 border border-yellow-500/50 bg-yellow-500/10">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="w-5 h-5 text-yellow-500 flex-shrink-0 mt-0.5" />
                  <div className="text-sm">
                    <p className="font-medium text-yellow-500">
                      Store this key securely
                    </p>
                    <p className="text-muted-foreground mt-1">
                      This is the only time you'll see this key. Make sure to
                      copy it now and store it in a secure location.
                    </p>
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <Label>Your API Key</Label>
                <div className="flex items-center gap-2 p-3 bg-muted font-mono text-sm break-all">
                  <span className="flex-1">{newKeyData.apiKey.key}</span>
                  <CopyButton value={newKeyData.apiKey.key} />
                </div>
              </div>

              <div className="text-sm text-muted-foreground">
                <strong>Name:</strong> {newKeyData.apiKey.name}
              </div>
            </div>
          )}

          <DialogFooter>
            <Button onClick={() => setNewKeyModalOpen(false)}>Done</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Revoke Confirmation Modal */}
      <Dialog open={revokeModalOpen} onOpenChange={setRevokeModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Revoke API Key</DialogTitle>
            <DialogDescription>
              Are you sure you want to revoke this API key? This action cannot
              be undone.
            </DialogDescription>
          </DialogHeader>

          {keyToRevoke && (
            <div className="py-4">
              <div className="p-4 border border-destructive/50 bg-destructive/10">
                <div className="font-medium">{keyToRevoke.name}</div>
                <div className="text-sm text-muted-foreground font-mono">
                  {maskKey(keyToRevoke.prefix, keyToRevoke.lastFour)}
                </div>
              </div>
              <p className="text-sm text-muted-foreground mt-4">
                Any applications using this key will immediately lose access to
                the Lindr gateway.
              </p>
            </div>
          )}

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setRevokeModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={revokeApiKey}
              disabled={revoking}
            >
              {revoking ? "Revoking..." : "Revoke Key"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
