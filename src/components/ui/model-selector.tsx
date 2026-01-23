"use client";

import * as React from "react";
import { useState, useEffect, useRef, useCallback } from "react";
import { Check, ChevronDown, Search, Loader2, Download } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

// Provider configurations with curated model lists (suggestions only)
// Users can enter any model name - these are just common suggestions
const PROVIDERS = [
  {
    id: "openai",
    label: "OpenAI",
    models: ["gpt-4o", "gpt-4o-mini", "gpt-4-turbo", "gpt-3.5-turbo"],
  },
  {
    id: "anthropic",
    label: "Anthropic",
    models: [
      "claude-sonnet-4-20250514",
      "claude-3-5-haiku-20241022",
      "claude-3-opus-20240229",
    ],
  },
  {
    id: "google",
    label: "Google",
    models: ["gemini-2.0-flash", "gemini-1.5-pro", "gemini-1.5-flash"],
  },
  {
    id: "cohere",
    label: "Cohere",
    models: ["command-r-plus", "command-r", "command"],
  },
  {
    id: "huggingface",
    label: "HuggingFace / Open Source",
    models: [], // Dynamic search
  },
  {
    id: "azure",
    label: "Azure OpenAI",
    models: ["gpt-4o", "gpt-4", "gpt-35-turbo"],
  },
  {
    id: "self-hosted",
    label: "Self-Hosted",
    models: [],
  },
] as const;

type ProviderId = (typeof PROVIDERS)[number]["id"];

interface HFModel {
  id: string;
  downloads: number;
  likes: number;
  pipeline_tag?: string;
  lastModified: string;
}

interface ModelSelectorProps {
  provider: string;
  model: string;
  onProviderChange: (provider: string) => void;
  onModelChange: (model: string) => void;
  providerRequired?: boolean;
  modelRequired?: boolean;
  showProviderLabel?: boolean;
  showModelLabel?: boolean;
  className?: string;
}

