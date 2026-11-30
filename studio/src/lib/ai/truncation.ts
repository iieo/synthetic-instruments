import type { BetaContentBlock, BetaMessageParam, BetaTextBlockParam } from '@anthropic-ai/sdk/resources/beta';

/** Retries after a turn cut off at max_tokens, per run. */
export const MAX_TRUNCATIONS = 2;

export const TRUNCATED_HINT =
  'Deine Antwort wurde abgeschnitten (max_tokens). Die angefangenen Werkzeugaufrufe liefen nicht. '
  + 'Teil die Arbeit in kleinere Aufrufe, z. B. write_lyrics mit höchstens 3 Teilen pro Aufruf (mode replace) '
  + 'und die übrigen Teile danach einzeln mit update_section. Mach jetzt mit dem ersten kleinen Aufruf weiter.';

/**
 * The messages that stand in for a turn cut off at max_tokens: the text that survived, then the hint.
 * Tool calls are dropped, the last one is incomplete and none of them ran. Thinking goes too, a cut
 * thinking block has no valid signature.
 */
export function truncatedTurn(content: BetaContentBlock[]): BetaMessageParam[] {
  const text: BetaTextBlockParam[] = content.flatMap((b) => (b.type === 'text' && b.text.trim() ? [{ type: 'text' as const, text: b.text }] : []));
  return [
    { role: 'assistant', content: text.length ? text : [{ type: 'text', text: '(Antwort abgeschnitten)' }] },
    { role: 'user', content: TRUNCATED_HINT },
  ];
}

export const truncatedReport = (retries: number) =>
  `Die Antwort wurde ${retries + 1} Mal wegen der Längengrenze (max_tokens) abgeschnitten, die Arbeit ist nicht erledigt. `
  + 'Gib den Auftrag in kleineren Teilen neu, z. B. den Songtext in Blöcken von höchstens 3 Teilen.';
