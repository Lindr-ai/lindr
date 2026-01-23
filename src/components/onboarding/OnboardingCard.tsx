"use client";

import { useState } from "react";
import { useAuth } from "@/lib/auth";
import Image from "next/image";
import { API_URL } from "@/lib/api";
import { Card, CardContent, CardHeader, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { OnboardingProgress } from "./OnboardingProgress";
import { OnboardingStep1 } from "./OnboardingStep1";
import { OnboardingStep2 } from "./OnboardingStep2";
import { OnboardingStep3 } from "./OnboardingStep3";
import type { OnboardingState } from "./OnboardingOverlay";

const STEP_CONFIG = {
  1: {
    title: "Create Your API Key",
    description: "Generate a key to authenticate with the Lindr gateway.",
  },
  2: {
    title: "Connect Your LLM Provider",
    description: "Enter your provider credentials to route requests through Lindr.",
  },
  3: {
    title: "Make Your First Request",
    description: "Test the connection by sending a request through the gateway.",
  },
};

interface OnboardingCardProps {
  state: OnboardingState;
  onStateChange: (newState: Partial<OnboardingState>) => void;
  createdApiKey: string | null;
  onApiKeyCreated: (key: string) => void;
  onRefresh: () => void;
}

export function OnboardingCard({
  state,
  onStateChange,
  createdApiKey,
  onApiKeyCreated,
  onRefresh,
}: OnboardingCardProps) {
  const { getToken } = useAuth();
  const [codeSnippets, setCodeSnippets] = useState<Record<string, string>>({});
  const [monitorId, setMonitorId] = useState<string>("");

  const currentStep = state.currentStep;
  const stepConfig = STEP_CONFIG[currentStep];

  const handleStep1Complete = (data: { apiKeyId: string }) => {
    onStateChange({
      currentStep: 2,
      completedSteps: [...state.completedSteps, 1],
    });
  };

  const handleStep2Complete = (data: { monitorId: string; codeSnippets: Record<string, string> }) => {
    setCodeSnippets(data.codeSnippets);
    setMonitorId(data.monitorId);
    onStateChange({
      currentStep: 3,
      completedSteps: [...state.completedSteps, 2],
    });
  };

  const handleStep3Complete = () => {
    onStateChange({
      status: "completed",
      completedSteps: [1, 2, 3],
    });
    onRefresh();
  };

  const handleSkip = async () => {
    try {
      const token = await getToken();
      await fetch(`${API_URL}/v1/onboarding/skip`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      onStateChange({ status: "skipped" });
      onRefresh();
    } catch (error) {
      console.error("Error skipping onboarding:", error);
    }
  };

  return (
    <Card className="w-full max-w-xl mx-4 shadow-lg">
      <CardHeader className="text-center pb-2">
        {/* Logo */}
        <div className="flex items-center justify-center gap-2 mb-4">
          <div className="w-8 h-8 flex items-center justify-center overflow-hidden">
            <Image src="/logo.png" alt="Lindr" width={32} height={32} className="object-contain" />
          </div>
          <span className="text-lg font-semibold tracking-tight">Lindr</span>
        </div>

        {/* Progress */}
        <OnboardingProgress
          currentStep={currentStep}
          completedSteps={state.completedSteps}
        />

        {/* Title & Description */}
        <h2 className="text-xl font-bold">{stepConfig.title}</h2>
        <p className="text-sm text-muted-foreground">{stepConfig.description}</p>
      </CardHeader>

      <CardContent className="pt-4">
        {currentStep === 1 && (
          <OnboardingStep1
            onComplete={handleStep1Complete}
            onApiKeyCreated={onApiKeyCreated}
          />
        )}
        {currentStep === 2 && (
          <OnboardingStep2 onComplete={handleStep2Complete} />
        )}
        {currentStep === 3 && (
          <OnboardingStep3
            codeSnippets={codeSnippets}
            createdApiKey={createdApiKey}
            monitorId={monitorId}
            onComplete={handleStep3Complete}
            onSkip={handleSkip}
          />
        )}
      </CardContent>

      {currentStep !== 3 && (
        <CardFooter className="justify-center border-t border-border/50 pt-4">
          <Button variant="ghost" size="sm" onClick={handleSkip}>
            Skip for now
          </Button>
        </CardFooter>
      )}
    </Card>
  );
}
