// Mensagens do card "Como você está indo": transforma os números do /insights em frases
// diretas, com uma ação quando existe uma (ex.: abrir a rotina). Puro, testado em
// src/__tests__/cronograma/coach.test.ts.
import { formatDayMonth, formatMinutes, type Insights } from '@/lib/cronograma';

export type CoachTone = 'alert' | 'warn' | 'good' | 'info';
export type CoachAction = 'routine' | 'start';
export interface CoachMessage {
  id: string;
  tone: CoachTone;
  title: string;
  body: string;
  action?: { kind: CoachAction; label: string };
  /** Vai para o destaque mesmo sendo positiva (o "Tudo em dia"). */
  main?: boolean;
}

/** Arredonda para 10 min (mínimo 10) — "adicione 50min por dia" lê melhor que 48min. */
function per10(m: number): number {
  return Math.max(10, Math.round(m / 10) * 10);
}

function hours(m: number): string {
  return formatMinutes(Math.max(0, Math.round(m)));
}

/** Projeção de cobertura na prova e a área mais atrás (para "onde focar"). */
export function onTrackBody(d: Insights): string {
  const ahead = d.pace === 'adiantado' && d.pace_delta > 0;
  const meta = d.ideal_studied > 0
    ? `Você estudou ${d.studied} ${d.studied === 1 ? 'conteúdo' : 'conteúdos'} e a meta até hoje era ${d.ideal_studied}${ahead ? ` — ${d.pace_delta} à frente` : ''}.`
    : `Você já estudou ${d.studied} ${d.studied === 1 ? 'conteúdo' : 'conteúdos'} e o plano está começando no ritmo certo.`;
  const projected = d.total > 0 ? Math.round((100 * (d.total - d.left_out)) / d.total) : 0;
  const route = d.left_out > 0
    ? `Mantendo ${hours(d.weekly_minutes)} por semana, você chega à prova com ${projected}% do conteúdo visto, começando pelo que mais cai.`
    : `Mantendo ${hours(d.weekly_minutes)} por semana, todo o conteúdo cabe até a prova.`;
  const areas = d.by_area.filter((a) => a.area !== 'geral' && a.total > 0);
  const weakest = [...areas].sort((a, b) => a.pct - b.pct)[0];
  const focus = weakest ? ` Para não atrasar, dê atenção a ${weakest.label} (${weakest.pct}% visto)${d.reviews_due_today ? ' e às revisões de hoje' : ''}.` : '';
  return `${meta} ${route}${focus}`;
}

