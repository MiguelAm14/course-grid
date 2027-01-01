import { Injectable, Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { AuthUser } from '@course-grid/shared';
import { Prisma } from '../generated/prisma/client.js';
import type { User } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

/** Minimal Google profile used to provision a user. */
export interface GoogleProfileInput {
  googleId: string;
  email: string;
  name: string;
  photoUrl: string | null;
}

/** Claims stored in the session JWT. */
export interface JwtPayload {
  sub: string;
  ver: number;
  iat?: number;
  exp?: number;
}

/** JWT plus its expiration date. */
export interface IssuedSession {
  token: string;
  expiresAt: Date;
}

/** Verified session attached to the request by `JwtAuthGuard`. */
export interface AuthenticatedSession {
  user: AuthUser;
  expiresAt: Date;
}

/** Result of a Google sign-in. */
export interface GoogleSignIn {
  user: User;
  /** True when a guest's data was merged into an existing account. */
  merged: boolean;
}

interface NormalizedProfile {
  googleId: string;
  email: string;
  name: string;
  photoUrl: string | null;
}

function normalizeProfile(input: GoogleProfileInput): NormalizedProfile {
  const googleId = input.googleId?.trim();
  const email = input.email?.trim().toLowerCase();
  if (!googleId || !email || !email.includes('@')) {
    throw new InvalidGoogleProfileError();
  }

  return {
    googleId,
    email,
    name: input.name?.trim() || email.split('@')[0],
    photoUrl: input.photoUrl?.trim() || null,
  };
}

/** Thrown when a Google profile cannot be used to create a user. */
export class InvalidGoogleProfileError extends Error {
  constructor(
    message = 'El perfil de Google no contiene los datos requeridos.',
  ) {
    super(message);
    this.name = 'InvalidGoogleProfileError';
  }
}

/** Thrown when the Google email belongs to a different Google identity. */
export class EmailConflictError extends Error {
  constructor(email: string) {
    super(`El correo ${email} ya está asociado a otra cuenta de Google.`);
    this.name = 'EmailConflictError';
  }
}

/** A guest's `lastSeenAt` and cookie are refreshed at most this often. */
const TOUCH_INTERVAL_MS = 60 * 60 * 1000;

/** Thrown when an account that is not a guest is asked to leave guest mode. */
export class NotAGuestError extends Error {
  constructor() {
    super('Solo una cuenta de invitado se puede borrar así.');
    this.name = 'NotAGuestError';
  }
}

function isUniqueViolation(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002'
  );
}

function isRecordNotFound(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2025'
  );
}

/** Projects the persisted user into the public API contract. */
export function toAuthUser(
  user: User & { plan?: { code: string } | null },
): AuthUser {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    photoUrl: user.photoUrl,
    plan: user.plan?.code ?? null,
    isGuest: user.isGuest,
  };
}

