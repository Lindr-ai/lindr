"use client";

import { Building2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useOrganization } from "@/lib/auth";

/**
 * Organization switcher component for open-source mode.
 * Shows the default organization (no switching in open-source mode).
 */
export function OrganizationSwitcher() {
  const { organization } = useOrganization();

  return (
    <Button
      variant="outline"
      className="w-full justify-start gap-2 px-3 py-2 border border-border/50 hover:border-primary/50 hover:bg-muted transition-all rounded-sm"
      disabled
    >
      <div className="flex items-center justify-center w-6 h-6 bg-primary/10 rounded-sm">
        <Building2 className="w-4 h-4 text-primary" />
      </div>
      <span className="truncate text-sm font-medium">
        {organization?.name || "Default Organization"}
      </span>
    </Button>
  );
}
