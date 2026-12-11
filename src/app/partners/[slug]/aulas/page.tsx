import AulasFounderClient from './AulasFounderClient';

export default async function AulasFounderPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <AulasFounderClient slug={slug} />;
}
