import { VESTIBULAR_SUBJECTS } from '@/constants/taxonomy';

// Contagens de apresentação legadas; a lista de matérias vem do catálogo oficial.
const SUBJECT_QUANTITIES: Record<string, number | null> = {
  Matemática: 673,
  'Língua Portuguesa': 664,
  Biologia: 237,
  Geografia: 226,
  Física: 216,
  História: 201,
  Química: 196,
  Sociologia: 119,
  Filosofia: 83,
  Espanhol: 64,
  Inglês: 42,
};

export const CUSTOM_SUBJECTS: { value: string; label: string; qty: number | null }[] = [
  { value: 'Todas', label: 'Todas as Matérias', qty: null },
  ...VESTIBULAR_SUBJECTS.map((subject) => ({
    value: subject,
    label: subject,
    qty: SUBJECT_QUANTITIES[subject] ?? null,
  })),
];