export function coachMessages(d: Insights): CoachMessage[] {
  const out: CoachMessage[] = [];
  const done7 = d.done_minutes_7d ?? 0;
  const planned7 = d.planned_minutes_7d ?? 0;
  const donePrev = d.done_minutes_prev_7d ?? 0;
  const extra = d.extra_weekly_minutes ?? 0;
  const behind = d.pace === 'atrasado' ? Math.abs(d.pace_delta) : 0;

  // 1) Ritmo caiu em relação à semana anterior (ou quase nada cumprido do planejado).
  const dropped = donePrev >= 60 && done7 < donePrev * 0.6;
  const lowCompletion = planned7 >= 120 && done7 < planned7 * 0.5;
  if (dropped || lowCompletion) {
    out.push({
      id: 'ritmo-caiu',
      tone: 'alert',
      title: 'Você diminuiu muito o ritmo',
      body: dropped
        ? `Nos últimos 7 dias você estudou ${hours(done7)}; na semana anterior foram ${hours(donePrev)}. Retome hoje pelo primeiro card do dia: um conteúdo já faz a sequência voltar.`
        : `Dos ${hours(planned7)} planejados nos últimos 7 dias, você cumpriu ${hours(done7)}. Se a rotina ficou pesada, ajuste os horários para o plano caber na sua semana.`,
      action: dropped ? { kind: 'start', label: 'Começar o card de hoje' } : { kind: 'routine', label: 'Ajustar minha rotina' },
    });
  }

  // 1b) Dias só de revisão demais (o aluno marca quantos quiser): o backend só manda quando
  // esses dias realmente deixam conteúdo de fora até a prova.
  if (d.review_overload) {
    const o = d.review_overload;
    const n = o.review_days.length;
    const extraOut = o.left_out - o.left_out_without_review_days;
    out.push({
      id: 'revisao-demais',
      tone: 'warn',
      title: `Revisões demais: ${n} ${n === 1 ? 'dia' : 'dias'} só de revisão`,
      body: `Revisar é ótimo, mas do jeito que está ${o.left_out} ${o.left_out === 1 ? 'conteúdo fica' : 'conteúdos ficam'} para depois da prova, ${extraOut === o.left_out ? 'todos' : `${extraOut} deles`} por causa dos dias só de revisão. Isso pode atrasar o seu progresso: se der, deixe menos dias só de revisão.`,
      action: { kind: 'routine', label: 'Ajustar meus dias de revisão' },
    });
  }

  // 2) Conteúdo que não cabe até a prova: quanto tempo a mais resolve.
  if (d.left_out > 0 && extra > 0 && !d.review_overload) {
    const perWeekday = per10(extra / 5);
    const most = d.left_out_by_area[0]?.label;
    out.push({
      id: 'cobertura',
      tone: behind > 0 ? 'warn' : 'info',
      title: behind > 0 ? `Adicione ${hours(extra)} por semana para cobrir tudo` : `Quer cobrir 100%? +${hours(extra)} por semana`,
      body: `${d.routine_change ? `Com a sua rotina (${hours(d.weekly_minutes)} por semana agora e ${hours(d.routine_change.weekly_minutes)} a partir de ${formatDayMonth(d.routine_change.from)})` : `No ritmo atual (${hours(d.weekly_minutes)} por semana)`}, ${d.left_out} ${d.left_out === 1 ? 'conteúdo fica' : 'conteúdos ficam'} para depois da prova${most ? ` (a maioria de ${most})` : ''}. Somando cerca de ${hours(perWeekday)} por dia de segunda a sexta, a cobertura de conteúdos chega até o ENEM.`,
      action: { kind: 'routine', label: 'Ajustar minha rotina' },
    });
  } else if (behind > 0) {
    out.push({
      id: 'atrasado',
      tone: 'warn',
      title: `${behind} ${behind === 1 ? 'conteúdo' : 'conteúdos'} atrás do ideal`,
      body: 'Ainda dá para alcançar: cumprir os cards de cada dia já recupera a diferença aos poucos. Se faltar tempo, aumente um pouco a rotina.',
      action: { kind: 'routine', label: 'Ajustar minha rotina' },
    });
  }

  // 3) Revisões e memória.
  if (d.brake_today) {
    out.push({
      id: 'so-revisao',
      tone: 'info',
      title: 'Hoje é dia de consolidar',
      body: `${d.reviews_due_today} ${d.reviews_due_today === 1 ? 'revisão' : 'revisões'} no quadro${d.reviews_overdue_today ? `, ${d.reviews_overdue_today} ${d.reviews_overdue_today === 1 ? 'atrasada' : 'atrasadas'}` : ''}. Revisar antes de avançar é o que faz o conteúdo ficar.`,
    });
  } else if (d.retention_pct != null && d.retention_pct < 60) {
    out.push({
      id: 'memoria',
      tone: 'warn',
      title: `Sua memória está em ${d.retention_pct}%`,
      body: 'Você está esquecendo parte do que estudou. Faça as revisões do dia antes do conteúdo novo: são curtas e seguram o que já foi visto.',
    });
  }

  // 4) Reconhecimento: o que está indo bem.
  if (!dropped && donePrev >= 60 && done7 >= donePrev * 1.25) {
    out.push({ id: 'acelerou', tone: 'good', title: 'Voltou com tudo!', body: `${hours(done7)} de estudo nos últimos 7 dias, ${hours(done7 - donePrev)} a mais que na semana anterior.` });
  }
  if (d.streak_days >= 3) {
    out.push({ id: 'sequencia', tone: 'good', title: `${d.streak_days} dias seguidos`, body: 'Sua sequência está viva. Cumpra o dia de hoje para não quebrar.' });
  }

  // Sem ajuste real: "Tudo em dia", dizendo por que bate com a meta e onde focar.
  if (!out.some((m) => m.tone === 'alert' || m.tone === 'warn')) {
    out.push({ id: 'em-dia', tone: 'good', title: 'Tudo em dia', body: onTrackBody(d), main: true });
  }
  const order: Record<CoachTone, number> = { alert: 0, warn: 1, info: 2, good: 3 };
  return out.sort((a, b) => Number(!!b.main) - Number(!!a.main) || order[a.tone] - order[b.tone]);
}
