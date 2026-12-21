import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import Weather from './Weather';

describe('Weather search', () => {
  // Enter in a text field only submits when the field and a submit button share a form.
  it('submits the city field with Enter: input and submit button sit in one form', () => {
    const html = renderToStaticMarkup(createElement(Weather));
    const form = html.match(/<form[^>]*>.*?<\/form>/s)?.[0] ?? '';
    // The city box is named by its (visually hidden) label and offers city suggestions as you type.
    expect(form).toMatch(/<label for="([^"]+)"[^>]*>Weather city<\/label>[\s\S]*id="\1"/);
    expect(form).toContain('role="combobox"');
    expect(form).toMatch(/<button type="submit"[^>]*>Check Weather<\/button>/);
  });
});
