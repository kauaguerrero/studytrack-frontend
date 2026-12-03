import { demoId } from './fixtures';

// Original exercises for the isolated demo; never written to the question bank.
const exercises = [
  ['Matemática', 'Probabilidade', 'Um dado honesto de seis faces é lançado. Qual a probabilidade de obter um número par?', ['1/6', '1/3', '1/2', '2/3', '5/6'], 'C', 'Os resultados favoráveis são 2, 4 e 6. Assim, P = 3/6 = 1/2.'],
  ['Matemática', 'Probabilidade', 'Uma urna contém 3 bolas azuis e 2 vermelhas. Ao retirar uma bola ao acaso, qual a probabilidade de ela ser vermelha?', ['1/5', '2/5', '3/5', '1/2', '4/5'], 'B', 'Há 2 bolas vermelhas em um total de 5: P = 2/5.'],
  ['Física', 'Dinâmica', 'Uma força resultante de 12 N atua sobre um corpo de massa 3 kg. Qual é sua aceleração?', ['2 m/s²', '3 m/s²', '4 m/s²', '6 m/s²', '36 m/s²'], 'C', 'Pela segunda lei de Newton, a = F/m = 12/3 = 4 m/s².'],
  ['Física', 'Dinâmica', 'Quando a força resultante sobre um corpo em movimento é nula, ele tende a:', ['Parar imediatamente', 'Acelerar sempre', 'Manter velocidade constante', 'Aumentar sua massa', 'Inverter o sentido'], 'C', 'Pelo princípio da inércia, o corpo mantém seu movimento retilíneo uniforme.'],
  ['Biologia', 'Ecologia', 'Em uma cadeia alimentar, qual grupo transforma matéria orgânica em nutrientes disponíveis no ambiente?', ['Produtores', 'Consumidores primários', 'Predadores', 'Decompositores', 'Herbívoros'], 'D', 'Fungos e bactérias decompositores reciclam a matéria e devolvem nutrientes ao ambiente.'],
  ['Biologia', 'Ecologia', 'O excesso de nutrientes em um lago provoca proliferação de algas e redução do oxigênio disponível. Esse processo é chamado de:', ['Sucessão ecológica', 'Eutrofização', 'Mutualismo', 'Especiação', 'Biomagnificação'], 'B', 'Na eutrofização, a decomposição da biomassa elevada aumenta o consumo de oxigênio.'],
  ['Química', 'Estequiometria', 'Na reação 2 H₂ + O₂ → 2 H₂O, quantos mols de água são formados pela reação completa de 4 mols de H₂ com oxigênio em excesso?', ['1 mol', '2 mols', '3 mols', '4 mols', '8 mols'], 'D', 'A proporção entre H₂ e H₂O é 2:2, portanto 4 mols de H₂ formam 4 mols de água.'],
  ['Química', 'Estequiometria', 'Qual a massa correspondente a 2 mols de água, considerando massa molar de 18 g/mol?', ['9 g', '18 g', '20 g', '36 g', '54 g'], 'D', 'm = n × M = 2 × 18 = 36 g.'],
  ['História', 'Brasil República', 'A Constituição brasileira de 1988 ficou conhecida por ampliar direitos civis, políticos e sociais. Por isso, recebeu a denominação de:', ['Constituição Imperial', 'Constituição Cidadã', 'Carta do Estado Novo', 'Ato Institucional', 'Constituição Moderadora'], 'B', 'A Constituição Cidadã consolidou a redemocratização e ampliou a proteção de direitos.'],
  ['História', 'Brasil República', 'A campanha Diretas Já, nos anos 1980, defendia principalmente:', ['A volta da monarquia', 'A suspensão das eleições', 'Eleições diretas para presidente', 'O fechamento do Congresso', 'A criação do voto censitário'], 'C', 'O movimento reivindicava a participação popular na escolha direta do presidente.'],
] as const;

export function demoQuestions() {
  return exercises.map(([subject, discipline, statement, options, correct_option, explanation], i) => ({
    id: demoId(3000 + i), external_id: `demo-${i + 1}`, exam_year: new Date().getFullYear() - 1, bank: 'Autoral',
    subject, discipline, difficulty: 'medio', context: '', statement, title: statement, explanation, correct_option,
    alternatives_intro: statement, correct_alternative: correct_option, alternatives: options.map((text, n) => ({ letter: String.fromCharCode(65 + n), text })),
    images: [], metadata: {}, is_frequent: false, is_high_relevance: true,
  }));
}
