import { SurveyClient } from './survey-client';

export default async function SurveyPage({
  params,
  searchParams,
}: {
  params: Promise<{ studyId: string }>;
  searchParams: Promise<{ PROLIFIC_PID?: string; test?: string }>;
}) {
  const { studyId } = await params;
  const { PROLIFIC_PID, test } = await searchParams;

  return <SurveyClient studyId={studyId} prolificPid={PROLIFIC_PID || null} isTest={test === 'true'} />;
}
