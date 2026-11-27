import type { Crest } from './types';
import type { TeamKit } from '../match/types';

/** Clubs fictifs : 32 clubs nationaux répartis sur 4 divisions + 8 clubs continentaux. */
export interface ClubDef {
  name: string;
  short: string;
  city: string;
  kit: TeamKit;
  keeper: string;
  crest: Crest;
}

const c = (
  name: string,
  short: string,
  city: string,
  primary: string,
  secondary: string,
  pattern: TeamKit['pattern'],
  shape: Crest['shape'],
  icon: Crest['icon'],
  keeper = '#19d3c5',
): ClubDef => ({
  name,
  short,
  city,
  kit: { primary, secondary, pattern },
  keeper,
  crest: { shape, icon, colors: [secondary, primary, '#f5efe0'] },
});

export const NATIONAL_CLUBS: ClubDef[] = [
  // Division 1 — Ligue Éclair
  c('Olympique Brumeval', 'OBV', 'Brumeval', '#1d4ed8', '#f5efe0', 'rayures', 'ecu', 'couronne'),
  c('Racing Port-Aurore', 'RPA', 'Port-Aurore', '#e11d48', '#0b1230', 'moitie', 'rond', 'ancre'),
  c('AS Rochenoire', 'ASR', 'Rochenoire', '#111827', '#ffd400', 'bande', 'ecu', 'montagne', '#ff4b3e'),
  c('Stade Malicorne', 'SMA', 'Malicorne', '#7c3aed', '#f5efe0', 'uni', 'hexa', 'etoile'),
  c('FC Vallauris-sur-Mer', 'FCV', 'Vallauris-sur-Mer', '#0ea5e9', '#ffffff', 'rayures', 'rond', 'vague'),
  c('Union Hautbois', 'UHB', 'Hautbois', '#16a34a', '#0b1230', 'epaules', 'losange', 'chene'),
  c('Dynamo Cendrelac', 'DCL', 'Cendrelac', '#f97316', '#111827', 'uni', 'ecu', 'soleil'),
  c('Lions de Granverre', 'LGV', 'Granverre', '#eab308', '#7f1d1d', 'bande', 'ecu', 'lion', '#16a34a'),
  // Division 2
  c('US Ferrandine', 'USF', 'Ferrandine', '#dc2626', '#ffffff', 'rayures', 'rond', 'tour'),
  c('Sporting Clairmarais', 'SCM', 'Clairmarais', '#0d9488', '#f5efe0', 'moitie', 'hexa', 'vague'),
  c('AC Montbrasier', 'ACM', 'Montbrasier', '#9a3412', '#fde68a', 'uni', 'ecu', 'soleil'),
  c('Étoile de Saint-Givre', 'ESG', 'Saint-Givre', '#e0f2fe', '#1e3a8a', 'epaules', 'losange', 'etoile', '#f97316'),
  c('Red Star Bellecôte', 'RSB', 'Bellecôte', '#b91c1c', '#111827', 'bande', 'rond', 'etoile'),
  c('Athletic Pierrelune', 'APL', 'Pierrelune', '#475569', '#facc15', 'rayures', 'ecu', 'montagne'),
  c('FC Ventaroc', 'FVR', 'Ventaroc', '#0369a1', '#fbbf24', 'uni', 'hexa', 'aile'),
  c('Club Orvalis', 'COR', 'Orvalis', '#a21caf', '#f5efe0', 'moitie', 'rond', 'fleche'),
  // Division 3
  c('SC Lavandière', 'SCL', 'Lavandière', '#8b5cf6', '#fef3c7', 'rayures', 'losange', 'chene'),
  c('Entente Corbeval', 'ECB', 'Corbeval', '#111827', '#e5e7eb', 'moitie', 'ecu', 'aile'),
  c('FC Mirecourt-les-Bains', 'FMB', 'Mirecourt', '#06b6d4', '#0b1230', 'uni', 'rond', 'vague'),
  c('Gazelec Basse-Forge', 'GBF', 'Basse-Forge', '#f59e0b', '#1f2937', 'epaules', 'hexa', 'eclair'),
  c('Stade Rivebelle', 'SRB', 'Rivebelle', '#22c55e', '#ffffff', 'rayures', 'ecu', 'fleche'),
  c('AS Pontcalme', 'ASP', 'Pontcalme', '#2563eb', '#fde047', 'bande', 'rond', 'tour'),
  c('Olympique Grisemine', 'OGM', 'Grisemine', '#57534e', '#f97316', 'uni', 'hexa', 'montagne'),
  c('Cercle Bois-Doré', 'CBD', 'Bois-Doré', '#ca8a04', '#14532d', 'moitie', 'losange', 'soleil'),
  // Division 4 — Terrains de quartier (le club du joueur part d'ici)
  c('FC Quartier Nord', 'FQN', 'Quartier Nord', '#ffd400', '#0b1230', 'uni', 'ecu', 'eclair', '#19d3c5'),
  c('Jeunesse Pré-Vert', 'JPV', 'Pré-Vert', '#4ade80', '#14532d', 'rayures', 'rond', 'chene'),
  c('AS Les Tanneries', 'AST', 'Les Tanneries', '#c2410c', '#fff7ed', 'epaules', 'ecu', 'tour'),
  c('Espérance Marais-Bleu', 'EMB', 'Marais-Bleu', '#1e40af', '#f5efe0', 'moitie', 'losange', 'vague'),
  c('Amicale Vieux-Port', 'AVP', 'Vieux-Port', '#0f766e', '#fde68a', 'bande', 'rond', 'ancre'),
  c('Racing Club Gare-Est', 'RGE', 'Gare-Est', '#be123c', '#f5efe0', 'rayures', 'hexa', 'fleche'),
  c('Patronage Sainte-Rue', 'PSR', 'Sainte-Rue', '#f5efe0', '#7c2d12', 'uni', 'ecu', 'etoile', '#2563eb'),
  c('Red Lions Cité-Haute', 'RLC', 'Cité-Haute', '#ef4444', '#facc15', 'bande', 'ecu', 'lion'),
];

