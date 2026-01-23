import { redirect } from "next/navigation";

export default function DatasetsPage() {
  redirect("/dashboard/evals?tab=datasets");
}
