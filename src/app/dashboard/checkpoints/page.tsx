import { redirect } from "next/navigation";

export default function CheckpointsPage() {
  redirect("/dashboard/evals?tab=checkpoints");
}
