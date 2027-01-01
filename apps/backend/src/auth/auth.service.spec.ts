import { JwtService } from '@nestjs/jwt';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { User } from '../generated/prisma/client.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import {
  AuthService,
  EmailConflictError,
  InvalidGoogleProfileError,
  NotAGuestError,
  toAuthUser,
} from './auth.service.js';

function user(overrides: Partial<User> = {}): User {
  return {
    id: 'user-1',
    googleId: 'google-1',
    email: 'ana@example.com',
    name: 'Ana',
    photoUrl: null,
    isGuest: false,
    tokenVersion: 0,
    createdAt: new Date('2026-11-01T00:00:00.000Z'),
    updatedAt: new Date('2026-11-01T00:00:00.000Z'),
    ...overrides,
  } as User;
}

describe('AuthService', () => {
  const prisma = {
    user: {
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
      deleteMany: vi.fn(),
    },
  };
  const jwt = {
    signAsync: vi.fn(),
    verifyAsync: vi.fn(),
    decode: vi.fn(),
  };

  let service: AuthService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new AuthService(
      prisma as unknown as PrismaService,
      jwt as unknown as JwtService,
    );
  });

  describe('validateGoogleUser', () => {
    it('creates the user on the first login and normalizes the email', async () => {
      const created = user({ email: 'ana@example.com' });
      prisma.user.findUnique
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(null);
      prisma.user.create.mockResolvedValue(created);

      await expect(
        service.validateGoogleUser({
          googleId: ' google-1 ',
          email: ' Ana@Example.com ',
          name: 'Ana',
          photoUrl: null,
        }),
      ).resolves.toBe(created);

      expect(prisma.user.create).toHaveBeenCalledWith({
        data: {
          googleId: 'google-1',
          email: 'ana@example.com',
          name: 'Ana',
          photoUrl: null,
        },
      });
    });

    it('falls back to the email local part when Google omits the name', async () => {
      prisma.user.findUnique
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(null);
      prisma.user.create.mockResolvedValue(user({ name: 'ana' }));

      await service.validateGoogleUser({
        googleId: 'google-1',
        email: 'ana@example.com',
        name: '   ',
        photoUrl: null,
      });

      expect(prisma.user.create).toHaveBeenCalledWith({
        data: {
          googleId: 'google-1',
          email: 'ana@example.com',
          name: 'ana',
          photoUrl: null,
        },
      });
    });

    it('reuses the user found by googleId', async () => {
      const existing = user();
      prisma.user.findUnique.mockResolvedValueOnce(existing);
      prisma.user.update.mockResolvedValue(existing);

      await expect(
        service.validateGoogleUser({
          googleId: 'google-1',
          email: 'ana@example.com',
          name: 'Ana',
          photoUrl: 'https://example.com/ana.png',
        }),
      ).resolves.toBe(existing);

      expect(prisma.user.create).not.toHaveBeenCalled();
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 'user-1' },
        data: {
          email: 'ana@example.com',
          name: 'Ana',
          photoUrl: 'https://example.com/ana.png',
        },
      });
    });

    it('rejects an email owned by a different Google identity', async () => {
      const existing = user({ email: 'old@example.com' });
      prisma.user.findUnique
        .mockResolvedValueOnce(existing)
        .mockResolvedValueOnce({ id: 'user-2' });

      await expect(
        service.validateGoogleUser({
          googleId: 'google-1',
          email: 'new@example.com',
          name: 'Ana',
          photoUrl: null,
        }),
      ).rejects.toBeInstanceOf(EmailConflictError);
      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it('rejects a first login whose email already exists', async () => {
      prisma.user.findUnique
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ id: 'user-2' });

      await expect(
        service.validateGoogleUser({
          googleId: 'google-9',
          email: 'ana@example.com',
          name: 'Ana',
          photoUrl: null,
        }),
      ).rejects.toBeInstanceOf(EmailConflictError);
      expect(prisma.user.create).not.toHaveBeenCalled();
    });

    it('rejects profiles without an id or a valid email before writing', async () => {
      await expect(
        service.validateGoogleUser({
          googleId: ' ',
          email: 'ana@example.com',
          name: 'Ana',
          photoUrl: null,
        }),
      ).rejects.toBeInstanceOf(InvalidGoogleProfileError);

      await expect(
        service.validateGoogleUser({
          googleId: 'google-1',
          email: 'not-an-email',
          name: 'Ana',
          photoUrl: null,
        }),
      ).rejects.toBeInstanceOf(InvalidGoogleProfileError);

      expect(prisma.user.findUnique).not.toHaveBeenCalled();
    });
  });

  describe('issueSession', () => {
    it('signs the identity and version claims and reads the expiration', async () => {
      jwt.signAsync.mockResolvedValue('signed-token');
      jwt.decode.mockReturnValue({ exp: 1_800_000_000 });

      await expect(
        service.issueSession({ id: 'user-1', tokenVersion: 3 }),
      ).resolves.toEqual({
        token: 'signed-token',
        expiresAt: new Date(1_800_000_000 * 1000),
      });

      expect(jwt.signAsync).toHaveBeenCalledWith(
        { sub: 'user-1', ver: 3 },
        undefined,
      );
    });

    it('fails if the signed token has no expiration', async () => {
      jwt.signAsync.mockResolvedValue('signed-token');
      jwt.decode.mockReturnValue({ sub: 'user-1', ver: 0 });

      await expect(
        service.issueSession({ id: 'user-1', tokenVersion: 0 }),
      ).rejects.toThrowError(/expiration/);
    });
  });

  describe('resolveSession', () => {
    const payload = {
      sub: 'user-1',
      ver: 0,
      exp: 1_800_000_000,
    };

    it('returns null for invalid or expired tokens', async () => {
      jwt.verifyAsync.mockRejectedValue(new Error('jwt expired'));

      await expect(service.resolveSession('bad-token')).resolves.toBeNull();
      expect(prisma.user.findUnique).not.toHaveBeenCalled();
    });

    it('returns null when the user no longer exists', async () => {
      jwt.verifyAsync.mockResolvedValue(payload);
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(service.resolveSession('token')).resolves.toBeNull();
    });

    it('returns null when the token version was revoked', async () => {
      jwt.verifyAsync.mockResolvedValue(payload);
      prisma.user.findUnique.mockResolvedValue(user({ tokenVersion: 1 }));

      await expect(service.resolveSession('token')).resolves.toBeNull();
    });

    it('returns the public user and expiration for a valid session', async () => {
      jwt.verifyAsync.mockResolvedValue(payload);
      prisma.user.findUnique.mockResolvedValue(user());

      await expect(service.resolveSession('token')).resolves.toEqual({
        user: {
          id: 'user-1',
          email: 'ana@example.com',
          name: 'Ana',
          photoUrl: null,
          plan: null,
          isGuest: false,
        },
        expiresAt: new Date(1_800_000_000 * 1000),
      });
    });
  });

  describe('logout', () => {
    it('increments the token version', async () => {
      prisma.user.update.mockResolvedValue(user({ tokenVersion: 1 }));

      await service.logout('user-1');

      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 'user-1' },
        data: { tokenVersion: { increment: 1 } },
      });
    });
  });

  describe('guests', () => {
    it('creates a guest with no personal data', async () => {
      prisma.user.create.mockResolvedValue(
        user({ isGuest: true, googleId: null, email: null, name: null }),
      );

      await service.createGuest();

      expect(prisma.user.create).toHaveBeenCalledWith({
        data: { isGuest: true },
      });
    });

    it('touches only guests idle for over an hour', async () => {
      prisma.user.updateMany.mockResolvedValue({ count: 1 });
      const now = new Date('2027-01-10T12:00:00.000Z');

      await expect(service.touchGuest('g1', now)).resolves.toBe(true);
      expect(prisma.user.updateMany).toHaveBeenCalledWith({
        where: {
          id: 'g1',
          isGuest: true,
          lastSeenAt: { lt: new Date('2027-01-10T11:00:00.000Z') },
        },
        data: { lastSeenAt: now },
      });

      prisma.user.updateMany.mockResolvedValue({ count: 0 });
      await expect(service.touchGuest('g1', now)).resolves.toBe(false);
    });

    it('deletes a guest and rejects a Google account', async () => {
      prisma.user.deleteMany.mockResolvedValue({ count: 1 });
      await expect(service.deleteGuest('g1')).resolves.toBeUndefined();
      expect(prisma.user.deleteMany).toHaveBeenCalledWith({
        where: { id: 'g1', isGuest: true },
      });

      prisma.user.deleteMany.mockResolvedValue({ count: 0 });
      await expect(service.deleteGuest('u1')).rejects.toBeInstanceOf(
        NotAGuestError,
      );
    });

    it('projects a guest with null identity and isGuest', () => {
      expect(
        toAuthUser(
          user({ isGuest: true, googleId: null, email: null, name: null }),
        ),
      ).toMatchObject({ isGuest: true, email: null, name: null, plan: null });
    });

    it('signs a guest session with a custom lifetime', async () => {
      jwt.signAsync.mockResolvedValue('t');
      jwt.decode.mockReturnValue({ exp: 1_800_000_000 });

      await service.issueSession(
        { id: 'g1', tokenVersion: 0 },
        { expiresInSeconds: 1296000 },
      );

      expect(jwt.signAsync).toHaveBeenCalledWith(
        { sub: 'g1', ver: 0 },
        { expiresIn: 1296000 },
      );
    });
  });
});

describe('toAuthUser', () => {
  it('does not expose googleId or tokenVersion', () => {
    expect(toAuthUser(user({ tokenVersion: 5 }))).toEqual({
      id: 'user-1',
      email: 'ana@example.com',
      name: 'Ana',
      photoUrl: null,
      plan: null,
      isGuest: false,
    });
  });

  it('exposes the code of the career the account picked', () => {
    expect(toAuthUser({ ...user(), plan: { code: 'a' } }).plan).toBe('a');
  });
});
