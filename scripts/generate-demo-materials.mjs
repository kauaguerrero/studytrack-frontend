// Rebuild the original PDFs shipped with the marketing demo. No credentials.
import { mkdirSync, writeFileSync } from 'node:fs';
import { demoPdf } from '../src/lib/demo/pdf.ts';

const guides = [
  ['probabilidade', 'Probabilidade: teoria e exemplos', [
    'Objetivo: reconhecer o espaço amostral, identificar eventos e calcular probabilidades em situações do cotidiano.',
    '1. Espaço amostral e evento',
    'O espaço amostral reúne todos os resultados possíveis de um experimento. Um evento é um subconjunto desses resultados. Em um dado honesto, S = {1, 2, 3, 4, 5, 6}. O evento sair número par é A = {2, 4, 6}.',
    '2. Como calcular',
    'Quando os resultados são equiprováveis, P(A) = casos favoráveis / casos possíveis. No exemplo: P(A) = 3/6 = 1/2 = 50%.',
    '3. Eventos complementares',
    'Se A representa acertar um alvo, seu complementar representa não acertar. P(não A) = 1 - P(A). Se P(A) = 0,7, a chance de não acertar é 0,3.',
    '4. Independência',
    'Dois eventos são independentes quando um não altera a probabilidade do outro. Em dois lançamentos de moeda, P(cara e cara) = 1/2 x 1/2 = 1/4.',
    'Exemplo resolvido',
    'Uma urna tem 3 bolas azuis e 2 vermelhas. P(vermelha) = 2/(3 + 2) = 2/5. Se a bola for devolvida antes da segunda retirada, P(duas vermelhas) = 2/5 x 2/5 = 4/25.',
    'Pratique: qual a probabilidade de sair um número maior que 4 em um dado? Resposta: 2/6 = 1/3.',
    'Para revisar: diferencie eventos independentes de eventos mutuamente exclusivos. Os primeiros podem acontecer juntos; os segundos não acontecem juntos no mesmo experimento.',
  ]],
  ['dinamica', 'Dinâmica: forças no cotidiano', [
    'Objetivo: interpretar diagramas de forças e aplicar as leis de Newton.',
    '1. Inércia',
    'Um corpo mantém seu estado de repouso ou movimento retilíneo uniforme quando a força resultante é nula. Velocidade constante não exige uma força resultante no sentido do movimento.',
    '2. Princípio fundamental',
    'F resultante = massa x aceleração. Uma força resultante de 12 N sobre 3 kg produz aceleração de 4 m/s². Use massa em kg e força em newtons.',
    '3. Ação e reação',
    'As forças do par têm a mesma intensidade e sentidos opostos, mas atuam em corpos diferentes. Por isso não se anulam no diagrama de um único corpo.',
    '4. Peso, normal e atrito',
    'Peso é a força gravitacional: P = m x g. A normal é perpendicular à superfície. O atrito se opõe ao deslizamento ou à sua tendência e depende das condições de contato.',
    'Roteiro de resolução',
    'Escolha um corpo, desenhe todas as forças que atuam nele, defina eixos e aplique a segunda lei em cada eixo. Só depois substitua os valores.',
    'Exemplo resolvido',
    'Um bloco de 5 kg recebe uma força horizontal de 20 N e sofre atrito de 5 N. A resultante é 15 N e a aceleração é 15/5 = 3 m/s².',
    'Pratique: se dobrarmos a massa mantendo a força resultante, o que acontece com a aceleração? Resposta: cai à metade.',
  ]],
  ['ecologia', 'Ecologia: revisão essencial', [
    'Objetivo: relacionar cadeias alimentares, ciclos da matéria e impactos ambientais.',
    '1. Fluxo de energia',
    'A energia entra no ecossistema principalmente pela fotossíntese e flui pelos níveis tróficos. Parte se dissipa como calor a cada transferência. A energia não é reciclada como a matéria.',
    '2. Decomposição',
    'Fungos e bactérias transformam matéria orgânica e devolvem nutrientes ao ambiente. Os decompositores atuam sobre restos provenientes de todos os níveis tróficos.',
    '3. Relações ecológicas',
    'No mutualismo, ambas as espécies se beneficiam. Na competição, os organismos disputam um recurso limitado. Na predação, um organismo captura e consome outro.',
    '4. Eutrofização',
    'O lançamento de nutrientes favorece a proliferação de algas. A decomposição da biomassa aumenta o consumo de oxigênio e pode causar mortandade de peixes.',
    '5. Ciclo do carbono',
    'Fotossíntese retira carbono da atmosfera. Respiração, decomposição e combustão o devolvem. A queima de combustíveis fósseis altera o balanço desse ciclo.',
    'Exemplo comentado',
    'Reduzir o lançamento de esgoto e fertilizantes em um lago atua sobre a causa da eutrofização. Retirar peixes mortos não interrompe a entrada de nutrientes.',
    'Pratique: por que cadeias alimentares tendem a ter poucos níveis? Resposta: a energia disponível diminui a cada transferência.',
  ]],
  ['estequiometria', 'Estequiometria passo a passo', [
    'Objetivo: converter massa em quantidade de matéria e usar proporções de uma reação balanceada.',
    '1. Quantidade de matéria',
    'O mol é a unidade da quantidade de matéria. Um mol contém aproximadamente 6,02 x 10²³ entidades. Para converter massa em mol, use n = m/M.',
    '2. Balanceamento',
    'Os coeficientes preservam a quantidade de átomos de cada elemento. Em 2 H2 + O2 -> 2 H2O, dois mols de hidrogênio reagem com um mol de oxigênio e formam dois mols de água.',
    '3. Proporção',
    'Use os coeficientes para relacionar mols. Quatro mols de H2, com O2 em excesso, formam quatro mols de água. Como M(H2O) = 18 g/mol, a massa formada é 72 g.',
    '4. Reagente limitante',
    'Converta as quantidades disponíveis em mol e compare com a proporção da reação. O reagente que se esgota primeiro determina a quantidade máxima de produto.',
    '5. Rendimento',
    'Rendimento percentual = quantidade obtida / quantidade teórica x 100. Se a previsão era 40 g e foram obtidos 32 g, o rendimento foi de 80%.',
    'Roteiro de resolução',
    'Balanceie, converta em mol, aplique a proporção e converta para a unidade solicitada. Verifique pureza e rendimento quando o enunciado informar.',
    'Pratique: qual a massa de 2 mols de água? Resposta: 2 x 18 = 36 g.',
  ]],
];
mkdirSync('public/demo', { recursive: true });
const metadata = {};
for (const [slug, title, paragraphs] of guides) {
  const bytes = demoPdf(title, paragraphs);
  const file_name = `${slug}.pdf`;
  writeFileSync(`public/demo/${file_name}`, bytes);
  const page_count = new TextDecoder().decode(bytes).match(/\/Type \/Page\b/g)?.length ?? 1;
  metadata[slug] = { file_name, file_size: bytes.length, page_count };
}
writeFileSync('src/lib/demo/material-files.json', `${JSON.stringify(metadata, null, 2)}\n`);
console.log(`Generated ${guides.length} demo study guides.`);
