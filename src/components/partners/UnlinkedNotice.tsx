'use client';

// Aviso depois do cadastro: alunos que entraram, mas ficaram sem vínculo no Galileu.

import Link from 'next/link';
import { Link2 } from 'lucide-react';
import { useOrg } from '@/contexts/OrgContext';

export interface UnlinkedStudent {
  name: string;
  email: string;
  reason: string;
}

export function UnlinkedNotice({ students }: { students?: UnlinkedStudent[] }) {
  const { org, userProfile } = useOrg();
  if (!students?.length) return null;
  const one = students.length === 1;
  return (
    <div role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-950/30 dark:text-amber-200">
      <p className="font-semibold">
        {one ? '1 aluno ficou sem vínculo com o Galileu' : `${students.length} alunos ficaram sem vínculo com o Galileu`}
      </p>
      <p className="mt-1 text-[13px]">
        {one ? 'Ele usa o portal normalmente, só o financeiro não aparece.' : 'Eles usam o portal normalmente, só o financeiro não aparece.'}{' '}
        Confira a matrícula e o CPF no Galileu e depois faça o vínculo em Integrações.
      </p>
      <ul className="mt-2 max-h-52 space-y-1 overflow-y-auto text-[13px]">
        {students.map((s) => (
          <li key={s.email} className="break-words"><strong>{s.name}</strong>: {s.reason}</li>
        ))}
      </ul>
      {userProfile.role === 'associate' ? (
        <p className="mt-3 text-[13px] font-semibold">Avise a gestão da escola: só ela acessa Integrações.</p>
      ) : (
        <Link href={`/partners/${org.slug}/integracoes?filtro=sem`}
          className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-amber-900 px-4 py-2 text-[13px] font-bold text-white dark:bg-amber-200 dark:text-amber-950">
          <Link2 className="h-4 w-4" /> Vincular em Integrações
        </Link>
      )}
    </div>
  );
}
