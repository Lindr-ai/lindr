import { redirect } from "next/navigation";

export default async function ComparisonDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  redirect(`/dashboard/evals/comparisons/${id}`);
}
