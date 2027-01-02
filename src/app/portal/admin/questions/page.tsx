import { redirect } from 'next/navigation';

/**
 * Curadoria virou a aba "curadoria" do Question Center — ver
 * `src/app/portal/admin/question-center/page.tsx` e
 * `src/components/admin/question-center/CuradoriaTab.tsx`.
 * Redirect mantido pra não quebrar favoritos/links antigos.
 */
export default function CuradoriaRedirect() {
  redirect('/portal/admin/question-center?tab=curadoria');
}
