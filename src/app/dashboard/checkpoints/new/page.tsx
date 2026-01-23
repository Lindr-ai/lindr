import { redirect } from "next/navigation";

export default function NewCheckpointPage() {
  redirect("/dashboard/evals/checkpoints/new");
}
