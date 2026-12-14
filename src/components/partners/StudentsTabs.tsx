'use client';

// Abas da área de alunos (08/12): Alunos · Mensalidades · Adicionar. Antes eram três
// itens soltos no menu ("Alunos", "Adicionar Alunos", "Planos"); a mensalidade passou a
// morar na turma e o menu ficou só com Alunos e Turmas.

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { UserPlus, Users, WalletCards } from 'lucide-react';
import { useOrg } from '@/contexts/OrgContext';
import { onBrandText } from '@/lib/brand-color';
import { cn } from '@/lib/utils';

export function StudentsTabs({ className }: { className?: string }) {
  const { org, userProfile } = useOrg();
  const pathname = usePathname() ?? '';
  const base = `/partners/${org.slug}`;
  const isAssociate = userProfile.role === 'associate';
  const perms = userProfile.associatePermissions;
  const tabs = [
    ...(!isAssociate || perms?.can_view_students ? [{ href: `${base}/alunos`, label: 'Alunos', icon: Users, exact: true }] : []),
    ...(!isAssociate && org.permissions?.planos_enabled !== false
      ? [{ href: `${base}/planos`, label: 'Mensalidades', icon: WalletCards, exact: false }] : []),
    ...(!isAssociate || perms?.can_add_students ? [{ href: `${base}/alunos/convidar`, label: 'Adicionar', icon: UserPlus, exact: false }] : []),
  ];
  if (tabs.length < 2) return null;

  return (
    <nav aria-label="Área de alunos" className={cn('-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5', className)}>
      {tabs.map(({ href, label, icon: Icon, exact }) => {
        const on = exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
        return (
          <Link key={href} href={href} aria-current={on ? 'page' : undefined}
            className={cn('inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-[12.5px] font-bold transition',
              on ? 'border-transparent' : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-white/10 dark:text-white/70 dark:hover:bg-white/10')}
            style={on ? { background: 'var(--brand-primary)', color: onBrandText(org.brand_primary) } : undefined}>
            <Icon className="h-4 w-4" /> {label}
          </Link>
        );
      })}
    </nav>
  );
}
