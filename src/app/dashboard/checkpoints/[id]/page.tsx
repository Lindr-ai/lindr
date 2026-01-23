import { redirect } from "next/navigation";

export default async function CheckpointDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  redirect(`/dashboard/evals/checkpoints/${id}`);
}
