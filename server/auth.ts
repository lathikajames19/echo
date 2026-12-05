import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { db, type DbUser } from './db.ts';

const JWT_SECRET = process.env.JWT_SECRET || crypto.randomBytes(32).toString('hex');

export interface AuthPayload {
  userId: string;
  orgId: string;
  email: string;
  name: string;
  role: 'admin' | 'architect' | 'member';
}

export interface AuthenticatedRequest extends Request {
  user?: AuthPayload;
}

export function signAuthToken(user: Pick<DbUser, 'id' | 'org_id' | 'email' | 'name' | 'role'>): string {
  const payload: AuthPayload = {
    userId: user.id,
    orgId: user.org_id,
    email: user.email,
    name: user.name,
    role: user.role,
  };
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '24h' });
}

export function verifyAuthToken(token: string): AuthPayload | null {
  try {
    return jwt.verify(token, JWT_SECRET) as AuthPayload;
  } catch {
    return null;
  }
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }

  const token = authHeader.slice(7).trim();
  const payload = verifyAuthToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Session token is invalid or expired. Please sign in again.' });
    return;
  }

  // Confirm user still exists in database
  const userRow = db
    .prepare('SELECT id, org_id, email, name, role FROM users WHERE id = ? AND org_id = ?')
    .get(payload.userId, payload.orgId) as Pick<DbUser, 'id' | 'org_id' | 'email' | 'name' | 'role'> | undefined;

  if (!userRow) {
    res.status(401).json({ error: 'Account not found. Please sign in again.' });
    return;
  }

  req.user = {
    userId: userRow.id,
    orgId: userRow.org_id,
    email: userRow.email,
    name: userRow.name,
    role: userRow.role,
  };
  next();
}

export function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (!req.user || req.user.role !== 'admin') {
    res.status(403).json({ error: 'Administrator privileges required for this action.' });
    return;
  }
  next();
}
