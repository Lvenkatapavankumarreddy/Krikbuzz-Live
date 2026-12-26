import type { PrismaClient } from '@prisma/client';
import { AppError } from '../utils/errors.js';
import { hashPassword, comparePassword } from '../utils/password.js';
import { signAuthToken } from '../utils/jwt.js';
import type { PublicUser } from '../models/types.js';

export interface AuthResponse {
  token: string;
  user: PublicUser;
}

export class AuthService {
  constructor(private readonly db: PrismaClient) {}

  async signup(input: { name: string; email: string; password: string }): Promise<AuthResponse> {
    const normalizedEmail = input.email.toLowerCase().trim();
    const cleanName = input.name.trim();

    const existing = await this.db.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true },
    });

    if (existing) {
      throw new AppError(409, 'An account with this email already exists', 'EMAIL_EXISTS');
    }

    const passwordHash = await hashPassword(input.password);

    // Role is ALWAYS forced to 'fan' on public signup to prevent role escalation
    const user = await this.db.user.create({
      data: {
        name: cleanName,
        email: normalizedEmail,
        passwordHash,
        role: 'fan',
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
      },
    });

    const token = signAuthToken({
      sub: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
    });

    return {
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    };
  }

  async login(input: { email: string; password: string }): Promise<AuthResponse> {
    const normalizedEmail = input.email.toLowerCase().trim();

    const user = await this.db.user.findUnique({
      where: { email: normalizedEmail },
      select: {
        id: true,
        name: true,
        email: true,
        passwordHash: true,
        role: true,
      },
    });

    if (!user) {
      throw new AppError(401, 'Invalid email or password', 'INVALID_CREDENTIALS');
    }

    const valid = await comparePassword(input.password, user.passwordHash);
    if (!valid) {
      throw new AppError(401, 'Invalid email or password', 'INVALID_CREDENTIALS');
    }

    const token = signAuthToken({
      sub: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
    });

    return {
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    };
  }

  async getMe(userId: string): Promise<PublicUser> {
    const user = await this.db.user.findUnique({
      where: { id: userId },
      select: { id: true, name: true, email: true, role: true },
    });
    if (!user) {
      throw new AppError(404, 'User not found', 'NOT_FOUND');
    }
    return user;
  }
}
