import { describe, expect, it } from 'vitest';
import { createDemoTransport } from '@/lib/demo/transport';
import { demoId } from '@/lib/demo/fixtures';
import { demoQuestions } from '@/lib/demo/questions';

const org = { id: demoId(1), slug: 'study-track-marketing' };
const clock = new Date('2026-12-03T01:30:00Z');
const partner = `/api/partners/${org.slug}`;
const create = () => createDemoTransport(org, clock);
const post = (body = {}) => ({ method: 'POST', body: JSON.stringify(body) });

describe('Isolated marketing demo', () => {
  it('does not intercept another organization or unrelated production endpoints', () => {
    const demo = create();
    expect(demo.handle('/api/partners/real-school/materials')).toBeUndefined();
    expect(demo.handle('/api/admin/b2b/organizations')).toBeUndefined();
    expect(demo.handle(`${partner}/unsupported`, post())?.status).toBe(409);
    expect(demo.handle(`${partner}/live-classes/${demoId(600)}/join`, post())?.status).toBe(409);
  });

  it('uses the Brazilian date and supplies the complete new module contracts', async () => {
    const demo = create();
    const status = await demo.handle('/api/student/cronograma/status')!.json();
    expect(status.today).toBe('2026-12-02');
    const view = await demo.handle('/api/student/cronograma?start=2026-12-02&days=7')!.json();
    expect(view.days).toHaveLength(7);
    expect(view.items).toHaveLength(21);
    expect(view.items.every((i: { topic: string }) => Boolean(i.topic))).toBe(true);
    const live = await demo.handle(`${partner}/live-classes/dashboard`)!.json();
    expect(live.kpis.presence_count).toBeGreaterThan(0);
    expect(live.top_participants).toHaveLength(5);
    const errors = await demo.handle('/api/student/analytics/my-errors')!.json();
    expect(errors.topics[0].questions).toHaveLength(2);
    expect(errors.topics.at(-1).heat).toBeLessThan(1.25);
    for (const window of ['today', 'week', 'month', 'total']) {
      const analytics = await demo.handle(`${partner}/analytics?window=${window}`)!.json();
      expect(analytics.questions_series.length).toBeGreaterThan(0);
      expect(analytics.subjects.some((s: { total: number }) => s.total > 0)).toBe(true);
    }
    const videos = await demo.handle(`${partner}/videos/kpis`)!.json();
    expect(videos.summary.adoption_weekly_num).toBeGreaterThan(0);
    const { student_view } = await demo.handle(`${partner}/demo-stats`)!.json();
    expect(student_view.dashboard_kpis.questions_7d).toBeGreaterThan(0);
    expect(student_view.dashboard_kpis.last_simulado.tri_score).toBeGreaterThan(0);
    expect(student_view.onboarding_checklist.all_done).toBe(true);
  });

  it('completes and reviews the magic list without changing another mounted demo', async () => {
    const demo = create();
    const start = await demo.handle('/api/student/lista-magica/start', post())!.json();
    const sessionPath = `/api/simulado/${start.session_id}`;
    const session = await demo.handle(sessionPath)!.json();
    expect(session.questions).toHaveLength(10);
    const answers = Object.fromEntries(demoQuestions().map((q) => [q.id, q.correct_option]));
    const result = await demo.handle(`${sessionPath}/finish`, post({ answers }))!.json();
    expect(result.percentage).toBe(100);
    const review = await demo.handle(`${sessionPath}/review`)!.json();
    expect(Object.values(review.explanations).every((r) => (r as { is_correct: boolean }).is_correct)).toBe(true);
    const completed = await demo.handle('/api/student/lista-magica')!.json();
    expect(completed.list.status).toBe('done');
    expect((await create().handle('/api/student/lista-magica')!.json()).list.status).toBe('ready');
  });

  it('keeps timer totals consistent with the selected period and class', async () => {
    const demo = create();
    const week = await demo.handle(`${partner}/timer/report?days=7`)!.json();
    const month = await demo.handle(`${partner}/timer/report?days=30`)!.json();
    expect(week.by_day).toHaveLength(7);
    expect(month.by_day).toHaveLength(30);
    expect(week.total_seconds).toBeLessThan(month.total_seconds);
    expect(week.total_seconds).toBe(week.by_day.reduce((sum: number, day: { seconds: number }) => sum + day.seconds, 0));
    expect(week.timer_seconds + week.manual_seconds).toBe(week.total_seconds);
    expect(week.by_subject.reduce((sum: number, subject: { seconds: number }) => sum + subject.seconds, 0)).toBe(week.total_seconds);
    const school = await demo.handle(`${partner}/timer-report?days=7&class_id=${demoId(100)}`)!.json();
    expect(school.students).toHaveLength(9);
    expect(school.total_seconds).toBe(school.students.reduce((sum: number, student: { seconds: number }) => sum + student.seconds, 0));
  });

  it('updates cronograma progress and flashcard queues after student actions', async () => {
    const demo = create();
    const view = await demo.handle('/api/student/cronograma?start=2026-12-02&days=1')!.json();
    const item = view.items.find((i: { status: string }) => i.status === 'pending');
    await demo.handle(`/api/student/cronograma/items/${item.id}/complete`, post());
    const progress = await demo.handle(`/api/student/cronograma/items/${item.id}/progress`)!.json();
    expect(progress.status).toBe('done');
    const deckPath = `${partner}/flashcards/decks/${demoId(800)}`;
    const before = await demo.handle(`${deckPath}/session`)!.json();
    const cardId = before.cards[0].id;
    expect(demo.handle(`${deckPath}/cards/${cardId}/review`, post({ grade: 'good' }))?.ok).toBe(true);
    const after = await demo.handle(`${deckPath}/session`)!.json();
    expect(after.cards).toHaveLength(before.cards.length - 1);
    expect(after.deck.today).toBe(after.cards.length);
    expect(after.deck.due + after.deck.new).toBe(after.deck.today);
    const newCard = after.cards.find((c: { is_new: boolean }) => c.is_new);
    demo.handle(`${deckPath}/cards/${newCard.id}/review`, post({ grade: 'easy' }));
    const { deck, cards } = await demo.handle(`${deckPath}/session`)!.json();
    expect(deck.new).toBe(1);
    expect(deck.today).toBe(cards.length);
  });

  it('keeps material annotations per document and restores fixtures on remount', async () => {
    const demo = create();
    const path = `${partner}/materials/${demoId(900)}/annotations`;
    await demo.handle(`${path}/1`, { method: 'PUT', body: JSON.stringify({ data: { notes: [{ text: 'Revisar' }] } }) });
    expect((await demo.handle(path)!.json()).pages['1'].notes[0].text).toBe('Revisar');
    expect((await demo.handle(`${partner}/materials/${demoId(901)}/annotations`)!.json()).pages).toEqual({});
    expect((await create().handle(path)!.json()).pages['1'].notes[0].text).not.toBe('Revisar');
  });

  it('edits external results locally and restores the seeded roster on remount', async () => {
    const demo = create();
    const path = `${partner}/external-results`;
    const { batches } = await demo.handle(path)!.json();
    expect(batches).toHaveLength(3);
    expect(batches[0].students).toBe(27);
    const batchPath = `${path}/${batches[0].batch_id}`;
    const batch = await demo.handle(batchPath)!.json();
    const originalName = batch.rows[0].full_name;
    batch.rows[0].essay_score = 1000;
    delete batch.rows[0].full_name;
    const saved = await demo.handle(batchPath, { method: 'PUT', body: JSON.stringify(batch) })!.json();
    expect(saved.saved).toBe(27);
    const updated = await demo.handle(batchPath)!.json();
    expect(updated.rows[0]).toMatchObject({ essay_score: 1000, full_name: originalName });
    expect((await create().handle(batchPath)!.json()).rows[0].essay_score).not.toBe(1000);
    expect((await demo.handle(batchPath, { method: 'DELETE' })!.json()).removed).toBe(27);
    expect((await demo.handle(path)!.json()).batches).toHaveLength(2);
  });
});
