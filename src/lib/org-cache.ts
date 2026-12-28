// Depois de salvar configurações da escola no Flask, avisa o servidor do Next para esquecer
// a linha da org guardada em cache (60 s, lib/partner-org.ts). Sem isso, recarregar a página
// logo depois de salvar mostrava a configuração antiga. Falha aqui não atrapalha o salvamento.
export async function refreshOrgCache(slug: string): Promise<void> {
  try {
    await fetch(`/api/partners/${encodeURIComponent(slug)}/org-cache`, { method: 'POST' });
  } catch {
    // o cache expira sozinho em até 1 minuto
  }
}
