import type { OrgBranding } from '@/contexts/OrgContext';
import type { StudyTimer } from '@/lib/timer';
import type { Card, ReviewGroup } from '@/lib/flashcards';
import { buildDemoFixtures, demoId } from './fixtures';
import { demoQuestions } from './questions';
import type { ResultBatch } from '@/lib/plurall-results';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

/** Explicit org-scoped adapter. Unknown demo operations fail closed, especially
 * live-room provisioning, AI, storage uploads and financial integrations. */
export function createDemoTransport(org: Pick<OrgBranding, 'id' | 'slug'>, now = new Date()) {
  const f = buildDemoFixtures(org, now);
  const questions = demoQuestions();
  const externalResults: ResultBatch[] = ['Diagnóstico ENEM', 'Simulado de evolução', 'Revisão geral ENEM'].map((title, i) => ({
    batch_id: demoId(4500 + i), title, day1_date: f.date(-35 + i * 14), day2_date: f.date(-28 + i * 14), is_enem_standard: true,
    totals: { linguagens: 45, humanas: 45, natureza: 45, matematica: 45 },
    rows: f.students.map((s, j) => ({ student_id: s.id, full_name: s.full_name, essay_score: 680 + (j % 6) * 40 + i * 20, linguagens_correct: 27 + j % 9 + i * 2, humanas_correct: 28 + j % 8 + i * 2, natureza_correct: 23 + j % 11 + i * 2, matematica_correct: 24 + j % 12 + i * 2 })),
  }));
  let timer: StudyTimer | null = null;
  let serial = 5000;
  let sessionAnswers: Record<string, string> = {};
  let sessionCompleted = false;
  let sessionStarted = now.toISOString();
  const sessionId = demoId(750);
  const annotations: Record<string, Record<string, unknown>> = {
    [demoId(900)]: { '1': { strokes: [], notes: [{ id: 'demo-note', x: 0.12, y: 0.7, text: 'Revisar a diferença entre eventos independentes e mutuamente exclusivos.' }] } },
  };
  const deckCards: Record<string, Card[]> = Object.fromEntries(f.decks.map((d) => [d.id, f.cards(d.id) as Card[]]));
  const reviewedCards = new Set<string>();
  const bankAnswers: Record<string, string> = {};
  let reviewGroups: ReviewGroup[] = [{
    deck: { id: demoId(890), title: 'Ecologia para revisar antes da prova', subject: 'Biologia', shared: true, published_title: null, published_subject: null },
    title_pending: true,
    author: { id: f.students[1].id, name: f.students[1].full_name, classes: [f.classes[0].name] },
    cards: f.cards(f.decks[1].id).slice(0, 2).map((c, i) => ({ ...c, id: demoId(895 + i), updated_at: f.at(-1) })),
    share_requests: [], approved_cards: 0,
  }];
  const questionLists = f.topics.slice(0, 3).map((t, i) => ({ id: demoId(4000 + i), title: `${t.discipline} • treino dirigido`, description: 'Exercícios autorais com resolução comentada para reforçar os conteúdos da semana.', ...t, question_ids: questions.filter((q) => q.subject === t.subject).map((q) => q.id), question_count: 2, is_published: true, created_by: null, created_at: f.at(-4), updated_at: f.at(-1), archived_at: null }));
  const slots = f.topics.map((t, i) => ({ id: demoId(500 + i), weekday: i % 5 + 1, starts_at: i < 3 ? '08:00' : '10:00', ends_at: i < 3 ? '09:30' : '11:30', ...t, title: t.discipline, plurall_url: null, valid_from: f.date(-60), valid_until: null }));
  const exceptions: Record<string, unknown>[] = [];
  const newId = () => demoId(serial++);
  const result = () => {
    const score = questions.filter((q) => sessionAnswers[q.id] === q.correct_option).length;
    return { session_id: sessionId, score, total: questions.length, percentage: score * 10, tri_score: null, time_taken_secs: 842,
      config: { origin: 'magic_list', mode: 'custom' }, results_by_subject: Object.fromEntries(f.topics.slice(0, 5).map((t) => {
        const qs = questions.filter((q) => q.subject === t.subject); const correct = qs.filter((q) => sessionAnswers[q.id] === q.correct_option).length;
        return [t.subject, { correct, total: qs.length, percentage: qs.length ? correct / qs.length * 100 : 0 }];
      })) };
  };

  function handle(input: RequestInfo | URL, init?: RequestInit): Response | undefined {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url, 'http://demo.local');
    const partnerPrefix = `/api/partners/${org.slug}`;
    const isPartner = url.pathname === partnerPrefix || url.pathname.startsWith(`${partnerPrefix}/`);
    const isStudent = url.pathname.startsWith('/api/student/cronograma') || url.pathname.startsWith('/api/student/lista-magica') || url.pathname.startsWith('/api/student/announcements') || url.pathname === '/api/student/analytics/my-errors';
    const isSimulado = url.pathname.startsWith('/api/simulado/');
    // A resposta vai direto ao backend (`/api/questions/answer`), sem o proxy.
    const isBank = url.pathname === '/api/proxy/questions' || url.pathname.startsWith('/api/proxy/questions/') || url.pathname === '/api/questions/answer';
    const isTracks = url.pathname === '/api/account/exam-tracks';
    if (!isPartner && !isStudent && !isSimulado && !isBank && !isTracks) return undefined;
    const path = isPartner ? url.pathname.slice(partnerPrefix.length) : url.pathname;
    const method = (init?.method ?? (typeof Request !== 'undefined' && input instanceof Request ? input.method : 'GET')).toUpperCase();
    let body: Record<string, unknown> = {};
    try { if (typeof init?.body === 'string') body = JSON.parse(init.body); } catch { return json({ error: 'Dados inválidos.' }, 400); }
    const parts = path.split('/').filter(Boolean);
    const mutating = method !== 'GET';
    const unsupported = () => json({ error: 'Esta ação não está disponível na demonstração. Os dados são restaurados ao recarregar o portal.' }, 409);
    const collection = <T extends { id: string }>(rows: T[], key: string, singular = key.replace(/s$/, '')) => {
      if (!parts[1]) {
        if (method === 'GET') return json({ [key]: rows });
        if (method === 'POST') { const row = { ...rows[0], ...body, id: newId() } as T; rows.push(row); return json({ ...row, [singular]: row }, 201); }
      }
      const row = rows.find((r) => r.id === parts[1]);
      if (!row) return json({ error: 'Registro não encontrado na demonstração.' }, 404);
      if (method === 'PATCH') Object.assign(row, body);
      if (method === 'DELETE') rows.splice(rows.indexOf(row), 1);
      return json({ ...row, [singular]: row, ok: true });
    };

    if (isTracks) return json({ exam_tracks: ['vestibular'], source: 'turma' });
    if (isBank || path.startsWith('/assessment/questions/')) {
      if (path.endsWith('/generate')) return unsupported();
      if (path.endsWith('/facets')) return json({ data: questions.map((q) => ({ ...q, year: q.exam_year, role: null, institution: null, area: null, region: null })) });
      if (isBank && method === 'POST') {
        const q = questions.find((q) => q.id === body.question_id);
        if (!q || !['A', 'B', 'C', 'D', 'E'].includes(String(body.option))) return json({ error: 'Resposta inválida.' }, 400);
        bankAnswers[q.id] = String(body.option);
        return json({ is_correct: body.option === q.correct_option, correct_option: q.correct_option, explanation: q.explanation });
      }
      if (path.endsWith('/compose')) return json({ questions });
      if (mutating) return unsupported();
      if (isBank && parts[3]) {
        const q = questions.find((q) => q.id === parts[3]);
        return q ? json(q) : json({ error: 'Questão não encontrada.' }, 404);
      }
      const filters = ['subject', 'bank', 'discipline', 'topic', 'difficulty', 'year'] as const;
      const filtered = questions.filter((q) => filters.every((key) => {
        const values = url.searchParams.getAll(key).filter((v) => v && !['all', 'Todas', 'Todos'].includes(v));
        const value = key === 'topic' ? q.discipline : key === 'year' ? q.exam_year : q[key];
        return !values.length || values.includes(String(value));
      }) && (!url.searchParams.get('query') || q.statement.toLocaleLowerCase('pt-BR').includes(url.searchParams.get('query')!.toLocaleLowerCase('pt-BR')))
        && (url.searchParams.get('tab') !== 'done' || bankAnswers[q.id]) && (url.searchParams.get('tab') !== 'todo' || !bankAnswers[q.id]));
      const limit = Math.max(1, Number(url.searchParams.get('limit') ?? url.searchParams.get('per_page') ?? 20));
      const start = (Math.max(1, Number(url.searchParams.get('page') ?? 1)) - 1) * limit;
      return json({ data: filtered.slice(start, start + limit), count: filtered.length, total: filtered.length, user_status: { locked: false } });
    }

    if (path === '/live-classes/dashboard') return json(f.liveFounder());
    if (path === '/live-classes/student-dashboard') return json(f.liveStudent());
    if (parts[0] === 'live-classes') {
      if (parts[2] === 'join') return json({ ready: false, error: 'A sala ao vivo é demonstrativa. Você pode explorar o painel, o histórico e agendar novas aulas.' }, 409);
      if (parts[1] === 'recording-modules') return json({ modules: ['Matemática', 'Ciências da Natureza', 'Redação'].map((title, i) => ({ id: demoId(660 + i), title, is_active: true })) });
      if (parts[2] === 'recording-module') { const c = f.liveClasses.find((c) => c.id === parts[1]); if (c) Object.assign(c, body); return json({ recording_module_id: body.recording_module_id ?? null }); }
      if (parts[2] === 'polls') return json({ polls: [{ id: demoId(650), question: 'Qual a probabilidade de um evento complementar?', poll_type: 'A/B/C/D', answers: ['1 − P(A)', 'P(A)²', 'P(A) + 1', '2 × P(A)'], is_quiz: true, correct_answer: 'A', total_responses: 21 }] });
      if (parts[1] === 'polls') return json({ ok: true });
      if (method === 'DELETE') { const c = f.liveClasses.find((c) => c.id === parts[1]); if (c) c.status = 'cancelled'; return json({ ok: true }); }
      if (!parts[1] && method === 'POST') { const c = { ...f.liveClasses[0], ...body, id: newId(), status: 'scheduled' }; f.liveClasses.unshift(c); return json({ live_class: c, ...c }, 201); }
      if (method === 'PATCH') { const c = f.liveClasses.find((c) => c.id === parts[1]); if (c) Object.assign(c, body); return json({ live_class: c }); }
      return json({ live_classes: f.liveClasses, classes: f.liveClasses });
    }
    if (path.startsWith('/api/student/cronograma')) {
      const p = path.slice('/api/student/cronograma'.length).replace(/\/$/, '');
      if (p === '/status') return json({ enabled: true, today: f.today, has_plan: true, plan: f.plan, class: f.classes[0], agent_enabled: false });
      if (p === '/insights') return json(f.insights);
      if (p === '/next') {
        const next = f.items.find((i) => i.date >= f.today && i.status === 'pending');
        return json({ enabled: true, has_plan: true, next: next ? { ...next, overdue: false, today_total: 3, today_done: f.items.filter((i) => i.date === f.today && i.status === 'done').length } : null });
      }
      if (p === '') return json(f.view(url.searchParams.get('start') ?? f.today, Math.min(62, Math.max(1, Number(url.searchParams.get('days') ?? 7)))));
      if (p.startsWith('/items/')) {
        const [, , id, action] = p.split('/'); const item = f.items.find((i) => i.id === id);
        if (!item) return json({ error: 'Conteúdo não encontrado.' }, 404);
        if (action === 'quiz') return json({ ...item, item_id: id, basis: 'discipline', questions: questions.filter((q) => q.subject === item.subject).slice(0, 2) });
        if (action === 'review') {
          item.status = 'done';
          const answers = (body.answers ?? {}) as Record<string, string>;
          const qs = questions.filter((q) => q.subject === item.subject).slice(0, 2);
          return json({ grade: body.grade ?? 3, grade_source: body.answers ? 'quiz' : 'self', accuracy: qs.length ? qs.filter((q) => answers[q.id] === q.correct_option).length / qs.length : null, next_due_on: f.date(7), interval_days: 7, results: qs.map((q) => ({ question_id: q.id, is_correct: answers[q.id] === q.correct_option, correct_option: q.correct_option, explanation: q.explanation })) });
        }
        if (action === 'progress') return json({ item_id: id, answered: item.status === 'done' ? 10 : 4, goal: 10, status: item.status, just_completed: false, topic: item.topic, subject: item.subject, discipline: item.q_discipline, stats: item.status === 'done' ? { correct: 8, total: 10, avg_seconds: 86 } : null });
        if (action === 'complete') item.status = 'done';
        if (action === 'skip') item.status = 'skipped';
        if (!action && method === 'PATCH') Object.assign(item, body);
        return json({ ...item, warnings: [], completed: { done: item.status === 'done' } });
      }
      if (p === '/settings') { Object.assign(f.plan, body); return json({ changed: true, warnings: [] }); }
      if (p === '/weekly-review' || p === '/attendance' || p.startsWith('/days/')) return json({ ok: true, makeup: null });
      if (p === '/log') return json({ ok: true, completed: { done: false } });
      return unsupported();
    }
    if (path.startsWith('/api/student/lista-magica')) {
      if (path.endsWith('/start')) {
        if (sessionCompleted) return json({ error: 'Sua lista já foi concluída.', code: 'done' }, 409);
        f.magicList.status = 'in_progress'; f.magicList.session_id = sessionId; sessionStarted = new Date().toISOString();
        return json({ session_id: sessionId });
      }
      return json({ enabled: true, list: f.magicList });
    }
    if (isSimulado) {
      if (path.endsWith('/start')) return json({ session_id: sessionId, questions, config: { origin: 'magic_list' }, started_at: sessionStarted });
      if (parts[2] !== sessionId) return unsupported();
      if (parts[3] === 'finish') {
        sessionAnswers = (body.answers ?? {}) as Record<string, string>; sessionCompleted = true;
        const r = result(); Object.assign(f.magicList, { status: 'done', score: r.score, total: r.total, completed_at: new Date().toISOString() });
        return json(r);
      }
      if (parts[3] === 'progress') { sessionAnswers = (body.answers ?? {}) as Record<string, string>; return json({ ok: true }); }
      if (parts[3] === 'review') return json({ session_id: sessionId, explanations: Object.fromEntries(questions.map((q) => [q.id, { explanation: q.explanation, correct_answer: q.correct_option, user_answer: sessionAnswers[q.id] ?? null, is_correct: sessionAnswers[q.id] === q.correct_option, subject: q.subject }])) });
      return json({ ...result(), total_questions: questions.length, id: sessionId, status: sessionCompleted ? 'completed' : 'in_progress', questions, answers: sessionAnswers, started_at: sessionStarted, config: { origin: 'magic_list', mode: 'custom', qty: 10 } });
    }
    if (path === '/api/student/analytics/my-errors') return json({ topics: f.errors.map((t, i) => ({ ...t, heat: [6.2, 4.4, 2.8, 1.8, 1.1, 0.5][i], questions: questions.filter((q) => q.subject === t.subject).map((q) => ({ id: q.id, year: q.exam_year, snippet: q.statement })) })) });
    if (path.startsWith('/api/student/announcements')) {
      if (path.endsWith('/unread')) return json({ announcements: f.announcements.filter((a) => !a.is_read), important_pending: [] });
      if (mutating) { f.announcements.forEach((a) => { if (path.includes(a.id) || path.endsWith('/read-all')) a.is_read = true; }); return json({ ok: true }); }
      return json({ announcements: f.announcements });
    }
    if (path === '/subjects') return json({ subjects: f.subjects });
    if (path === '/classes/assignments') return json({ assignments: Object.fromEntries(f.students.map((s, i) => [s.id, f.classes[i % 3].id])) });
    if (path === '/classes/plans') return mutating ? unsupported() : json({ plans: [] });
    if (parts[0] === 'classes') {
      if (parts[2] === 'schedule') {
        if (method !== 'GET') return unsupported();
        return json({ slots, exceptions });
      }
      if (parts[2] === 'attendance') return json({ alert_rule: { absences: 3, days: 14 }, range: { start: f.date(-14), end: f.today }, students: f.students.filter((_, i) => f.classes[i % 3].id === parts[1]).map((s, i) => ({ user_id: s.id, full_name: s.full_name, email: s.email, absences: i % 4, planned_absences: i % 2, studied_instead: i % 2, alert: i % 4 === 3, records: i % 3 ? [{ occurrence_date: f.date(-3), subject: 'Matemática', minutes: 90, status: 'faltou', studied_instead: true, makeup_item_id: null }] : [] })) });
      if (parts[2] === 'members') {
        if (mutating) return unsupported();
        return json({ members: f.students.filter((_, i) => f.classes[i % 3].id === parts[1]).map((s) => ({ user_id: s.id, joined_at: s.joined_organization_at, full_name: s.full_name, email: s.email })) });
      }
      if (parts[2] === 'archive' || parts[2] === 'unarchive') { const c = f.classes.find((c) => c.id === parts[1]); if (c) c.archived_at = parts[2] === 'archive' ? f.today : null; return json({ ok: true }); }
      if (mutating && parts.length > 2) return unsupported();
      return collection(f.classes, 'classes', 'class');
    }
    if (path === '/students') return json({ students: f.students, total: f.students.length, page: 1, pages: 1 });
    if (parts[0] === 'external-results') {
      const index = externalResults.findIndex((b) => b.batch_id === parts[1]);
      if (method === 'GET') return parts[1]
        ? index < 0 ? json({ error: 'Lançamento não encontrado.' }, 404) : json(externalResults[index])
        : json({ batches: externalResults.map((b) => ({ batch_id: b.batch_id, title: b.title, day1_date: b.day1_date, students: b.rows.length, updated_at: f.at(-1) })) });
      if (method === 'DELETE' && index >= 0) { const removed = externalResults[index].rows.length; externalResults.splice(index, 1); return json({ removed }); }
      if (method === 'POST' || (method === 'PUT' && index >= 0)) {
        const batch = { ...body, batch_id: parts[1] ?? newId() } as unknown as ResultBatch;
        batch.rows = (batch.rows ?? []).map((r) => ({ ...r, full_name: f.students.find((s) => s.id === r.student_id)?.full_name ?? 'Aluno' }));
        if (index >= 0) externalResults[index] = batch; else externalResults.push(batch);
        return json({ batch_id: batch.batch_id, saved: batch.rows.length, removed: 0 });
      }
      return unsupported();
    }
    if (path === '/stats') return json(f.seed.stats);
    if (path === '/analytics') {
      const window = url.searchParams.get('window') ?? 'total';
      const data = f.seed.analytics[window as keyof typeof f.seed.analytics] ?? f.seed.analytics.total;
      return json({ ...data, subjects: [...data.subjects].sort((a, b) => a.accuracy_pct - b.accuracy_pct) });
    }
    if (path === '/videos/kpis') return json(f.seed.video_kpis);
    if (path === '/essays/count') return json(f.seed.essays_count);
    if (path === '/associates') return json({ total: 3 });
    if (path === '/revenue') {
      const paying = f.students.filter((s) => s.plan_price_cents > 0);
      const expected = paying.reduce((sum, s) => sum + s.plan_price_cents, 0);
      return json({ visible: true, enabled: true, has_data: true, source: 'manual', month: f.today.slice(0, 7), students: f.students.length, paying_students: paying.length - 2, unpaid_students: 2, expected_cents: expected, collected_cents: expected - paying.slice(-2).reduce((sum, s) => sum + s.plan_price_cents, 0) });
    }
    if (path === '/activity-feed') return json({ items: f.seed.activity_feed, activities: f.seed.activity_feed });
    if (path === '/demo-stats') return json(f.seed);
    if (path === '/flashcard-reviews') {
      if (mutating) {
        reviewGroups = reviewGroups.map((g) => ({ ...g,
          title_pending: g.title_pending && !(body.title_deck_ids as string[] | undefined)?.includes(g.deck.id),
          cards: g.cards.filter((c) => !(body.card_ids as string[] | undefined)?.includes(c.id)),
          share_requests: g.share_requests.filter((s) => !(body.share_ids as string[] | undefined)?.includes(s.id)),
        })).filter((g) => g.title_pending || g.cards.length || g.share_requests.length);
      }
      return json({ groups: reviewGroups, ok: true });
    }
    if (parts[0] === 'flashcard-decks' || parts[0] === 'flashcards') {
      const deckId = parts[0] === 'flashcard-decks' ? parts[1] : parts[2];
      const deck = f.decks.find((d) => d.id === deckId) ?? f.decks[0];
      if (path.endsWith('/session')) return json({ deck, cards: (deckCards[deck.id] ?? []).filter((c) => !reviewedCards.has(c.id)) });
      if (path.includes('/cards') && method === 'GET') return json({ deck, cards: deckCards[deck.id] ?? [] });
      if (path.endsWith('/review') && method === 'POST') {
        const card = deckCards[deck.id]?.find((c) => c.id === parts[4]);
        if (!card || !['again', 'hard', 'good', 'easy'].includes(String(body.grade))) return json({ error: 'Revisão inválida.' }, 400);
        if (!reviewedCards.has(card.id)) {
          reviewedCards.add(card.id);
          if (card.is_new) deck.new = Math.max(0, deck.new - 1);
          else deck.due = Math.max(0, deck.due - 1);
          deck.today = deck.due + deck.new;
        }
        return json({ ok: true });
      }
      if (mutating) return unsupported();
      return json({ decks: f.decks, pending_reviews: reviewGroups.reduce((sum, g) => sum + g.cards.length + g.share_requests.length + Number(g.title_pending), 0) });
    }
    if (parts[0] === 'materials') {
      const material = f.materials.find((m) => m.id === parts[1]) ?? f.materials[0];
      if (parts[2] === 'url') return json({ material, url: `/demo/${material.file_name}` });
      if (parts[2] === 'annotations') {
        const pages = annotations[material.id] ??= {};
        if (method === 'PUT') pages[parts[3]] = body.data;
        return json({ pages, ok: true });
      }
      return collection(f.materials, 'materials');
    }
    if (parts[0] === 'question-lists') {
      if (!parts[1]) {
        if (method === 'POST') {
          const question_ids = (body.question_ids ?? []) as string[];
          const list = { ...questionLists[0], ...body, id: newId(), question_ids, question_count: question_ids.length, created_at: now.toISOString(), updated_at: now.toISOString() };
          questionLists.push(list); return json({ question_list: list }, 201);
        }
        return json({ question_lists: questionLists });
      }
      const list = questionLists.find((l) => l.id === parts[1]);
      if (!list) return json({ error: 'Lista não encontrada.' }, 404);
      if (method === 'PATCH') { Object.assign(list, body); list.question_count = list.question_ids.length; }
      if (method === 'DELETE') { questionLists.splice(questionLists.indexOf(list), 1); return json({ ok: true }); }
      return json({ question_list: list, questions: questions.filter((q) => list.question_ids.includes(q.id)) });
    }
    if (path === '/calendar') return json({ items: f.calendar.filter((e) => (!url.searchParams.get('from') || e.starts_at >= url.searchParams.get('from')!) && (!url.searchParams.get('to') || e.starts_at.slice(0, 10) <= url.searchParams.get('to')!.slice(0, 10))) });
    if (parts[0] === 'events') return collection(f.calendar, 'items');
    if (parts[0] === 'announcements') {
      if (parts[2] === 'reads') return json({ audience: f.students.length, read_count: 24, ack_count: 21, people: f.students.map((s, i) => ({ user_id: s.id, name: s.full_name, read_at: i < 24 ? f.at(-1) : null, acknowledged_at: i < 21 ? f.at(-1) : null })) });
      return collection(f.announcements, 'announcements');
    }
    if (parts[0] === 'menu-links') return collection(f.links, 'links');
    if (path === '/my-links') return json({ links: f.links });
    if (path === '/timer-report' || path === '/timer/report') {
      const requested = Number(url.searchParams.get('days') ?? 30);
      const days = Number.isFinite(requested) ? Math.max(1, Math.min(30, Math.floor(requested))) : 30;
      const byDay = f.timerReport.by_day.slice(-days);
      const seconds = byDay.reduce((sum, day) => sum + day.seconds, 0);
      const manual = byDay.reduce((sum, day) => sum + day.manual_seconds, 0);
      const ratio = seconds / f.timerReport.total_seconds;
      const sessions = Math.round(f.timerReport.sessions * days / 30);
      const share = (total: number, index: number) => Math.floor(total / f.topics.length) + (index < total % f.topics.length ? 1 : 0);
      const subjects = (total: number, manualSeconds: number, count: number) => f.timerReport.by_subject.map((subject, i) => ({
        ...subject, seconds: share(total, i), sessions: share(count, i),
        manual_seconds: share(manualSeconds, i), timer_seconds: share(total, i) - share(manualSeconds, i),
        disciplines: subject.disciplines.map((discipline) => ({ ...discipline, seconds: share(total, i) })),
      }));
      const report = { ...f.timerReport, from: byDay[0].date, total_seconds: seconds, manual_seconds: manual, timer_seconds: seconds - manual, sessions, by_day: byDay, by_subject: subjects(seconds, manual, sessions) };
      if (path === '/timer/report') return json(report);
      const classIndex = f.classes.findIndex((c) => c.id === url.searchParams.get('class_id'));
      const students = f.orgTimerReport.students.filter((_, i) => classIndex < 0 || i % 3 === classIndex).map((student) => {
        const total = Math.round(student.seconds * ratio);
        return { ...student, seconds: total, sessions: Math.round(student.sessions * days / 30), subjects: student.subjects.map((subject, i) => ({ ...subject, seconds: share(total, i) })) };
      });
      const total = students.reduce((sum, student) => sum + student.seconds, 0);
      const count = students.reduce((sum, student) => sum + student.sessions, 0);
      return json({ ...report, total_seconds: total, timer_seconds: total, manual_seconds: 0, active_students: students.length, avg_seconds_active: Math.round(total / students.length), students, by_subject: subjects(total, 0, count) });
    }
    if (parts[0] === 'timer') {
      if (parts[1] === 'start') timer = { id: newId(), subject: String(body.subject ?? 'Matemática'), discipline: String(body.discipline ?? ''), plan_item_id: body.plan_item_id as string ?? null, status: 'running', started_at: new Date().toISOString(), auto_paused: false, ended_at: null, elapsed_seconds: 0 };
      if (timer && parts[1] === 'pause') timer.status = 'paused';
      if (timer && parts[1] === 'resume') timer.status = 'running';
      if (parts[1] === 'stop' || parts[1] === 'discard') timer = null;
      return json({ timer, today_seconds: 4260, logged_minutes: 25 });
    }
    if (path === '/plans/assignments') return json({ items: f.students.map((s, i) => ({ student_id: s.id, plan_id: f.plans[i % 3].id, status: 'active', last_payment_at: f.date(-5) })) });
    if (path === '/plans/billing') return json({ items: Object.fromEntries(f.students.map((s, i) => [s.id, { student_id: s.id, status: i === 25 ? 'standby' : 'active', standby_until: i === 25 ? f.date(7) : null, pause_from: null, pause_until: null, custom_price_cents: null, note: null }])) });
    if (parts[0] === 'plans') { if (parts[1] === 'galileu-sync') return unsupported(); return collection(f.plans, 'items'); }
    if (path === '/my-cpf') return json({ cpf: null, pending: null });
    if (path === '/my-finance') return json({ whatsapp_finance: null, linked: true, installments: Array.from({ length: 5 }, (_, i) => ({ id: demoId(4500 + i), kind: 'mensalidade', description: 'Medicina Premium • Mensalidade', due_date: f.date(5 - i * 30), paid_date: i > 0 ? f.date(3 - i * 30) : null, amount: 299.9, total: 299.9, paid_amount: i > 0 ? 299.9 : 0, fine: 0, status: i > 0 ? 'paga' : 'aberta', status_label: i > 0 ? 'Paga' : 'Em aberto', link: null })), summary: { overdue_count: 0, overdue_total: 0, open_count: 1, open_total: 299.9, paid_count: 4, next_due: f.date(5) }, fetched_at: now.toISOString() });
    if (path.startsWith('/integrations/galileu')) {
      if (mutating) return unsupported();
      if (path.endsWith('/links')) return json({ total: 27, linked: 24, students: f.students.map((s, i) => ({ user_id: s.id, name: s.full_name, email: s.email, cpf: null, link: i < 24 ? { external_student_id: `demo-${i}`, matched_by: 'email', galileu: { id_aluno: `demo-${i}`, nome: s.full_name, email: s.email, rm: `2026${i + 100}`, cpf: null } } : null })) });
      return json({ provider: 'galileu', enabled: true, configured: true, connection: 'connected', last_check_at: f.at(0, '08:30'), last_check_ok: true });
    }
    return unsupported();
  }
  return { handle };
}
