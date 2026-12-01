import AulasVivoDashboardClient from './AulasVivoDashboardClient';

export default async function AulasVivoFounderPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <AulasVivoDashboardClient slug={slug} />;
}
