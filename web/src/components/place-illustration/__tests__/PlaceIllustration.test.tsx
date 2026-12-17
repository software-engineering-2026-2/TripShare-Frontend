import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import PlaceIllustration from '../PlaceIllustration';

afterEach(cleanup);

describe('PlaceIllustration', () => {
  it.each([
    ['MUSEUM', 'museum'],
    ['CULTURAL_CENTER', 'museum'],
    ['BEACH', 'beach'],
    ['RESTAURANT', 'food'],
    ['BAKERY', 'cafe'],
    ['MARKET', 'shopping'],
    ['RELIGIOUS', 'religious'],
    [null, 'place'],
    ['UNKNOWN', 'place'],
  ])('usa a cena do tipo %s', (placeType, scene) => {
    const { container } = render(<PlaceIllustration placeType={placeType} />);
    expect(container.firstChild).toHaveAttribute('data-scene', scene);
  });

  it('identifica a imagem como ilustrativa e esconde o desenho de leitores de tela', () => {
    const { container } = render(<PlaceIllustration placeType="PARK" />);
    expect(screen.getByText('Imagem ilustrativa')).toBeVisible();
    expect(container.querySelector('svg')).toHaveAttribute(
      'aria-hidden',
      'true',
    );
  });
});
