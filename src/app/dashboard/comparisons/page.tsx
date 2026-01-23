import { redirect } from "next/navigation";

export default function ComparisonsPage() {
  redirect("/dashboard/evals?tab=comparisons");
}
