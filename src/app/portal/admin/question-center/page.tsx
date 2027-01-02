'use client';

/**
 * Question Center — casca com abas para o pipeline de conteúdo do admin:
 * ETL (inserção) → Curadoria (revisão) → Auditoria (selo de prova segura).
 *
 * Substitui as rotas separadas `/portal/admin/audit-center` e
 * `/portal/admin/questions` (ambas viraram redirect pra cá). Cada aba é um
 * componente extraído sem alteração de lógica — ver
 * `src/components/admin/question-center/{AuditTab,CuradoriaTab}.tsx`.
 *
 * A aba ETL é `EtlTab.tsx` — cobertura ao vivo (sem tabela de lote).
 */

import { Suspense, useCallback, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { MC, McSegmented } from '@/components/admin/mc-ui';
import { AuditTab } from '@/components/admin/question-center/AuditTab';
import { CuradoriaTab } from '@/components/admin/question-center/CuradoriaTab';
import { EtlTab } from '@/components/admin/question-center/EtlTab';

type TabKey = 'etl' | 'curadoria' | 'auditoria';

const TAB_OPTIONS: { key: TabKey; label: string }[] = [
  { key: 'etl', label: 'ETL' },
  { key: 'curadoria', label: 'Curadoria' },
  { key: 'auditoria', label: 'Auditoria' },
];

function QuestionCenterShell() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawTab = searchParams.get('tab');
  const tab: TabKey = rawTab === 'curadoria' || rawTab === 'auditoria' ? rawTab : 'etl';

  const setTab = useCallback((next: TabKey) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set('tab', next);
    router.replace(`/portal/admin/question-center?${params.toString()}`);
  }, [router, searchParams]);

  // Abas com um fluxo de revisão denso (hoje só Curadoria) portam sua barra
  // de ações pra dentro dessa faixa em vez de abrirem uma segunda faixa
  // própria — ver `headerSlot` em CuradoriaTab.tsx.
  const [tabHeaderSlot, setTabHeaderSlot] = useState<HTMLDivElement | null>(null);

  return (
    <div className="flex h-full min-h-0 w-full flex-col">
      <div className="mc-scope relative z-20 flex shrink-0 items-center gap-3 border-b px-4 py-2.5" style={{ borderColor: MC.border, background: MC.surface }}>
        <McSegmented<TabKey> options={TAB_OPTIONS} value={tab} onChange={setTab} />
        {tab === 'curadoria' && <div ref={setTabHeaderSlot} className="flex min-w-0 flex-1 items-center gap-2" />}
      </div>
      <div className="relative z-10 min-h-0 w-full flex-1 overflow-y-auto">
        {tab === 'etl' && <EtlTab />}
        {tab === 'curadoria' && <CuradoriaTab headerSlot={tabHeaderSlot} />}
        {tab === 'auditoria' && <AuditTab />}
      </div>
    </div>
  );
}

export default function QuestionCenterPage() {
  return (
    <Suspense fallback={null}>
      <QuestionCenterShell />
    </Suspense>
  );
}
