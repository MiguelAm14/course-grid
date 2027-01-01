import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';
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
  const auth = { signInWithGoogle: vi.fn(), resolveSession: vi.fn() };
  const signIn = { user, merged: false };
  const input = {
    googleId: 'google-1',
    email: 'ana@example.com',
    name: 'Ana',
    photoUrl: 'https://example.com/ana.png',
  };
  let strategy: GoogleStrategy;

  const anonymous = { cookies: {}, headers: {} } as unknown as Request;
  const withCookie = {
    cookies: { cg_session: 'jwt' },
    headers: {},
  } as unknown as Request;

  beforeEach(() => {
    vi.clearAllMocks();
    strategy = new GoogleStrategy(config(), auth as unknown as AuthService);
  });

  it('signs in without a guest when there is no session', async () => {
    auth.signInWithGoogle.mockResolvedValue(signIn);

    await expect(
      strategy.validate(anonymous, 'access', 'refresh', profile),
    ).resolves.toBe(signIn);
    expect(auth.signInWithGoogle).toHaveBeenCalledWith(input, null);
    expect(auth.resolveSession).not.toHaveBeenCalled();
  });

  it('passes the guest id when the session belongs to a guest', async () => {
    auth.resolveSession.mockResolvedValue({
      user: { id: 'guest-1', isGuest: true },
    });
    auth.signInWithGoogle.mockResolvedValue({ user, merged: true });

    await expect(
      strategy.validate(withCookie, 'access', 'refresh', profile),
    ).resolves.toEqual({ user, merged: true });
    expect(auth.signInWithGoogle).toHaveBeenCalledWith(input, 'guest-1');
  });

  it.each([
    ['a Google session', { user: { id: 'u', isGuest: false } }],
    ['an invalid session', null],
  ])('ignores %s', async (_label, session) => {
    auth.resolveSession.mockResolvedValue(session);
    auth.signInWithGoogle.mockResolvedValue(signIn);

    await strategy.validate(withCookie, 'access', 'refresh', profile);

    expect(auth.signInWithGoogle).toHaveBeenCalledWith(input, null);
  });

  it('fails the login on an email conflict without throwing', async () => {
    auth.signInWithGoogle.mockRejectedValue(
      new EmailConflictError('ana@example.com'),
    );

    await expect(
      strategy.validate(anonymous, 'access', 'refresh', profile),
    ).resolves.toBe(false);
  });

  it('fails the login on an incomplete profile without throwing', async () => {
    auth.signInWithGoogle.mockRejectedValue(new InvalidGoogleProfileError());

    await expect(
      strategy.validate(anonymous, 'access', 'refresh', profile),
    ).resolves.toBe(false);
  });

  it('propagates unexpected errors', async () => {
    auth.signInWithGoogle.mockRejectedValue(new Error('database down'));

    await expect(
      strategy.validate(anonymous, 'access', 'refresh', profile),
    ).rejects.toThrow('database down');
  });
});
