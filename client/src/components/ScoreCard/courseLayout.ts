// client/src/components/ScoreCard/courseLayout.ts
// Par and yardage for each hole (from the golf course directory, when it knows the course),
// and the end-of-round summary built from them. Pure functions: no fetching here.

export interface CourseHole {
  par: number;
  yardage: number | null;
  /** Stroke index: 1 is the hardest hole. */
  handicap: number | null;
}

export interface CourseLayout {
  teeName: string;
  parTotal: number;
  totalYards: number | null;
  holes: CourseHole[];
}

interface ApiTee {
  tee_name?: unknown;
  par_total?: unknown;
  total_yards?: unknown;
  holes?: unknown;
}

const positive = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;

/** The tee's 18-hole layout, or null when the directory has no usable hole data. */
export const layoutFromTee = (tee: ApiTee | null | undefined): CourseLayout | null => {
  if (!tee || !Array.isArray(tee.holes) || tee.holes.length !== 18) return null;
  const holes: CourseHole[] = [];
  for (const raw of tee.holes as Array<Record<string, unknown>>) {
    const par = positive(raw?.par);
    if (!par || par < 3 || par > 6) return null;
    holes.push({ par, yardage: positive(raw?.yardage), handicap: positive(raw?.handicap) });
  }
  const parTotal = positive(tee.par_total) ?? holes.reduce((sum, h) => sum + h.par, 0);
  return {
    teeName: typeof tee.tee_name === 'string' && tee.tee_name.trim() ? tee.tee_name.trim() : 'Default',
    parTotal,
    totalYards: positive(tee.total_yards),
    holes,
  };
};

/** "Par 4 · 385 yd · Hardest 7" for one hole. */
export const holeLine = (hole: CourseHole | undefined): string => {
  if (!hole) return '';
  return [
    `Par ${hole.par}`,
    hole.yardage ? `${hole.yardage} yd` : '',
    hole.handicap ? `Stroke index ${hole.handicap}` : '',
  ]
    .filter(Boolean)
    .join(' · ');
};

/** "Par 72 · 6,432 yd · Blue tees" for the course panel. */
export const courseLine = (layout: CourseLayout): string =>
  [
    `Par ${layout.parTotal}`,
    layout.totalYards ? `${layout.totalYards.toLocaleString('en-US')} yd` : '',
    `${layout.teeName} tees`,
  ]
    .filter(Boolean)
    .join(' · ');

/** "E", "+3" or "−2". */
export const formatToPar = (diff: number): string => (diff === 0 ? 'E' : diff > 0 ? `+${diff}` : `−${-diff}`);

export interface PlayerRoundSummary {
  name: string;
  total: number;
  played: number;
  /** Strokes against par over the holes played; null without a layout. */
  toPar: number | null;
  /** Counts over the holes played; null without a layout. */
  tally: { under: number; par: number; bogey: number; worse: number } | null;
}

type Scores = Record<string, number> | null | undefined;

export const playerRoundSummary = (
  player: { name: string; score?: Scores },
  layout: CourseLayout | null
): PlayerRoundSummary => {
  let total = 0;
  let played = 0;
  let parPlayed = 0;
  const tally = { under: 0, par: 0, bogey: 0, worse: 0 };
  for (let h = 1; h <= 18; h += 1) {
    const strokes = player.score?.[`H${h}`] ?? 0;
    if (strokes <= 0) continue;
    total += strokes;
    played += 1;
    const par = layout?.holes[h - 1]?.par;
    if (!par) continue;
    parPlayed += par;
    const diff = strokes - par;
    if (diff < 0) tally.under += 1;
    else if (diff === 0) tally.par += 1;
    else if (diff === 1) tally.bogey += 1;
    else tally.worse += 1;
  }
  return {
    name: player.name,
    total,
    played,
    toPar: layout && played ? total - parPlayed : null,
    tally: layout ? tally : null,
  };
};

/** Lowest score first; players with fewer holes go after complete rounds. */
export const rankRound = (summaries: PlayerRoundSummary[]): PlayerRoundSummary[] =>
  [...summaries].sort((a, b) => b.played - a.played || a.total - b.total);
