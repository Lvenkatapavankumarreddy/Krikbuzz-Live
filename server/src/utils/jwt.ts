import jwt, { type SignOptions } from 'jsonwebtoken';
import { env } from '../config/env.js';

export interface AuthTokenPayload {
  sub: string;
  email: string;
  name: string;
  role: 'fan' | 'admin';
}

export function signAuthToken(payload: AuthTokenPayload, secret = env.JWT_SECRET): string {
  const options: SignOptions = { expiresIn: env.JWT_EXPIRES_IN as SignOptions['expiresIn'] };
  return jwt.sign(payload, secret, options);
}

export function verifyAuthToken(token: string, secret = env.JWT_SECRET): AuthTokenPayload {
  const decoded = jwt.verify(token, secret) as AuthTokenPayload;
  if (!decoded?.sub || !decoded?.role) {
    throw new Error('Invalid token payload');
  }
  return decoded;
}
