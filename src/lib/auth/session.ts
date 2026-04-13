import { createHash, randomUUID } from "node:crypto";

import { SignJWT, jwtVerify, type JWTPayload } from "jose";
import { addDays } from "date-fns";
import { cookies } from "next/headers";

import type { UserRole } from "@/generated/prisma/enums";
import { prisma } from "@/lib/db";
import { env, isDatabaseConfigured } from "@/lib/env";
import type { AppUserContext } from "@/lib/types/domain";

const SESSION_COOKIE_NAME = "school_questions_session";
const SESSION_DURATION_DAYS = 14;

type SessionTokenPayload = JWTPayload & {
  sid: string;
  sessionToken: string;
  role: UserRole;
  studentProfileId?: string | null;
};

function getSessionSecret() {
  return new TextEncoder().encode(env.sessionSecret);
}

function hashSessionToken(sessionToken: string) {
  return createHash("sha256").update(sessionToken).digest("hex");
}

async function signSessionToken(payload: SessionTokenPayload) {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(payload.exp ?? "14d")
    .sign(getSessionSecret());
}

export async function verifySessionToken(token: string) {
  try {
    const result = await jwtVerify(token, getSessionSecret());
    return result.payload as SessionTokenPayload;
  } catch {
    return null;
  }
}

export async function createUserSession(input: {
  userId: string;
  role: UserRole;
  studentProfileId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  if (!isDatabaseConfigured) {
    throw new Error("DATABASE_NOT_CONFIGURED");
  }

  const sessionToken = randomUUID();
  const expiresAt = addDays(new Date(), SESSION_DURATION_DAYS);
  const authSession = await prisma.authSession.create({
    data: {
      userId: input.userId,
      tokenHash: hashSessionToken(sessionToken),
      expiresAt,
      ipAddress: input.ipAddress ?? null,
      userAgent: input.userAgent ?? null,
    },
  });

  const token = await signSessionToken({
    sid: authSession.id,
    sub: input.userId,
    sessionToken,
    role: input.role,
    studentProfileId: input.studentProfileId ?? null,
    exp: Math.floor(expiresAt.getTime() / 1000),
  });

  return { token, expiresAt };
}

export async function persistSessionCookie(token: string, expiresAt: Date) {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: env.nodeEnv === "production",
    expires: expiresAt,
    path: "/",
  });
}

export async function clearSessionCookie() {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: env.nodeEnv === "production",
    expires: new Date(0),
    path: "/",
  });
}

export async function revokeCurrentSession() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;

  if (!token || !isDatabaseConfigured) {
    await clearSessionCookie();
    return;
  }

  const payload = await verifySessionToken(token);

  if (payload?.sid) {
    await prisma.authSession.updateMany({
      where: {
        id: payload.sid,
        tokenHash: hashSessionToken(payload.sessionToken),
      },
      data: {
        revokedAt: new Date(),
      },
    });
  }

  await clearSessionCookie();
}

export async function getCurrentUser() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;

  if (!token || !isDatabaseConfigured) {
    return null;
  }

  const payload = await verifySessionToken(token);

  if (!payload?.sid || !payload.sub) {
    return null;
  }

  const session = await prisma.authSession.findFirst({
    where: {
      id: payload.sid,
      tokenHash: hashSessionToken(payload.sessionToken),
      revokedAt: null,
      expiresAt: {
        gt: new Date(),
      },
    },
    include: {
      user: {
        include: {
          studentProfile: true,
        },
      },
    },
  });

  if (!session) {
    return null;
  }

  await prisma.authSession.update({
    where: { id: session.id },
    data: { lastSeenAt: new Date() },
  });

  const user: AppUserContext = {
    id: session.user.id,
    email: session.user.email,
    fullName: session.user.fullName,
    role: session.user.role,
    studentProfileId: session.user.studentProfile?.id ?? null,
  };

  return user;
}

export function getSessionCookieName() {
  return SESSION_COOKIE_NAME;
}
