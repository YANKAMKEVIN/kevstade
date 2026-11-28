/**
 * Mesure des allocations et du temps par pas du moteur de match (npm run bench:alloc).
 * Méthode : après échauffement du compilateur, on force un ramasse-miettes puis on compare
 * la mémoire utilisée avant et après 1 500 pas ; la jeune génération est agrandie (256 Mo)
 * pour qu'aucun ramassage n'intervienne pendant la mesure. Médiane de 5 mesures.
 */
import { createMatch, stepMatch } from '../src/match/engine';
import type { PadInput } from '../src/match/types';
import { testTeam } from '../tests/helpers';

declare const process: { memoryUsage(): { heapUsed: number } };
declare const gc: () => void;

/** Manette scriptée : directions, sprint, passes, lobs et tirs chargés. */
function pad(tick: number, out: PadInput): PadInput {
  const ang = ((Math.floor(tick / 45) % 8) * Math.PI) / 4;
  out.mx = Math.cos(ang);
  out.my = Math.sin(ang) * 0.8;
  out.sprint = tick % 240 < 90;
  out.pass = tick % 97 < 3;
  out.lob = tick % 211 < 2;
  out.shoot = tick % 150 >= 120 && tick % 150 < 145;
  return out;
}

function measure(human: boolean): { bytes: number; micros: number } {
  const s = createMatch(testTeam('A'), testTeam('B'), { halfSeconds: 600, seed: 7, humanSide: 0, knockout: false });
  const p: PadInput = { mx: 0, my: 0, shoot: false, pass: false, lob: false, sprint: false };
  for (let i = 0; i < 20000; i++) stepMatch(s, human ? pad(s.tick, p) : null);
  const N = 1500;
  gc();
  const before = process.memoryUsage().heapUsed;
  const t0 = performance.now();
  for (let i = 0; i < N; i++) stepMatch(s, human ? pad(s.tick, p) : null);
  const t1 = performance.now();
  const after = process.memoryUsage().heapUsed;
  return { bytes: (after - before) / N, micros: ((t1 - t0) * 1000) / N };
}

const median = (v: number[]): number => v.sort((a, b) => a - b)[Math.floor(v.length / 2)]!;
for (const human of [false, true]) {
  const runs = Array.from({ length: 5 }, () => measure(human));
  console.log(
    `${human ? 'humain contre IA' : 'IA contre IA    '} : ${Math.round(median(runs.map((r) => r.bytes)))} octets alloués par pas, ` +
      `${median(runs.map((r) => r.micros)).toFixed(1)} µs par pas`,
  );
}
