import type { OrgBranding } from '@/contexts/OrgContext';
import type { CronogramaView, PlanItem, Insights } from '@/lib/cronograma';
import { buildDemoStatsSeed } from '@/lib/demo-org-seed';
import { addDaysToDateKey, toBrtDateKey } from '@/lib/brt-date';
import { getSubjects, getTopics } from '@/constants/taxonomy';
import materialFiles from './material-files.json';

export const demoId = (n: number) => `${n.toString(16).padStart(8, '0')}-0000-4000-8000-${n.toString(16).padStart(12, '0')}`;

/** One cast, one clock and the official taxonomy for every new demo module. */
export function buildDemoFixtures(org: Pick<OrgBranding, 'id' | 'slug'>, now = new Date()) {
  const today = toBrtDateKey(now);
  const date = (offset: number) => addDaysToDateKey(today, offset);
  const at = (offset: number, time = '19:00') => `${date(offset)}T${time}:00-03:00`;
  const seed = buildDemoStatsSeed();
  const students = seed.students;
  const subjects = ['Matemática', 'Física', 'Biologia', 'Química', 'História', 'Língua Portuguesa'];
  const topics = subjects.map((subject, i) => ({ subject, discipline: getTopics(subject)[[6, 1, 4, 2, 6, 0][i]] }));
  const examDate = date(180);
  const classes = ['Intensivo ENEM', 'Medicina • Manhã', 'Extensivo • Noite'].map((name, i) => ({
    id: demoId(100 + i), org_id: org.id, name, goal: i === 1 ? 'MED' : 'ENEM', exam_date: examDate,
    default_review_weekdays: [6], archived_at: null as string | null, created_at: at(-90), updated_at: at(-2),
    student_count: students.filter((_, j) => j % 3 === i).length,
  }));
  const plan = {
    id: demoId(200), exam_date: examDate, capacity: { '0': 90, '1': 180, '2': 180, '3': 180, '4': 180, '5': 150, '6': 120 },
    review_weekdays: [6], schedule_rules: { blocks: [{ kind: 'simulado' as const, weekday: 0, minutes: 90 }, { kind: 'redacao' as const, weekday: 5, minutes: 50 }], start_times: { '1': '14:00', '2': '14:00', '3': '14:00', '4': '14:00', '5': '14:00' } },
    subject_weights: Object.fromEntries(subjects.map((s, i) => [s, i < 2 ? 2 : 1])), version: 3, class_id: classes[0].id,
  };
  const items: PlanItem[] = Array.from({ length: 73 }, (_, d) => d - 30).flatMap((offset) =>
    Array.from({ length: 3 }, (_, j) => {
      const i = ((offset + 30) * 3 + j) % topics.length;
      const { subject, discipline } = topics[i];
      const area = subject === 'Matemática' ? 'matematica' : ['Física', 'Química', 'Biologia'].includes(subject) ? 'natureza' : subject === 'História' ? 'humanas' : 'linguagens';
      return {
        id: demoId(1000 + (offset + 30) * 3 + j), node_id: demoId(300 + i), code: `DEMO-${i + 1}`, topic: discipline, subject,
        area, area_label: { matematica: 'Matemática', natureza: 'Ciências da Natureza', humanas: 'Ciências Humanas', linguagens: 'Linguagens' }[area],
        q_subject: subject, q_discipline: discipline, difficulty: 2, kind: j === 2 ? 'review' : 'study', date: date(offset),
        minutes: j === 2 ? 20 : 45, status: offset < 0 || (offset === 0 && j === 0) ? 'done' : 'pending', pinned: false,
        source: 'planner', projected: false, position: j, review_due_on: j === 2 ? date(offset) : null, depends_on_late: [],
      } satisfies PlanItem;
    }));
  const view = (start = today, count = 7): CronogramaView => {
    const dates = Array.from({ length: count }, (_, i) => addDaysToDateKey(start, i));
    return {
      plan, today, range: { start, days: count }, class: { ...classes[0] },
      days: dates.map((d) => ({ date: d, minutes: 110, capacity: 180, ratio: 110 / 180, level: 'green', blocked: false,
        blocks: [{ kind: 'flashcards', label: 'Revisar flashcards', minutes: 10, auto: true, status: 'pending', detail: '12 cartões para revisar' }],
        classes: [{ key: `class-${d}`, date: d, starts_at: '08:00', ends_at: '09:30', minutes: 90, subject: 'Matemática', title: 'Probabilidade na prática', plurall_url: null, slot_id: demoId(500), exception_id: null, changed: false, attendance: null }],
        start_time: '14:00',
      })), items: items.filter((it) => dates.includes(it.date)), projection: [],
    };
  };
  const insights: Insights = {
    days_to_exam: 180, weeks_to_exam: 26, studied: 91, total: 176, coverage_pct: 52, pace: 'adiantado', pace_delta: 7, ideal_studied: 84,
    left_out: 8, left_out_by_area: [{ area: 'natureza', label: 'Ciências da Natureza', count: 5 }, { area: 'humanas', label: 'Ciências Humanas', count: 3 }],
    by_area: [{ area: 'matematica', label: 'Matemática', total: 38, studied: 24, pct: 63 }, { area: 'natureza', label: 'Natureza', total: 68, studied: 36, pct: 53 }, { area: 'humanas', label: 'Humanas', total: 42, studied: 19, pct: 45 }, { area: 'linguagens', label: 'Linguagens', total: 28, studied: 12, pct: 43 }],
    streak_days: 12, retention_pct: 84, reviews_due_today: 3, reviews_overdue_today: 0, brake_today: false, weekly_minutes: 1090,
    studied_minutes_7d: 842, studied_minutes_prev_7d: 718, done_minutes_7d: 842, planned_minutes_7d: 1090, done_minutes_prev_7d: 718, planned_minutes_prev_7d: 1090,
  };
  const liveClasses = ['Probabilidade sem mistério', 'Ecologia: conexões que caem no ENEM', 'Redação 900+: repertório e argumentação', 'Dinâmica: forças no cotidiano', 'Estequiometria na prática', 'Brasil República em mapas mentais'].map((title, i) => ({
    id: demoId(600 + i), title, description: i === 0 ? 'Resolução comentada, enquete ao vivo e espaço para tirar dúvidas com a Profa. Marina.' : 'Aula com resolução de exercícios e participação da turma.',
    starts_at: at(i === 0 ? 1 : -i * 3), duration_minutes: 90, status: i === 0 ? 'scheduled' : 'ended', creator_name: ['Marina Oliveira', 'Rafael Mendes', 'Juliana Martins'][i % 3],
  }));
  const recentClasses = liveClasses.slice(1).map((c, i) => ({ live_class_id: c.id, title: c.title, starts_at: c.starts_at, engagement_score: [92, 87, 81, 85, 76][i] }));
  const liveFounder = () => ({
    focus_class: liveClasses.find((c) => c.status === 'scheduled') ?? liveClasses[0], reference_class: liveClasses.find((c) => c.status === 'ended'), has_history: true,
    kpis: { presence_count: 24, presence_pct: 88.9, avg_duration_minutes: 78, engagement_overall: 83, poll_response_rate: 87.5, quiz_avg_accuracy: 79.2 },
    timeline: [8, 19, 24, 24, 23, 24, 22, 20].map((em_sala, i) => ({ label: `${String(19 + Math.floor(i * 10 / 60)).padStart(2, '0')}:${String(i * 10 % 60).padStart(2, '0')}`, em_sala, ativos: Math.round(em_sala * 0.84) })),
    interactions_breakdown: [{ key: 'chat', label: 'Chat', value: 74 }, { key: 'poll', label: 'Enquetes', value: 63 }, { key: 'reaction', label: 'Reações', value: 48 }, { key: 'raise_hand', label: 'Mão levantada', value: 12 }],
    top_participants: students.slice(0, 5).map((s, i) => ({ profile_id: s.id, name: s.full_name, presence_pct: 100 - i * 2, quiz_pct: [100, 90, 90, 80, 80][i], interactions: 23 - i * 3 })),
    insights: ['A turma manteve participação alta durante a resolução de exercícios.', 'As enquetes mobilizaram 21 dos 24 alunos presentes.', 'Retome o princípio multiplicativo na próxima aula para reforçar a aprendizagem.'],
  });
  const liveStudent = () => ({ next_class: liveClasses.find((c) => c.status === 'scheduled') ?? null, attended_classes: 11, total_ended_classes: 12, presence_pct: 91.7, engagement_avg: 84, engagement_delta_last4_pp: 9,
    engagement_trend: [...recentClasses].reverse().map((c) => ({ label: new Date(c.starts_at).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }), engagement_score: c.engagement_score })), recent_classes: recentClasses, history: recentClasses,
  });
  const magicList = { id: demoId(700), week_start: date(-((new Date(`${today}T12:00:00Z`).getUTCDay() + 6) % 7)), status: 'ready', topics: topics.slice(0, 5).map((t, i) => ({ ...t, qty: 2, reason: i < 3 ? 'erro_recente' : 'nivel_baixo', temperature: 88 - i * 9, mastery: 43 + i * 6 })), total_questions: 10, session_id: null as string | null, score: null as number | null, total: null as number | null, completed_at: null as string | null };
  const errors = topics.map((t, i) => ({ ...t, answers: 28 + i * 7, correct: 13 + i * 5, accuracy: 46 + i * 5, mastery: 43 + i * 6, temperature: 88 - i * 9, heat: 88 - i * 9, last_error_at: at(-i), questions: [] }));
  const decks = ['Probabilidade e combinatória', 'Ecologia: relações e ciclos', 'Física: leis de Newton', 'Química: conceitos essenciais'].map((title, i) => ({ id: demoId(800 + i), org_id: org.id, owner_user_id: null, title, subject: topics[[0, 2, 1, 3][i]].subject, discipline: topics[[0, 2, 1, 3][i]].discipline, visible_class_ids: null, card_count: 6, mine: false, source: 'school', due: 4, new: 2, today: 6, pending: 0, shared: true, title_status: 'approved', title_note: null }));
  const cardContent = [
    [['O que é um evento complementar?', 'É o conjunto dos resultados que não pertencem ao evento A. P(Aᶜ) = 1 − P(A).'], ['Quando somar probabilidades?', 'Em eventos mutuamente exclusivos: P(A ∪ B) = P(A) + P(B).'], ['Qual é a probabilidade de sair um número par em um dado?', '3 resultados favoráveis entre 6 possíveis: 3/6 = 1/2.'], ['Como calcular a probabilidade condicional?', 'P(A | B) = P(A ∩ B) / P(B), com P(B) > 0.'], ['Quando dois eventos são independentes?', 'Quando a ocorrência de um não altera a probabilidade do outro.'], ['Qual a diferença entre arranjo e combinação?', 'No arranjo a ordem importa; na combinação, não.']],
    [['O que é uma cadeia alimentar?', 'Sequência de transferência de matéria e energia entre os organismos.'], ['Qual o papel dos decompositores?', 'Reciclar nutrientes, transformando matéria orgânica em substâncias inorgânicas.'], ['Por que a energia diminui entre níveis tróficos?', 'Parte é dissipada como calor em processos metabólicos.'], ['O que é mutualismo?', 'Relação ecológica em que ambas as espécies se beneficiam.'], ['O que é eutrofização?', 'Excesso de nutrientes na água que favorece algas e reduz o oxigênio disponível.'], ['Como o carbono retorna à atmosfera?', 'Pela respiração, decomposição e combustão.']],
    [['Qual é a segunda lei de Newton?', 'A força resultante é igual à massa multiplicada pela aceleração: F = m · a.'], ['O que diz a lei da inércia?', 'Sem força resultante, o corpo mantém seu estado de repouso ou movimento retilíneo uniforme.'], ['Como calcular o peso?', 'P = m · g. Peso é uma força e sua unidade é o newton.'], ['O que é atrito?', 'Força de contato que se opõe ao deslizamento ou à sua tendência.'], ['Ação e reação se anulam?', 'Não. As duas forças atuam em corpos diferentes.'], ['Qual a unidade de aceleração?', 'Metro por segundo ao quadrado: m/s².']],
    [['O que representa um mol?', 'Uma quantidade de matéria com aproximadamente 6,02 × 10²³ entidades.'], ['O que é massa molar?', 'A massa de um mol da substância, expressa em g/mol.'], ['Como calcular a quantidade de matéria?', 'n = m/M: divida a massa pela massa molar.'], ['Por que balancear uma reação?', 'Para respeitar a conservação dos átomos e da massa.'], ['O que é reagente limitante?', 'É o reagente consumido primeiro, que limita a quantidade de produto.'], ['Como calcular o rendimento?', 'Rendimento = quantidade obtida / quantidade teórica × 100%.']],
  ];
  const cards = (deckId: string) => (cardContent[decks.findIndex((d) => d.id === deckId)] ?? cardContent[0]).map(([front, back], i) => ({ id: `${deckId}-${i}`, deck_id: deckId, front, back, position: i, is_new: i > 3, review_status: 'approved', review_note: null }));
  const files = [materialFiles.probabilidade, materialFiles.dinamica, materialFiles.ecologia, materialFiles.estequiometria];
  const materials = topics.slice(0, 4).map((t, i) => ({ id: demoId(900 + i), title: ['Guia de probabilidade • teoria e exemplos', 'Dinâmica em mapas mentais', 'Ecologia: revisão essencial', 'Estequiometria passo a passo'][i], description: 'Resumo da aula, exemplos resolvidos e espaço para suas anotações.', ...t, visible_class_ids: null, ...files[i], position: i, created_at: at(-3 - i), annotated_pages: i === 0 ? 1 : 0 }));
  const announcements = [
    ['Plantão de dúvidas: vamos fechar a semana juntos?', 'Na próxima aula vamos resolver as questões mais pedidas pela turma.\nTraga suas dúvidas de probabilidade e combinatória.\nO material de apoio já está disponível na biblioteca.'],
    ['Novo simulado ENEM disponível', 'Separe um horário tranquilo e prepare seu ambiente de prova.\nApós a conclusão, confira seu desempenho por área e a revisão comentada.'],
    ['Proposta de redação da semana', 'Tema: os desafios da inclusão digital no Brasil.\nUse repertório sociocultural e proponha uma intervenção completa.\nEnvie sua redação até sexta-feira.'],
    ['Parabéns pela evolução, turma!', 'A participação nas aulas cresceu nesta semana.\nContinuem com as revisões do cronograma e os flashcards diários.'],
  ].map(([title, body], i) => ({ id: demoId(950 + i), title, body, image_url: null, link_url: `/partners/${org.slug}/student/${i === 2 ? 'redacoes' : i === 1 ? 'simulado' : 'aulas-vivo'}`, is_important: i === 1, visible_class_ids: null, expires_at: null, created_at: at(-i), audience: 27, read_count: 24 - i * 3, ack_count: i === 1 ? 21 : 0, icon: 'book', target_plan: 'all', source: 'school', is_read: i > 1 }));
  const calendar = Array.from({ length: 15 }, (_, i) => ({ id: demoId(980 + i), source: 'event', kind: ['aula', 'prova', 'prazo', 'evento'][i % 4], title: ['Aula ao vivo • Probabilidade sem mistério', 'Simulado ENEM • Ciências da Natureza', 'Entrega da redação da semana', 'Plantão de dúvidas com a coordenação'][i % 4], description: 'Atividade da turma Intensivo ENEM. Confira o material e prepare suas dúvidas.', starts_at: at(i * 2 - 10), ends_at: at(i * 2 - 10, '20:30'), all_day: false, location: 'Portal Study Track', link_url: null, visible_class_ids: null, occurrence_date: date(i * 2 - 10) }));
  const links = [{ id: demoId(990), title: 'Biblioteca de materiais', url: `/partners/${org.slug}/student/materiais`, icon: 'book', embeddable: false, embed_reason: 'Abra a biblioteca no portal', position: 0, active: true, visible_class_ids: null }, { id: demoId(991), title: 'Calendário da turma', url: `/partners/${org.slug}/student/calendario`, icon: 'calendar', embeddable: false, embed_reason: null, position: 1, active: true, visible_class_ids: null }];
  const reportDays = Array.from({ length: 30 }, (_, i) => ({ date: date(i - 29), seconds: [5400, 7200, 6300, 8400, 4500, 3600, 2100][i % 7], manual_seconds: 1200 }));
  const totalSeconds = reportDays.reduce((sum, d) => sum + d.seconds, 0);
  const bySubject = topics.map((t, i) => ({ subject: t.subject, seconds: Math.floor(totalSeconds / 6) + (i === 0 ? totalSeconds % 6 : 0), sessions: 9 + i, timer_seconds: 21600, manual_seconds: 6000, disciplines: [{ discipline: t.discipline, seconds: Math.floor(totalSeconds / 6) }] }));
  const timerReport = { from: date(-29), to: today, total_seconds: totalSeconds, timer_seconds: totalSeconds - 36000, manual_seconds: 36000, sessions: 69, by_subject: bySubject, by_day: reportDays };
  const timerStudents = students.map((s, i) => ({ user_id: s.id, name: s.full_name, seconds: Math.max(7200, totalSeconds - i * 5400), sessions: 69 - i, last_at: at(-i % 3), subjects: bySubject.map((b) => ({ subject: b.subject, seconds: Math.floor(Math.max(7200, totalSeconds - i * 5400) / 6) })) }));
  const orgSeconds = timerStudents.reduce((sum, s) => sum + s.seconds, 0);
  const orgTimerReport = { ...timerReport, total_seconds: orgSeconds, timer_seconds: orgSeconds, manual_seconds: 0, active_students: students.length, avg_seconds_active: Math.round(orgSeconds / students.length), students: timerStudents, by_subject: bySubject.map((b, i) => ({ ...b, seconds: Math.floor(orgSeconds / 6) + (i === 0 ? orgSeconds % 6 : 0) })) };
  const plans = ['ENEM Essencial', 'Medicina Premium', 'Extensivo Completo'].map((name, i) => ({ id: demoId(400 + i), name, description: ['Questões, simulados e acompanhamento da turma.', 'Preparação completa com redações e mentorias.', 'Todas as matérias com cronograma e revisão inteligente.'][i], price_cents: [14990, 29990, 19990][i], duration_days: 30, credits_limit: [4, 8, 6][i], credits_period: 'month', is_active: true, students_total: classes[i].student_count }));
  return { today, date, at, seed, students, subjects: getSubjects().map((subject) => ({ subject, display_name: subject })), topics, classes, plan, items, view, insights, liveClasses, liveFounder, liveStudent, magicList, errors, decks, cards, materials, announcements, calendar, links, timerReport, orgTimerReport, plans };
}
