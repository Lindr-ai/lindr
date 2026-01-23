"use client";

import { useEffect } from "react";
import { useAuth, useUser } from "@/lib/auth";
import { initAmplitude, identifyUser, resetUser } from "@/lib/analytics/amplitude";

export function AnalyticsProvider({ children }: { children: React.ReactNode }) {
  const { isSignedIn, userId, orgId } = useAuth();
  const { user } = useUser();

  // Initialize Amplitude on mount
  useEffect(() => {
    initAmplitude();
  }, []);

  // Identify user when auth state changes
  useEffect(() => {
    if (isSignedIn && userId && user) {
      identifyUser(userId, {
        email: user.primaryEmailAddress?.emailAddress || user.emailAddresses?.[0]?.emailAddress,
        name: user.fullName,
        organization_id: orgId,
        image_url: user.imageUrl,
      });
    } else if (!isSignedIn) {
      resetUser();
    }
  }, [isSignedIn, userId, orgId, user]);

  return <>{children}</>;
}
