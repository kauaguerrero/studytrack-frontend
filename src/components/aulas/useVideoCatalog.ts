'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useOrg } from '@/contexts/OrgContext';
import { videosApi, type VideoCatalog, type VideoLesson } from '@/lib/video-lessons';
import { MOCK_VIDEO_CATALOG } from '../../../studytrack-tutorial-mock';

/**
 * Catálogo de aulas como o aluno vê (?view=student: o gestor que abre a área do
 * aluno vê exatamente o publicado). Org de demonstração usa o mock.
 */
export function useVideoCatalog(slug: string) {
  const { org } = useOrg();
  const enabled = org.permissions?.video_lessons_enabled === true;
  const [catalog, setCatalog] = useState<VideoCatalog | null>(null);
  const [error, setError] = useState<string | null>(null);
  const loaded = useRef(false);

  const load = useCallback(async () => {
    if (!enabled) return;
    if (org.is_mock) {
      setCatalog(MOCK_VIDEO_CATALOG as unknown as VideoCatalog);
      return;
    }
    try {
      setCatalog(await videosApi.catalog(slug, 'student'));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível carregar as aulas.');
    } finally {
      loaded.current = true;
    }
  }, [enabled, org.is_mock, slug]);

  useEffect(() => {
    void load();
  }, [load]);

  /** Atualiza o progresso de uma aula localmente (sem recarregar o catálogo). */
  const patchLesson = useCallback((lessonId: string, patch: Partial<VideoLesson>) => {
    setCatalog((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        modules: prev.modules.map((m) => {
          if (!m.lessons.some((l) => l.id === lessonId)) return m;
          const lessons = m.lessons.map((l) => (l.id === lessonId ? { ...l, ...patch } : l));
          const completed = lessons.filter((l) => l.completed).length;
          return {
            ...m,
            lessons,
            total_secs: lessons.reduce((s, l) => s + (l.duration_secs || 0), 0),
            progress: { total: lessons.length, completed, pct: lessons.length ? Math.round((completed / lessons.length) * 100) : 0 },
          };
        }),
      };
    });
  }, []);

  return { enabled, catalog, error, loading: enabled && !catalog && !error, reload: load, patchLesson };
}
