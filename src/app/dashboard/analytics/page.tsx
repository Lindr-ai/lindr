import { redirect } from "next/navigation";

export default function AnalyticsPage() {
  redirect("/dashboard/monitoring?tab=analytics");
}
