import { JwtService } from '@nestjs/jwt';
import type { PrismaService } from '../../src/prisma/prisma.service.js';
import type { User } from '../../src/generated/prisma/client.js';

/** Secret shared by the e2e environment and the JWT issued in tests. */
export const TEST_JWT_SECRET = process.env.JWT_SECRET ?? 'e2e-test-secret';

/** Signs a session JWT with the same claims the backend issues. */
export function signSessionToken(userId: string, tokenVersion = 0): string {
  const jwt = new JwtService({
    secret: TEST_JWT_SECRET,
    signOptions: { expiresIn: 3600 },
  });

  return jwt.sign({ sub: userId, ver: tokenVersion });
}

/** Cookie header value carrying the session token. */
export function authCookie(token: string): string {
  return `cg_session=${token}`;
}

export interface TestUserInput {
  googleId?: string;
  email?: string;
  name?: string;
  photoUrl?: string | null;
  tokenVersion?: number;
  /** Career of the account (`AcademicPlan.id`); null until picked. */
  planId?: string | null;
}

function testUserData(overrides: TestUserInput = {}) {
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  return {
    googleId: overrides.googleId ?? `google-${suffix}`,
    email: overrides.email ?? `user-${suffix}@example.com`,
    name: overrides.name ?? 'E2E User',
    photoUrl: overrides.photoUrl ?? null,
    tokenVersion: overrides.tokenVersion ?? 0,
    planId: overrides.planId ?? null,
  };
}

/** Creates a test user with a unique email by default. */
export function createTestUser(
  prisma: PrismaService,
  overrides: TestUserInput = {},
): Promise<User> {
  return prisma.user.create({ data: testUserData(overrides) });
}

/** Removes the test users created during a run. */
export async function deleteTestUsers(
  prisma: PrismaService,
  emails: string[],
): Promise<void> {
  if (emails.length === 0) {
    return;
  }

  await prisma.user.deleteMany({ where: { email: { in: emails } } });
}
