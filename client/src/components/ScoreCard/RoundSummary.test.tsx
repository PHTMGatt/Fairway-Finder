import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { layoutFromTee } from './courseLayout';
import RoundSummary from './RoundSummary';

const layout = layoutFromTee({ holes: Array.from({ length: 18 }, () => ({ par: 4 })) });
const full = (s: number) => Object.fromEntries(Array.from({ length: 18 }, (_, i) => [`H${i + 1}`, s]));

describe('Finish round summary', () => {
  it('puts the leader first with the score against par', () => {
    const html = renderToStaticMarkup(
      <RoundSummary
        players={[
          { name: 'Sam', score: full(5), total: 90 } as never,
          { name: 'Bryen', score: full(4), total: 72 } as never,
        ]}
        layout={layout}
        onBack={() => undefined}
        onCard={() => undefined}
      />
    );
    expect(html).toContain('Round summary');
    expect(html.indexOf('Bryen')).toBeLessThan(html.indexOf('Sam'));
    expect(html).toContain('>E<');
    expect(html).toContain('+18');
    expect(html).toContain('All 18 holes');
  });

  it('says when someone still has holes to score', () => {
    const html = renderToStaticMarkup(
      <RoundSummary
        players={[{ name: 'Sam', score: { H1: 5 }, total: 5 } as never]}
        layout={null}
        onBack={() => undefined}
        onCard={() => undefined}
      />
    );
    expect(html).toContain('1 player has holes left to score.');
    expect(html).toContain('Thru 1');
  });
});