/** Provisions Google users and manages the lifecycle of session JWTs. */
@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  /**
   * Creates the user on the first login or reuses the existing identity.
   *
   * `googleId` is the stable identity: an email already owned by a different
   * Google identity is rejected instead of merged.
   */
  async validateGoogleUser(input: GoogleProfileInput): Promise<User> {
    return (await this.signInWithGoogle(input, null)).user;
  }

  /**
   * Google sign-in, with or without a guest session behind it (spec 011).
   *
   * With a guest, everything runs in one transaction:
   *
   * - a **new** Google account takes over the guest row (same id, same data);
   * - an **existing** account receives the guest's data and the guest is
   *   deleted (`merged: true`);
   * - any error rolls everything back and the guest stays as it was.
   */
  async signInWithGoogle(
    input: GoogleProfileInput,
    guestId: string | null,
  ): Promise<GoogleSignIn> {
    const profile = normalizeProfile(input);

    if (!guestId) {
      return {
        user: await this.upsertGoogleUser(this.prisma, profile),
        merged: false,
      };
    }

    return this.prisma.$transaction(async (tx) => {
      const guest = await tx.user.findUnique({ where: { id: guestId } });

      if (!guest || !guest.isGuest) {
        return {
          user: await this.upsertGoogleUser(tx, profile),
          merged: false,
        };
      }

      const existing = await tx.user.findUnique({
        where: { googleId: profile.googleId },
      });

      if (existing) {
        const account = await this.upsertGoogleUser(tx, profile);
        await this.mergeGuestInto(tx, guest, account);
        this.logger.log(`Merged guest ${guest.id} into user ${account.id}`);

        return { user: await this.reload(tx, account.id), merged: true };
      }

      await this.assertEmailFree(tx, profile.email);
      const claimed = await tx.user.update({
        where: { id: guest.id },
        data: {
          googleId: profile.googleId,
          email: profile.email,
          name: profile.name,
          photoUrl: profile.photoUrl,
          isGuest: false,
        },
      });
      this.logger.log(`Guest ${claimed.id} became a Google account`);

      return { user: claimed, merged: false };
    });
  }

  private async reload(
    db: Prisma.TransactionClient,
    id: string,
  ): Promise<User> {
    return db.user.findUniqueOrThrow({ where: { id } });
  }

  private async assertEmailFree(
    db: Prisma.TransactionClient,
    email: string,
  ): Promise<void> {
    const emailOwner = await db.user.findUnique({
      where: { email },
      select: { id: true },
    });

    if (emailOwner) {
      throw new EmailConflictError(email);
    }
  }

  /** The pre-existing login: reuse the identity or create the user. */
  private async upsertGoogleUser(
    db: Prisma.TransactionClient,
    profile: NormalizedProfile,
  ): Promise<User> {
    const { googleId, email, name, photoUrl } = profile;
    const existing = await db.user.findUnique({ where: { googleId } });

    if (existing) {
      if (existing.email !== email) {
        const emailOwner = await db.user.findUnique({
          where: { email },
          select: { id: true },
        });

        if (emailOwner && emailOwner.id !== existing.id) {
          throw new EmailConflictError(email);
        }
      }

      const updated = await db.user.update({
        where: { id: existing.id },
        data: { email, name, photoUrl },
      });
      this.logger.debug(`Updated user ${updated.id}`);

      return updated;
    }

    await this.assertEmailFree(db, email);

    try {
      const created = await db.user.create({
        data: { googleId, email, name, photoUrl },
      });
      this.logger.log(`Provisioned user ${created.id}`);

      return created;
    } catch (error) {
      // Two simultaneous first logins can race on the unique constraints.
      if (isUniqueViolation(error)) {
        throw new EmailConflictError(email);
      }
      throw error;
    }
  }

  /**
   * Adds the guest's data to an existing account without removing anything of
   * it: sets are united, saved schedules move over, and the account keeps its
   * own career and hour range (the guest's only fill what is empty).
   */
  private async mergeGuestInto(
    tx: Prisma.TransactionClient,
    guest: User,
    account: User,
  ): Promise<void> {
    const where = { userId: guest.id };
    const [approved, selections, exclusions] = await Promise.all([
      tx.approvedSubject.findMany({ where }),
      tx.subjectSelection.findMany({ where }),
      tx.professorExclusion.findMany({ where }),
    ]);

    await tx.approvedSubject.createMany({
      data: approved.map((row) => ({
        userId: account.id,
        subjectId: row.subjectId,
        approvedAt: row.approvedAt,
      })),
      skipDuplicates: true,
    });
    await tx.subjectSelection.createMany({
      data: selections.map((row) => ({
        userId: account.id,
        subjectId: row.subjectId,
        createdAt: row.createdAt,
      })),
      skipDuplicates: true,
    });
    await tx.professorExclusion.createMany({
      data: exclusions.map((row) => ({
        userId: account.id,
        subjectId: row.subjectId,
        professorId: row.professorId,
        createdAt: row.createdAt,
      })),
      skipDuplicates: true,
    });
    await tx.savedSchedule.updateMany({
      where,
      data: { userId: account.id },
    });

    const accountHasRange =
      account.earliestStartMin !== null || account.latestEndMin !== null;
    await tx.user.update({
      where: { id: account.id },
      data: {
        planId: account.planId ?? guest.planId,
        ...(accountHasRange
          ? {}
          : {
              earliestStartMin: guest.earliestStartMin,
              latestEndMin: guest.latestEndMin,
            }),
      },
    });

    // The cascade drops the guest's leftover duplicate rows.
    await tx.user.delete({ where: { id: guest.id } });
  }

  /** Signs a session JWT for the user. */
  async issueSession(
    user: Pick<User, 'id' | 'tokenVersion'>,
    options: { expiresInSeconds?: number } = {},
  ): Promise<IssuedSession> {
    const token = await this.jwt.signAsync(
      { sub: user.id, ver: user.tokenVersion },
      options.expiresInSeconds
        ? { expiresIn: options.expiresInSeconds }
        : undefined,
    );
    const payload = this.jwt.decode<JwtPayload>(token);

    if (!payload || typeof payload.exp !== 'number') {
      throw new Error('The issued JWT does not contain an expiration date.');
    }

    return { token, expiresAt: new Date(payload.exp * 1000) };
  }

  /** Verifies a session JWT and loads its user. Returns `null` if invalid. */
  async resolveSession(token: string): Promise<AuthenticatedSession | null> {
    let payload: JwtPayload;
    try {
      payload = await this.jwt.verifyAsync<JwtPayload>(token);
    } catch {
      return null;
    }

    if (
      !payload ||
      typeof payload.sub !== 'string' ||
      typeof payload.ver !== 'number' ||
      typeof payload.exp !== 'number'
    ) {
      return null;
    }

    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      include: { plan: { select: { code: true } } },
    });

    if (!user || user.tokenVersion !== payload.ver) {
      return null;
    }

    return {
      user: toAuthUser(user),
      expiresAt: new Date(payload.exp * 1000),
    };
  }

  /** Creates an anonymous guest account: no Google identity, no personal data. */
  async createGuest(): Promise<User> {
    const guest = await this.prisma.user.create({ data: { isGuest: true } });
    this.logger.log(`Created guest ${guest.id}`);

    return guest;
  }

  /**
   * Marks a guest as seen, at most once an hour. Returns true when it wrote,
   * which is also when the session cookie must be renewed. Google accounts are
   * never touched.
   */
  async touchGuest(userId: string, now = new Date()): Promise<boolean> {
    const { count } = await this.prisma.user.updateMany({
      where: {
        id: userId,
        isGuest: true,
        lastSeenAt: { lt: new Date(now.getTime() - TOUCH_INTERVAL_MS) },
      },
      data: { lastSeenAt: now },
    });

    return count > 0;
  }

  /** Current session version of a user, or null if it no longer exists. */
  async tokenVersionOf(userId: string): Promise<number | null> {
    const found = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { tokenVersion: true },
    });

    return found?.tokenVersion ?? null;
  }

  /** Deletes a guest and, by cascade, everything it stored. */
  async deleteGuest(userId: string): Promise<void> {
    const { count } = await this.prisma.user.deleteMany({
      where: { id: userId, isGuest: true },
    });

    if (count === 0) {
      throw new NotAGuestError();
    }
  }

  /** Invalidates every session issued to the user. */
  async logout(userId: string): Promise<void> {
    try {
      await this.prisma.user.update({
        where: { id: userId },
        data: { tokenVersion: { increment: 1 } },
      });
    } catch (error) {
      // The user may have been deleted while the token was still valid.
      if (isRecordNotFound(error)) {
        return;
      }
      throw error;
    }
  }
}
