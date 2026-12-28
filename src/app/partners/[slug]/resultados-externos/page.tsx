import { redirect } from 'next/navigation';

// Resultados externos agora moram em Simulados (botão "Resultado externo" e na lista, marcados como externos).
export default async function ResultadosExternosPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  redirect(`/partners/${slug}/simulados`);
}
