import type { System } from './supabase';

export type Block =
  | { title: string; kind: 'text' | 'number' | 'area'; fields: string[] }
  | { title: string; kind: 'dots'; fields: string[]; max: number }
  | { title: string; kind: 'check'; fields: string[] };

const dots = (title: string, list: string, max = 5): Block => ({ title, kind: 'dots', max, fields: list.split(', ') });
const of = (kind: 'text' | 'number' | 'area' | 'check', title: string, list: string): Block =>
  ({ title, kind, fields: list.split(', ') });

const FIFTH: Block[] = [
  dots('Físicos', 'Força, Destreza, Vigor'),
  dots('Sociais', 'Carisma, Manipulação, Autocontrole'),
  dots('Mentais', 'Inteligência, Raciocínio, Determinação'),
  dots('Perícias físicas', 'Armas Brancas, Armas de Fogo, Atletismo, Briga, Condução, Furtividade, Ladroagem, Ofícios, Sobrevivência'),
  dots('Perícias sociais', 'Empatia com Animais, Etiqueta, Intimidação, Lábia, Liderança, Manha, Performance, Persuasão, Sagacidade'),
  dots('Perícias mentais', 'Ciência, Erudição, Finanças, Investigação, Medicina, Ocultismo, Percepção, Política, Tecnologia'),
];

export const SHEETS: Record<System, Block[]> = {
  mtg: [],
  dnd2024: [
    of('text', 'Personagem', 'Classe, Subclasse, Espécie, Antecedente, Alinhamento'),
    of('number', 'Valores de atributo', 'Força, Destreza, Constituição, Inteligência, Sabedoria, Carisma'),
    of('number', 'Combate', 'Nível, Classe de Armadura, Pontos de Vida máximos, Pontos de Vida atuais, Deslocamento, Bônus de Proficiência'),
    of('check', 'Salvaguardas', 'Força, Destreza, Constituição, Inteligência, Sabedoria, Carisma'),
    of('check', 'Proficiência em perícias', 'Acrobacia, Arcanismo, Atletismo, Atuação, Enganação, Furtividade, História, Intimidação, Intuição, Investigação, Lidar com Animais, Medicina, Natureza, Percepção, Persuasão, Prestidigitação, Religião, Sobrevivência'),
    of('area', 'Anotações', 'Talentos e características, Magias, Equipamento, História'),
  ],
  v5: [
    of('text', 'Personagem', 'Conceito, Clã, Geração, Predador, Ambição, Desejo'),
    ...FIFTH,
    dots('Sangue', 'Fome, Potência do Sangue'),
    dots('Condição', 'Humanidade, Vitalidade, Força de Vontade', 10),
    of('area', 'Anotações', 'Disciplinas, Vantagens e defeitos, Convicções e pilares, Equipamento, História'),
  ],
  h5: [
    of('text', 'Personagem', 'Conceito, Credo, Impulso, Célula'),
    ...FIFTH,
    dots('Caçada', 'Desespero, Perigo'),
    dots('Condição', 'Vitalidade, Força de Vontade', 10),
    of('area', 'Anotações', 'Vantagens (Edges) e perks, Antecedentes e defeitos, Pilares, Equipamento, História'),
  ],
  m20: [
    of('text', 'Personagem', 'Conceito, Tradição, Essência, Natureza, Comportamento, Paradigma'),
    dots('Físicos', 'Força, Destreza, Vigor'),
    dots('Sociais', 'Carisma, Manipulação, Aparência'),
    dots('Mentais', 'Percepção, Inteligência, Raciocínio'),
    dots('Talentos', 'Arte, Briga, Consciência, Empatia, Esportes, Expressão, Intimidação, Lábia, Liderança, Manha, Prontidão'),
    dots('Perícias', 'Armas Brancas, Armas de Fogo, Artes Marciais, Condução, Etiqueta, Furtividade, Meditação, Ofícios, Pesquisa, Sobrevivência, Tecnologia'),
    dots('Conhecimentos', 'Acadêmicos, Ciência, Computador, Cosmologia, Enigmas, Esoterismo, Direito, Investigação, Medicina, Ocultismo, Política'),
    dots('Esferas', 'Correspondência, Entropia, Espírito, Forças, Matéria, Mente, Primórdio, Tempo, Vida'),
    dots('Poder', 'Arete, Força de Vontade', 10),
    of('number', 'Roda', 'Quintessência, Paradoxo'),
    of('area', 'Anotações', 'Antecedentes, Qualidades e defeitos, Foco e instrumentos, Equipamento, História'),
  ],
};

/** Atributo usado por cada perícia do D&D. */
export const DND_SKILLS: Record<string, string> = {
  Acrobacia: 'Destreza', Arcanismo: 'Inteligência', Atletismo: 'Força', Atuação: 'Carisma', Enganação: 'Carisma',
  Furtividade: 'Destreza', História: 'Inteligência', Intimidação: 'Carisma', Intuição: 'Sabedoria', Investigação: 'Inteligência',
  'Lidar com Animais': 'Sabedoria', Medicina: 'Sabedoria', Natureza: 'Inteligência', Percepção: 'Sabedoria', Persuasão: 'Carisma',
  Prestidigitação: 'Destreza', Religião: 'Inteligência', Sobrevivência: 'Sabedoria',
};
