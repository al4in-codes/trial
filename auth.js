import crypto from 'node:crypto';
import { db } from './db.js';

export function hashSecret(value, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(String(value), salt, 64).toString('hex');
  return { hash, salt };
}

export function verifySecret(value, expectedHash, salt) {
  const { hash } = hashSecret(value, salt);
  const a = Buffer.from(hash, 'hex');
  const b = Buffer.from(expectedHash, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function generateRecoveryKey() {
  const parts = [];
  for (let i = 0; i < 4; i++) {
    parts.push(crypto.randomBytes(2).toString('hex').toUpperCase());
  }
  return `SPT-${parts.join('-')}`;
}

export function hashToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

export function createSession(userId, rememberMe = false) {
  const rawToken = crypto.randomBytes(32).toString('base64url');
  const tokenHash = hashToken(rawToken);
  const now = new Date();
  const ttlMs = rememberMe ? 30 * 24 * 60 * 60 * 1000 : 24 * 60 * 60 * 1000;
  const expiresAt = new Date(now.getTime() + ttlMs);

  db.prepare(`
    INSERT INTO sessions (token_hash, user_id, remember_me, created_at, expires_at)
    VALUES (?, ?, ?, ?, ?)
  `).run(tokenHash, userId, rememberMe ? 1 : 0, now.toISOString(), expiresAt.toISOString());

  return { token: rawToken, expiresAt: expiresAt.toISOString() };
}

export function deleteSession(rawToken) {
  if (!rawToken) return;
  db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(rawToken));
}

export function deleteAllSessions() {
  db.prepare('DELETE FROM sessions').run();
}

export function extractBearerToken(req) {
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) {
    return header.slice(7).trim();
  }
  return '';
}

export function requireAuth(req, res, next) {
  const token = extractBearerToken(req);
  if (!token) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  const tokenHash = hashToken(token);
  const session = db.prepare(`
    SELECT s.token_hash, s.expires_at, u.*
    FROM sessions s
    JOIN user_account u ON u.id = s.user_id
    WHERE s.token_hash = ?
  `).get(tokenHash);

  if (!session) {
    return res.status(401).json({ error: 'Invalid or expired session' });
  }
  if (new Date(session.expires_at).getTime() < Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
    return res.status(401).json({ error: 'Session expired' });
  }
  req.user = session;
  req.sessionToken = token;
  next();
}
