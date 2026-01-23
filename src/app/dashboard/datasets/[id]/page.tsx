import { redirect } from "next/navigation";

export default async function DatasetDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  redirect(`/dashboard/evals/datasets/${id}`);
}
