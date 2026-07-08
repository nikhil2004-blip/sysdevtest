/**
 * Hand-rolled JWT issuer and verifier.
 * Uses jsonwebtoken library for the actual JWT mechanics,
 * but the overall auth pipeline logic is custom.
 * NO external auth provider (Auth0/Clerk/Firebase).
 */

import jwt from 'jsonwebtoken';

// Dev-only signing secret — explicitly non-hardened
const JWT_SECRET = 'brutalstack-dev-secret-do-not-use-in-prod';
const JWT_EXPIRY = '1h';

export interface JwtPayload {
  sub: string;
  role: string;
  iat?: number;
  exp?: number;
}

export function issueToken(username: string, role = 'user'): string {
  const payload: JwtPayload = { sub: username, role };
  return jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRY });
}

export function verifyToken(token: string): JwtPayload | null {
  try {
    return jwt.verify(token, JWT_SECRET) as JwtPayload;
  } catch {
    return null;
  }
}

export function extractBearerToken(authHeader: string | undefined): string | null {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  return authHeader.slice(7);
}
