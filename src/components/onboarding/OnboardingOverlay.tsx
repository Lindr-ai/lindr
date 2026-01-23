"use client";

import { useState, useEffect, useCallback } from "react";
import { useAuth } from "@/lib/auth";
import { API_URL } from "@/lib/api";
import { cn } from "@/lib/utils";
import { OnboardingCard } from "./OnboardingCard";

export type OnboardingStatus = "not_started" | "in_progress" | "completed" | "skipped";

export interface OnboardingState {
  status: OnboardingStatus;
  currentStep: 1 | 2 | 3;
  completedSteps: number[];
  apiKey?: {
    id: string;
    name: string;
    prefix: string;
  };
  monitor?: {
    id: string;
    name: string;
    providerType: string;
  };
  hasFirstRequest: boolean;
  firstRequestAt?: string;
  hasExistingApiKeys: boolean;
  hasExistingMonitors: boolean;
}

interface OnboardingOverlayProps {
  children: React.ReactNode;
}

export function OnboardingOverlay({ children }: OnboardingOverlayProps) {
  const { getToken, isLoaded, isSignedIn } = useAuth();
  const [onboardingState, setOnboardingState] = useState<OnboardingState | null>(null);
  const [loading, setLoading] = useState(true);
  // Store API key locally since we can only show it once
  const [createdApiKey, setCreatedApiKey] = useState<string | null>(null);

  const fetchOnboardingStatus = useCallback(async () => {
    try {
      const token = await getToken();
      const headers: HeadersInit = {};
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }

      const response = await fetch(`${API_URL}/v1/onboarding/status`, {
        headers,
      });

      if (response.ok) {
        const data = await response.json();
        setOnboardingState(data);
      }
    } catch (error) {
      console.error("Error fetching onboarding status:", error);
    } finally {
      setLoading(false);
    }
  }, [getToken]);

  useEffect(() => {
    if (isLoaded && isSignedIn) {
      fetchOnboardingStatus();
    } else if (isLoaded && !isSignedIn) {
      setLoading(false);
    }
  }, [isLoaded, isSignedIn, fetchOnboardingStatus]);

  const handleStateChange = (newState: Partial<OnboardingState>) => {
    setOnboardingState((prev) => (prev ? { ...prev, ...newState } : null));
  };

  const handleApiKeyCreated = (key: string) => {
    setCreatedApiKey(key);
  };

  // The blocking overlay is now disabled - we use the inline Getting Started card
  // in the dashboard instead for a better user experience.
  // The onboarding status is still tracked for API key creation flow.

  return (
    <div className="relative">
      {children}
    </div>
  );
}
