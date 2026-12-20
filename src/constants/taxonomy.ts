// Adaptador para o catálogo gerado de studytrack-backend/taxonomy/catalog.json.
export { TAXONOMY, VESTIBULAR_SUBJECTS } from './taxonomy.generated';
import { TAXONOMY } from './taxonomy.generated';

export type Subject = keyof typeof TAXONOMY;

export function getSubjects(): string[] {
    return Object.keys(TAXONOMY);
}

export function getTopics(subject: string): readonly string[] {
    return TAXONOMY[subject as Subject] || [];
}
