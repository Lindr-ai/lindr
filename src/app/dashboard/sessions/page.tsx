import { redirect } from "next/navigation";

export default function SessionsPage() {
  redirect("/dashboard/monitoring?tab=sessions");
}
