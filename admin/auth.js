'use strict';
/* Passwords, sessions and invite links. Passwords are kept only as scrypt hashes; session and invite tokens only as SHA-256 hashes,
   so a copy of the database gives nobody a way in. */
const crypto = require('crypto');
const SCRYPT = { N: 16384, r: 8, p: 1, len: 64 };
const scrypt = (pw, salt, o) => new Promise((res, rej) => crypto.scrypt(pw, salt, o.len, { N: o.N, r: o.r, p: o.p, maxmem: 64 * 1024 * 1024 }, (e, k) => e ? rej(e) : res(k)));
async function hashPassword(pw) {
  const salt = crypto.randomBytes(16), k = await scrypt(String(pw), salt, SCRYPT);
  return ['scrypt', SCRYPT.N, SCRYPT.r, SCRYPT.p, salt.toString('base64'), k.toString('base64')].join('$');
}
async function checkPassword(pw, stored) {
  try {
    const [alg, N, r, p, salt, hash] = String(stored || '').split('$'); if (alg !== 'scrypt') return false;
    const want = Buffer.from(hash, 'base64'), got = await scrypt(String(pw), Buffer.from(salt, 'base64'), { N: +N, r: +r, p: +p, len: want.length });
    return got.length === want.length && crypto.timingSafeEqual(got, want);
  } catch (e) { return false; }
}
const newToken = () => crypto.randomBytes(32).toString('base64url');
const tokenId = t => crypto.createHash('sha256').update(String(t)).digest('hex');
// a password people can live with, but not "123"
function passwordProblem(pw) {
  pw = String(pw || '');
  if (pw.length < 10) return 'Use at least 10 characters.';
  if (pw.length > 200) return 'That password is too long.';
  if (/^(.)\1+$/.test(pw) || /^(0123456789|1234567890|password\d*|qwerty\w*)$/i.test(pw)) return 'That password is too easy to guess.';
  return null;
}
// failed sign-ins: at most 8 per 15 minutes per address and per email
class Limiter {
  constructor(max = 8, windowMs = 15 * 60 * 1000) { this.max = max; this.w = windowMs; this.m = new Map(); }
  hit(key) { const now = Date.now(), a = (this.m.get(key) || []).filter(t => now - t < this.w); a.push(now); this.m.set(key, a); if (this.m.size > 10000) this.m.clear(); return a.length; }
  blocked(key) { const now = Date.now(); return (this.m.get(key) || []).filter(t => now - t < this.w).length >= this.max; }
  clear(key) { this.m.delete(key); }
}
const ROLES = ['admin', 'editor', 'writer'];
const CAN = {
  'article.write': ['admin', 'editor', 'writer'], 'article.publish': ['admin', 'editor'], 'article.delete': ['admin'],
  'course.edit': ['admin', 'editor'], 'course.delete': ['admin'], 'project.review': ['admin', 'editor'],
  'team.manage': ['admin'], 'settings': ['admin'], 'students.view': ['admin'], 'messages.view': ['admin'],
};
const can = (role, what) => (CAN[what] || []).includes(role);
module.exports = { hashPassword, checkPassword, newToken, tokenId, passwordProblem, Limiter, ROLES, CAN, can };