function formatDownloads(num: number): string {
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1)}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(0)}K`;
  return num.toString();
}

function debounce<T extends (...args: never[]) => unknown>(
  fn: T,
  delay: number
): (...args: Parameters<T>) => void {
  let timeoutId: NodeJS.Timeout;
  return (...args: Parameters<T>) => {
    clearTimeout(timeoutId);
    timeoutId = setTimeout(() => fn(...args), delay);
  };
}

export function ModelSelector({
  provider,
  model,
  onProviderChange,
  onModelChange,
  providerRequired = false,
  modelRequired = false,
  showProviderLabel = true,
  showModelLabel = true,
  className,
}: ModelSelectorProps) {
  const selectedProvider = PROVIDERS.find((p) => p.id === provider);
  const isHuggingFace = provider === "huggingface";
  const isSelfHosted = provider === "self-hosted";
  const hasModelSuggestions = selectedProvider && selectedProvider.models.length > 0;

  // Model input state (for combobox behavior)
  const [modelInputValue, setModelInputValue] = useState(model);
  const [showModelSuggestions, setShowModelSuggestions] = useState(false);
  const modelInputRef = useRef<HTMLDivElement>(null);

  // HuggingFace search state
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<HFModel[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [showResults, setShowResults] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const searchContainerRef = useRef<HTMLDivElement>(null);

  // Search HuggingFace models
  const searchHuggingFace = useCallback(async (query: string) => {
    if (!query || query.length < 2) {
      setSearchResults([]);
      return;
    }

    setIsSearching(true);
    setSearchError(null);

    try {
      const params = new URLSearchParams({
        search: query,
        filter: "text-generation",
        sort: "downloads",
        direction: "-1",
        limit: "15",
      });

      const res = await fetch(`https://huggingface.co/api/models?${params}`);

      if (!res.ok) {
        throw new Error("Failed to search models");
      }

      const data: HFModel[] = await res.json();
      setSearchResults(data);
    } catch (err) {
      console.error("HuggingFace search error:", err);
      setSearchError("Failed to search models");
      setSearchResults([]);
    } finally {
      setIsSearching(false);
    }
  }, []);

  // Debounced search
  const debouncedSearch = useCallback(
    debounce((query: string) => searchHuggingFace(query), 300),
    [searchHuggingFace]
  );

  // Handle search input change
  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const query = e.target.value;
    setSearchQuery(query);
    setShowResults(true);
    debouncedSearch(query);
  };

  // Handle model selection from HF results
  const handleSelectHFModel = (modelId: string) => {
    onModelChange(modelId);
    setSearchQuery(modelId);
    setShowResults(false);
  };

  // Close results on click outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(e.target as Node)
      ) {
        setShowResults(false);
      }
      if (
        modelInputRef.current &&
        !modelInputRef.current.contains(e.target as Node)
      ) {
        setShowModelSuggestions(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Sync model input value when model prop changes
  useEffect(() => {
    setModelInputValue(model);
  }, [model]);

  // Reset model when provider changes
  const handleProviderChange = (newProvider: string) => {
    onProviderChange(newProvider);
    onModelChange("");
    setModelInputValue("");
    setSearchQuery("");
    setSearchResults([]);
  };

  // Handle model input change (for combobox)
  const handleModelInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setModelInputValue(value);
    onModelChange(value);
    setShowModelSuggestions(true);
  };

  // Handle selecting a model suggestion
  const handleSelectModelSuggestion = (modelName: string) => {
    setModelInputValue(modelName);
    onModelChange(modelName);
    setShowModelSuggestions(false);
  };

  // Get filtered model suggestions based on input
  const filteredSuggestions = hasModelSuggestions
    ? selectedProvider.models.filter((m) =>
        m.toLowerCase().includes(modelInputValue.toLowerCase())
      )
    : [];

  return (
    <div className={cn("space-y-4", className)}>
      {/* Provider Selection */}
      <div className="space-y-2">
        {showProviderLabel && <Label>Provider {providerRequired && "*"}</Label>}
        <Select value={provider} onValueChange={handleProviderChange}>
          <SelectTrigger>
            <SelectValue placeholder="Select provider" />
          </SelectTrigger>
          <SelectContent>
            {PROVIDERS.map((p) => (
              <SelectItem key={p.id} value={p.id}>
                {p.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Model Selection - varies by provider */}
      {provider && (
        <div className="space-y-2">
          {showModelLabel && (
            <Label>
              {isHuggingFace ? "Search Models" : "Model"}{" "}
              {modelRequired && "*"}
            </Label>
          )}

          {isHuggingFace ? (
            // HuggingFace live search
            <div ref={searchContainerRef} className="relative">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search HuggingFace models..."
                  value={searchQuery}
                  onChange={handleSearchChange}
                  onFocus={() => searchQuery && setShowResults(true)}
                  className="pl-9 pr-9"
                />
                {isSearching && (
                  <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 animate-spin text-muted-foreground" />
                )}
              </div>

              {/* Search Results Dropdown */}
              {showResults && (searchResults.length > 0 || searchError) && (
                <div className="absolute z-50 mt-1 w-full border bg-popover text-popover-foreground shadow-md max-h-64 overflow-auto">
                  {searchError ? (
                    <div className="p-3 text-sm text-destructive">
                      {searchError}
                    </div>
                  ) : (
                    searchResults.map((hfModel) => (
                      <button
                        key={hfModel.id}
                        type="button"
                        onClick={() => handleSelectHFModel(hfModel.id)}
                        className={cn(
                          "flex w-full items-center justify-between px-3 py-2 text-sm hover:bg-accent hover:text-accent-foreground",
                          model === hfModel.id && "bg-accent"
                        )}
                      >
                        <span className="truncate font-mono text-xs">
                          {hfModel.id}
                        </span>
                        <span className="flex items-center gap-1 text-muted-foreground text-xs ml-2 shrink-0">
                          <Download className="h-3 w-3" />
                          {formatDownloads(hfModel.downloads)}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              )}

              {/* Show selected model if different from search query */}
              {model && model !== searchQuery && (
                <p className="text-xs text-muted-foreground mt-1">
                  Selected: <span className="font-mono">{model}</span>
                </p>
              )}
            </div>
          ) : isSelfHosted ? (
            // Self-hosted: free text input
            <Input
              placeholder="Enter model identifier..."
              value={model}
              onChange={(e) => onModelChange(e.target.value)}
            />
          ) : hasModelSuggestions ? (
            // Standard providers: combobox with suggestions + free text
            <div ref={modelInputRef} className="relative">
              <Input
                placeholder="Enter or select model..."
                value={modelInputValue}
                onChange={handleModelInputChange}
                onFocus={() => setShowModelSuggestions(true)}
              />

              {/* Model suggestions dropdown */}
              {showModelSuggestions && filteredSuggestions.length > 0 && (
                <div className="absolute z-50 mt-1 w-full border bg-popover text-popover-foreground shadow-md max-h-64 overflow-auto rounded-md">
                  {filteredSuggestions.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => handleSelectModelSuggestion(m)}
                      className={cn(
                        "flex w-full items-center justify-between px-3 py-2 text-sm hover:bg-accent hover:text-accent-foreground",
                        model === m && "bg-accent"
                      )}
                    >
                      <span className="font-mono text-xs">{m}</span>
                      {model === m && <Check className="h-4 w-4" />}
                    </button>
                  ))}
                </div>
              )}

              <p className="text-xs text-muted-foreground mt-1">
                Type any model name or select from suggestions
              </p>
            </div>
          ) : null}

          {/* Helper text for HuggingFace */}
          {isHuggingFace && (
            <p className="text-xs text-muted-foreground">
              Search for text-generation models on HuggingFace Hub
            </p>
          )}
        </div>
      )}
    </div>
  );
}

// Export providers for use elsewhere
export { PROVIDERS };
export type { ProviderId };
