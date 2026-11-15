import { ConfigService } from '@nestjs/config';
import type { Profile } from 'passport-google-oauth20';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { User } from '../../generated/prisma/client.js';
import type { AuthService } from '../auth.service.js';
import {
  EmailConflictError,
  InvalidGoogleProfileError,
} from '../auth.service.js';
import { GoogleStrategy, mapGoogleProfile } from './google.strategy.js';

function config(): ConfigService {
  return new ConfigService({
    JWT_SECRET: 'test-secret',
    GOOGLE_CLIENT_ID: 'client-id',
    GOOGLE_CLIENT_SECRET: 'client-secret',
  });
}

const profile = {
  id: 'google-1',
  displayName: 'Ana',
  emails: [{ value: 'ana@example.com', verified: true }],
  photos: [{ value: 'https://example.com/ana.png' }],
} as unknown as Profile;

const user = {
  id: 'user-1',
  googleId: 'google-1',
  email: 'ana@example.com',
  name: 'Ana',
  photoUrl: 'https://example.com/ana.png',
  preferredShift: 'ANY',
  tokenVersion: 0,
  createdAt: new Date(),
  updatedAt: new Date(),
} as User;

describe('mapGoogleProfile', () => {
  it('maps the Google profile to the auth input', () => {
    expect(mapGoogleProfile(profile)).toEqual({
      googleId: 'google-1',
      email: 'ana@example.com',
      name: 'Ana',
      photoUrl: 'https://example.com/ana.png',
    });
  });

  it('uses null for a missing photo', () => {
    expect(
      mapGoogleProfile({ ...profile, photos: undefined } as Profile).photoUrl,
    ).toBeNull();
  });
});

describe('GoogleStrategy', () => {
  const auth = { validateGoogleUser: vi.fn() };
  let strategy: GoogleStrategy;

  beforeEach(() => {
    vi.clearAllMocks();
    strategy = new GoogleStrategy(config(), auth as unknown as AuthService);
  });

  it('returns the provisioned user', async () => {
    auth.validateGoogleUser.mockResolvedValue(user);

    await expect(strategy.validate('access', 'refresh', profile)).resolves.toBe(
      user,
    );
    expect(auth.validateGoogleUser).toHaveBeenCalledWith({
      googleId: 'google-1',
      email: 'ana@example.com',
      name: 'Ana',
      photoUrl: 'https://example.com/ana.png',
    });
  });

  it('fails the login on an email conflict without throwing', async () => {
    auth.validateGoogleUser.mockRejectedValue(
      new EmailConflictError('ana@example.com'),
    );

    await expect(strategy.validate('access', 'refresh', profile)).resolves.toBe(
      false,
    );
  });

  it('fails the login on an incomplete profile without throwing', async () => {
    auth.validateGoogleUser.mockRejectedValue(new InvalidGoogleProfileError());

    await expect(strategy.validate('access', 'refresh', profile)).resolves.toBe(
      false,
    );
  });

  it('propagates unexpected errors', async () => {
    auth.validateGoogleUser.mockRejectedValue(new Error('database down'));

    await expect(
      strategy.validate('access', 'refresh', profile),
    ).rejects.toThrow('database down');
  });
});
