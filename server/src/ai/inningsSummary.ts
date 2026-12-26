import { getGeminiClient } from './geminiClient.js';
import type { BatterStats, BowlerStats } from '../models/types.js';

export interface InningsSummaryInput {
  battingTeam: string;
  bowlingTeam: string;
  inningsNumber: number;
  runs: number;
  wickets: number;
  overs: string;
  extras: number;
  target: number | null;
  topBatter: BatterStats | null;
  topBowler: BowlerStats | null;
  totalFours: number;
  totalSixes: number;
}

export interface InningsSummaryOutput {
  highlights: [string, string, string];
  summaryText: string;
  source: 'AI' | 'FALLBACK';
}

export function buildFallbackInningsSummary(input: InningsSummaryInput): InningsSummaryOutput {
  const h1 =
    input.inningsNumber === 1
      ? `${input.battingTeam} finished on ${input.runs}/${input.wickets} in ${input.overs} overs (Extras: ${input.extras}, Boundaries: ${input.totalFours} fours, ${input.totalSixes} sixes).`
      : `${input.battingTeam} reached ${input.runs}/${input.wickets} in ${input.overs} overs${input.target ? ` chasing a target of ${input.target}` : ''}.`;

  const h2 = input.topBatter
    ? `Top batter: ${input.topBatter.name} scored ${input.topBatter.runs} runs off ${input.topBatter.balls} balls (SR ${input.topBatter.strikeRate.toFixed(2)}).`
    : `No batter recorded runs in this innings.`;

  const h3 = input.topBowler
    ? `Key bowling spell: ${input.topBowler.name} took ${input.topBowler.wickets}/${input.topBowler.runsConceded} in ${input.topBowler.overs} overs (Econ ${input.topBowler.economy.toFixed(2)}).`
    : `${input.battingTeam} faced ${input.overs} overs from ${input.bowlingTeam}.`;

  return {
    highlights: [h1, h2, h3],
    summaryText: `${h1} ${h2} ${h3}`,
    source: 'FALLBACK',
  };
}

export async function generateInningsSummary(
  input: InningsSummaryInput,
): Promise<InningsSummaryOutput> {
  const client = getGeminiClient();
  if (!client.isConfigured()) {
    return buildFallbackInningsSummary(input);
  }

  const systemInstruction = [
    'Generate a grounded cricket innings summary with EXACTLY 3 bullet highlights using ONLY the JSON facts supplied.',
    'Do NOT invent any statistics or events.',
    'Include: (1) final score, (2) top batting performer when available, (3) key bowling figure or boundary count.',
    'Return ONLY valid JSON: {"highlights": [string, string, string]}',
  ].join('\n');

  try {
    const raw = await client.generateText({
      systemInstruction,
      prompt: JSON.stringify(input),
      temperature: 0.2,
      maxOutputTokens: 250,
      responseMimeType: 'application/json',
      timeoutMs: 7000,
    });
    const cleaned = raw.trim().replace(/^```json\s*/i, '').replace(/```\s*$/, '').trim();
    const parsed = JSON.parse(cleaned) as { highlights?: unknown };
    if (
      Array.isArray(parsed.highlights) &&
      parsed.highlights.length === 3 &&
      parsed.highlights.every((item) => typeof item === 'string' && item.trim().length > 0)
    ) {
      const highlights: [string, string, string] = [
        parsed.highlights[0].trim(),
        parsed.highlights[1].trim(),
        parsed.highlights[2].trim(),
      ];
      return {
        highlights,
        summaryText: highlights.join(' '),
        source: 'AI',
      };
    }
  } catch {
    // Fall back safely
  }

  return buildFallbackInningsSummary(input);
}
