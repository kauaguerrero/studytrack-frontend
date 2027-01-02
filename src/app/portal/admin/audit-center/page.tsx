import { redirect } from 'next/navigation';

/**
 * Audit Center virou a aba "auditoria" do Question Center — ver
 * `src/app/portal/admin/question-center/page.tsx` e
 * `src/components/admin/question-center/AuditTab.tsx`.
 * Redirect mantido pra não quebrar favoritos/links antigos.
 */
export default function AuditCenterRedirect() {
  redirect('/portal/admin/question-center?tab=auditoria');
}
