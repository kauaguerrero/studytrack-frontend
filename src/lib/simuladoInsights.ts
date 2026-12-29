/**
 * Números da tela de resultado do simulado (29/12/2026): acertos por questão, tempo
 * (total, médio, nas certas × erradas, mais demorada), assuntos com mais erros e os
 * assuntos que foram para "Meus erros". Função pura: a tela busca os dados e só desenha.
 *
 * Fontes: questões com gabarito vêm de GET /api/simulado/<id> depois de finalizar (durante
 * a prova o gabarito não vem); o tempo por questão é o mesmo snapshot enviado no /finish;
 * "Meus erros" é GET /api/student/analytics/my-errors (temas = matéria + assunto).
 */

export type QuestionStatus = 'right' | 'wrong' | 'blank' | 'annulled';

export interface InsightQuestion {
  id: string;
  subject?: string | null;
  topic?: string | null;
  correct_option?: string | null;
}

export interface TopicResult {
  key: string;
  subject: string;
  topic: string | null;
  correct: number;
  wrong: number;
  blank: number;
  total: number;
  pct: number;
}

export interface PerQuestion {
  index: number;
  id: string;
  status: QuestionStatus;
  secs: number | null;
  subject: string;
  topic: string | null;
}

export interface SimuladoInsights {
  total: number;
  counted: number;
  correct: number;
  wrong: number;
  blank: number;
  annulled: number;
  timeTakenSecs: number | null;
  avgSecs: number | null;
  avgRightSecs: number | null;
  avgWrongSecs: number | null;
  slowest: PerQuestion | null;
  /** Erradas respondidas em menos de RUSH_SECS: possível chute ou leitura apressada. */
  rushedWrong: number;
  perQuestion: PerQuestion[];
  /** Assuntos com pelo menos um erro ou questão em branco, do pior para o melhor. */
  weakTopics: TopicResult[];
  /** Assuntos com 100% (mais de uma questão ou única certa), para elogiar. */
  strongTopics: TopicResult[];
}

export const RUSH_SECS = 30;

export interface MyErrorsTopic {
  subject: string;
  discipline: string;
  questions?: { id: string }[];
}

const norm = (v: string | null | undefined) => (v ?? '').trim();

function avg(values: number[]): number | null {
  if (!values.length) return null;
  return Math.round(values.reduce((a, b) => a + b, 0) / values.length);
}

export function buildSimuladoInsights(input: {
  questions: InsightQuestion[];
  answers: Record<string, string | null | undefined>;
  annulledIds?: Iterable<string>;
  questionTimes?: Record<string, number> | null;
  timeTakenSecs?: number | null;
}): SimuladoInsights {
  const annulled = new Set(input.annulledIds ?? []);
  const times = input.questionTimes ?? {};
  const perQuestion: PerQuestion[] = input.questions.map((q, index) => {
    const answer = norm(input.answers[q.id]).toUpperCase();
    const key = norm(q.correct_option).toUpperCase();
    const status: QuestionStatus = annulled.has(q.id) ? 'annulled' : !answer ? 'blank' : answer === key ? 'right' : 'wrong';
    const raw = times[q.id];
    return {
      index, id: q.id, status,
      secs: typeof raw === 'number' && raw > 0 ? Math.round(raw) : null,
      subject: norm(q.subject) || 'Sem matéria',
      topic: norm(q.topic) || null,
    };
  });

  const count = (s: QuestionStatus) => perQuestion.filter((p) => p.status === s).length;
  const counted = perQuestion.filter((p) => p.status !== 'annulled').length;
  const timed = perQuestion.filter((p) => p.secs != null && p.status !== 'annulled');
  const timeTaken = input.timeTakenSecs && input.timeTakenSecs > 0 ? Math.round(input.timeTakenSecs) : null;
  const sumTimed = timed.reduce((a, p) => a + (p.secs ?? 0), 0);
  const avgSecs = counted ? (timeTaken != null ? Math.round(timeTaken / counted) : timed.length ? Math.round(sumTimed / timed.length) : null) : null;
  const slowest = timed.reduce<PerQuestion | null>((best, p) => (!best || (p.secs ?? 0) > (best.secs ?? 0) ? p : best), null);

  const topics = new Map<string, TopicResult>();
  perQuestion.forEach((p) => {
    if (p.status === 'annulled') return;
    const key = `${p.subject}||${p.topic ?? ''}`;
    const t = topics.get(key) ?? { key, subject: p.subject, topic: p.topic, correct: 0, wrong: 0, blank: 0, total: 0, pct: 0 };
    t.total += 1;
    if (p.status === 'right') t.correct += 1;
    else if (p.status === 'wrong') t.wrong += 1;
    else t.blank += 1;
    topics.set(key, t);
  });
  const all = [...topics.values()].map((t) => ({ ...t, pct: t.total ? Math.round((t.correct / t.total) * 100) : 0 }));
  const weakTopics = all
    .filter((t) => t.wrong + t.blank > 0)
    .sort((a, b) => (b.wrong + b.blank) - (a.wrong + a.blank) || a.pct - b.pct || a.subject.localeCompare(b.subject, 'pt-BR'));
  const strongTopics = all
    .filter((t) => t.correct === t.total && t.total > 0)
    .sort((a, b) => b.total - a.total || a.subject.localeCompare(b.subject, 'pt-BR'));

  return {
    total: perQuestion.length,
    counted,
    correct: count('right'),
    wrong: count('wrong'),
    blank: count('blank'),
    annulled: count('annulled'),
    timeTakenSecs: timeTaken,
    avgSecs,
    avgRightSecs: avg(timed.filter((p) => p.status === 'right').map((p) => p.secs as number)),
    avgWrongSecs: avg(timed.filter((p) => p.status === 'wrong').map((p) => p.secs as number)),
    slowest,
    rushedWrong: timed.filter((p) => p.status === 'wrong' && (p.secs ?? 0) < RUSH_SECS).length,
    perQuestion,
    weakTopics,
    strongTopics,
  };
}

/**
 * Temas de "Meus erros" que vieram deste simulado: os que têm uma questão errada aqui.
 * Sem a lista (falhou ao carregar), usa os assuntos errados do próprio simulado: é a mesma
 * regra do backend (erro em simulado entra em Meus erros até ser acertado depois).
 */
export function topicsSentToMyErrors(insights: SimuladoInsights, myErrors: MyErrorsTopic[] | null): { subject: string; topic: string | null; wrong: number }[] {
  const wrongIds = new Set(insights.perQuestion.filter((p) => p.status === 'wrong').map((p) => p.id));
  if (!wrongIds.size) return [];
  if (myErrors) {
    const hits = myErrors
      .map((t) => ({ subject: t.subject, topic: norm(t.discipline) || null, wrong: (t.questions ?? []).filter((q) => wrongIds.has(q.id)).length }))
      .filter((t) => t.wrong > 0);
    if (hits.length) return hits.sort((a, b) => b.wrong - a.wrong);
  }
  return insights.weakTopics.filter((t) => t.wrong > 0).map((t) => ({ subject: t.subject, topic: t.topic, wrong: t.wrong }));
}

export function formatSecs(secs: number | null | undefined): string {
  if (secs == null) return '—';
  const s = Math.max(0, Math.round(secs));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  if (h) return `${h}h ${String(m).padStart(2, '0')}min`;
  if (m) return r ? `${m}min ${String(r).padStart(2, '0')}s` : `${m}min`;
  return `${r}s`;
}
