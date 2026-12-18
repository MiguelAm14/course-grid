import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { HomePage } from './HomePage';

describe('HomePage', () => {
  it('points the student to the first step', () => {
    render(
      <MemoryRouter>
        <HomePage />
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { name: 'Inicio' })).toBeTruthy();
    expect(
      screen.getByRole('link', { name: 'Empezar por Mi avance' }).getAttribute('href'),
    ).toBe('/progress');
  });
});
