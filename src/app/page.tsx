import { redirect } from "next/navigation";

/**
 * Root page - redirect to dashboard.
 * In open-source mode, no authentication is required.
 */
export default function RootPage() {
  redirect("/dashboard");
}