export const CONTINENTAL_CLUBS: ClubDef[] = [
  c('Nordhavn Kraken', 'NHK', 'Nordhavn', '#0f172a', '#38bdf8', 'uni', 'hexa', 'vague', '#facc15'),
  c('Real Albaterra', 'RAT', 'Albaterra', '#f8fafc', '#a16207', 'uni', 'ecu', 'couronne', '#7c3aed'),
  c('Sporting Lunamar', 'SLM', 'Lunamar', '#15803d', '#f8fafc', 'rayures', 'rond', 'soleil'),
  c('Dynamo Kovalgrad', 'DKG', 'Kovalgrad', '#1d4ed8', '#e5e7eb', 'bande', 'losange', 'etoile'),
  c('Inter Valdoro', 'IVD', 'Valdoro', '#111827', '#3b82f6', 'rayures', 'rond', 'aile'),
  c('Atlético Serranía', 'ATS', 'Serranía', '#dc2626', '#f8fafc', 'rayures', 'ecu', 'montagne'),
  c('Union Aldermark', 'UAM', 'Aldermark', '#fbbf24', '#111827', 'moitie', 'hexa', 'lion'),
  c('Olympiakos Thalassa', 'OTH', 'Thalassa', '#be123c', '#f8fafc', 'epaules', 'rond', 'ancre'),
];

export const FIRST_NAMES = [
  'Lucas', 'Hugo', 'Nathan', 'Ines', 'Yanis', 'Lina', 'Amadou', 'Sofia', 'Malik', 'Chloé', 'Rayan', 'Léa', 'Théo', 'Aya',
  'Mehdi', 'Jade', 'Moussa', 'Emma', 'Ibrahim', 'Louise', 'Noah', 'Sarah', 'Adam', 'Nora', 'Kenji', 'Mei', 'Tiago', 'Ana',
  'Mateo', 'Lucia', 'Erik', 'Freya', 'Jonas', 'Ilse', 'Kwame', 'Abena', 'Diego', 'Paula', 'Oskar', 'Mila', 'Yusuf', 'Selin',
  'Tomas', 'Alba', 'Kofi', 'Zara', 'Sven', 'Ingrid', 'Rafael', 'Bianca', 'Arjun', 'Priya', 'Hamza', 'Salomé', 'Enzo', 'Maëlle',
  'Bastien', 'Camille', 'Ousmane', 'Fatou', 'Aurélien', 'Margaux', 'Kylian', 'Manon', 'Elias', 'Nadia', 'Victor', 'Clara',
];

export const LAST_NAMES = [
  'Moreau', 'Diallo', 'Laurent', 'Kone', 'Bernard', 'Haddad', 'Fontaine', 'Mensah', 'Rousseau', 'Okafor', 'Garnier', 'Benali',
  'Lefebvre', 'Traoré', 'Mercier', 'Nakamura', 'Silva', 'Ferreira', 'Lindqvist', 'Novak', 'Kowalski', 'Haugen', 'Duarte',
  'Mbeki', 'Castillo', 'Romano', 'Vasquez', 'Petrov', 'Ivanova', 'Yilmaz', 'Demir', 'Sato', 'Kim', 'Park', 'Nguyen', 'Tran',
  'Osei', 'Asante', 'Brennan', 'Doyle', 'Aalto', 'Virtanen', 'Brandt', 'Keller', 'Rossi', 'Bianchi', 'Moreno', 'Ortega',
  'Chevalier', 'Perrin', 'Marchand', 'Blanchard', 'Bouvier', 'Lemaire', 'Dupuis', 'Carpentier', 'Vidal', 'Roux', 'Barbier',
  'Cissé', 'Bamba', 'Sow', 'Ndiaye', 'Faye', 'Belkacem', 'Amrani', 'Saidi', 'Leclerc', 'Giraud', 'Fabre', 'Martel',
];

/** Les huit stars illustrées : elles apparaissent sur le marché à mesure que la carrière avance. */
export const STARS: { first: string; last: string; pos: 'GK' | 'DEF' | 'MID' | 'ATT'; age: number; level: number }[] = [
  { first: 'Ama', last: 'Okonjo', pos: 'ATT', age: 26, level: 90 },
  { first: 'Lucas', last: 'Ferreira-Matsuda', pos: 'MID', age: 27, level: 89 },
  { first: 'Brann', last: 'Holgersen', pos: 'DEF', age: 29, level: 87 },
  { first: 'Inès', last: 'Belkadi', pos: 'ATT', age: 23, level: 86 },
  { first: 'Kofi', last: 'Mensah', pos: 'GK', age: 30, level: 88 },
  { first: 'Yuna', last: 'Park', pos: 'MID', age: 25, level: 86 },
  { first: 'Diego', last: 'Arrázola', pos: 'DEF', age: 34, level: 84 },
  { first: 'Tomi', last: 'Väänänen', pos: 'ATT', age: 18, level: 72 },
];

export const DIVISION_NAMES = ['Ligue Éclair', 'Division 2', 'Division 3', 'Division 4'];
export const DIVISION_SUBTITLES = ['L\'élite nationale', 'L\'Arène régionale', 'Le Stade de la ville', 'Les Terrains de quartier'];
export const CUP_NAME = 'Coupe Nationale';
export const STARS_NAME = 'Coupe des Étoiles';
