import { redirect } from "next/navigation";

export default function NewDatasetPage() {
  redirect("/dashboard/evals/datasets/new");
}
