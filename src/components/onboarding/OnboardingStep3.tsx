"use client";

import { useState, useEffect, useCallback } from "react";
import { useAuth } from "@/lib/auth";
import { Loader2, CheckCircle2 } from "lucide-react";
import { API_URL } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CodeSnippet } from "./CodeSnippet";

interface OnboardingStep3Props {
  codeSnippets: Record<string, string>;
  createdApiKey: string | null;
  monitorId: string;
  onComplete: () => void;
  onSkip: () => void;
}

const POLL_INTERVAL = 3000; // 3 seconds

export function OnboardingStep3({
  codeSnippets,
  createdApiKey,
  monitorId,
  onComplete,
  onSkip,
}: OnboardingStep3Props) {
  const { getToken } = useAuth();
  const [hasRequest, setHasRequest] = useState(false);
  const [selectedLang, setSelectedLang] = useState("python");

  // Replace placeholder with actual API key if available
  const getSnippetWithKey = (snippet: string) => {
    if (createdApiKey) {
      return snippet.replace(/YOUR_LINDR_API_KEY/g, createdApiKey);
    }
    return snippet;
  };

  const checkForRequest = useCallback(async () => {
    try {
      const token = await getToken();
      const response = await fetch(`${API_URL}/v1/onboarding/check-request`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (response.ok) {
        const data = await response.json();
        if (data.hasRequest) {
          setHasRequest(true);
          // Auto-complete after showing success
          setTimeout(() => onComplete(), 2000);
        }
      }
    } catch (error) {
      console.error("Error checking for request:", error);
    }
  }, [getToken, onComplete]);

  // Poll for first request
  useEffect(() => {
    if (hasRequest) return;

    const interval = setInterval(checkForRequest, POLL_INTERVAL);
    checkForRequest(); // Initial check

    return () => clearInterval(interval);
  }, [checkForRequest, hasRequest]);

  if (hasRequest) {
    return (
      <div className="text-center py-8">
        <CheckCircle2 className="w-16 h-16 text-drift-healthy mx-auto mb-4" />
        <h3 className="text-xl font-bold mb-2">Request received!</h3>
        <p className="text-muted-foreground">
          You&apos;re all set up. Redirecting to dashboard...
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-center gap-2 text-muted-foreground py-2">
        <Loader2 className="w-4 h-4 animate-spin" />
        <span>Waiting for your first request...</span>
      </div>

      <div className="space-y-2">
        <p className="text-sm text-muted-foreground">
          Run this code to make your first request through Lindr:
        </p>

        <Tabs value={selectedLang} onValueChange={setSelectedLang}>
          <TabsList className="w-full">
            <TabsTrigger value="python" className="flex-1">
              Python
            </TabsTrigger>
            <TabsTrigger value="javascript" className="flex-1">
              JavaScript
            </TabsTrigger>
            <TabsTrigger value="curl" className="flex-1">
              cURL
            </TabsTrigger>
          </TabsList>
          <TabsContent value="python">
            <CodeSnippet code={getSnippetWithKey(codeSnippets.python || "")} language="python" />
          </TabsContent>
          <TabsContent value="javascript">
            <CodeSnippet
              code={getSnippetWithKey(codeSnippets.javascript || "")}
              language="javascript"
            />
          </TabsContent>
          <TabsContent value="curl">
            <CodeSnippet code={getSnippetWithKey(codeSnippets.curl || "")} language="bash" />
          </TabsContent>
        </Tabs>
      </div>

      {!createdApiKey && (
        <p className="text-xs text-yellow-500 text-center">
          Replace YOUR_LINDR_API_KEY with the API key you copied in Step 1.
        </p>
      )}

      <div className="pt-4 border-t border-border/50">
        <Button variant="ghost" onClick={onSkip} className="w-full">
          Skip - I&apos;ll do this later
        </Button>
      </div>
    </div>
  );
}
