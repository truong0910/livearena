import { randomBytes } from 'node:crypto';
import {
  DEFAULT_SETTINGS,
  RuleSet,
  Settings,
  findGame,
  type LeaderboardRow,
  type LiveEvent,
  type TopEntry,
} from '@livearena/shared';
import type { DB } from './db';

const EVENT_LOG_MAX_ROWS = 50_000;
const EVENT_LOG_MAX_AGE_MS = 7 * 24 * 3600 * 1000;

export type TokenKind = 'overlayToken' | 'adminToken';

/** Lớp truy cập SQLite. Mọi câu lệnh đều dùng tham số (không nối chuỗi SQL). */
export class Store {
  constructor(private readonly db: DB) {}

  private getKey(key: string): string | undefined {
    const row = this.db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as
      { value: string } | undefined;
    return row?.value;
  }

  private setKey(key: string, value: string): void {
    this.db
      .prepare(
        'INSERT INTO settings(key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
      )
      .run(key, value);
  }

  getToken(kind: TokenKind): string {
    const existing = this.getKey(kind);
    if (existing) return existing;
    return this.rotateToken(kind);
  }

  rotateToken(kind: TokenKind): string {
    const token = randomBytes(18).toString('base64url');
    this.setKey(kind, token);
    return token;
  }

  getSettings(): Settings {
    const raw = this.getKey('settings');
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = Settings.safeParse({ ...DEFAULT_SETTINGS, ...JSON.parse(raw) });
    return parsed.success ? parsed.data : DEFAULT_SETTINGS;
  }

  saveSettings(s: Settings): void {
    this.setKey('settings', JSON.stringify(s));
  }

  getRules(game: string): RuleSet {
    const row = this.db.prepare('SELECT json FROM rules WHERE game = ?').get(game) as
      { json: string } | undefined;
    if (row) {
      const parsed = RuleSet.safeParse(JSON.parse(row.json));
      if (parsed.success) return parsed.data;
    }
    return findGame(game)?.defaultRules ?? [];
  }

  saveRules(game: string, rules: RuleSet): void {
    this.db
      .prepare(
        'INSERT INTO rules(game, json, updated_at) VALUES (?, ?, ?) ON CONFLICT(game) DO UPDATE SET json = excluded.json, updated_at = excluded.updated_at',
      )
      .run(game, JSON.stringify(rules), Date.now());
  }

  resetRules(game: string): RuleSet {
    this.db.prepare('DELETE FROM rules WHERE game = ?').run(game);
    return this.getRules(game);
  }

  /** Phiên hiện tại (chưa kết thúc); tạo mới nếu chưa có. */
  currentSession(): number {
    const row = this.db
      .prepare('SELECT id FROM sessions WHERE ended_at IS NULL ORDER BY id DESC LIMIT 1')
      .get() as { id: number } | undefined;
    return row?.id ?? this.startSession(null);
  }

  startSession(username: string | null): number {
    const now = Date.now();
    this.db.prepare('UPDATE sessions SET ended_at = ? WHERE ended_at IS NULL').run(now);
    return Number(
      this.db.prepare('INSERT INTO sessions(username, started_at) VALUES (?, ?)').run(username, now)
        .lastInsertRowid,
    );
  }

  recordStats(sessionId: number, e: LiveEvent): void {
    if (e.type !== 'chat' && e.type !== 'like' && e.type !== 'gift') return;
    const comments = e.type === 'chat' ? 1 : 0;
    const likes = e.type === 'like' ? e.count : 0;
    const diamonds = e.type === 'gift' ? Math.round(e.diamonds) : 0;
    this.db
      .prepare(
        `INSERT INTO user_stats(session_id, user_id, unique_id, nickname, avatar_url, comments, likes, diamonds)
         VALUES (@sessionId, @userId, @uniqueId, @nickname, @avatarUrl, @comments, @likes, @diamonds)
         ON CONFLICT(session_id, user_id) DO UPDATE SET
           unique_id = excluded.unique_id, nickname = excluded.nickname,
           avatar_url = COALESCE(excluded.avatar_url, avatar_url),
           comments = comments + excluded.comments, likes = likes + excluded.likes,
           diamonds = diamonds + excluded.diamonds`,
      )
      .run({
        sessionId,
        userId: e.user.id,
        uniqueId: e.user.uniqueId,
        nickname: e.user.nickname,
        avatarUrl: e.user.avatarUrl ?? null,
        comments,
        likes,
        diamonds,
      });
  }

  leaderboard(scope: 'session' | 'total', sessionId: number, limit = 50): LeaderboardRow[] {
    const where = scope === 'session' ? 'WHERE session_id = ?' : '';
    const params = scope === 'session' ? [sessionId, limit] : [limit];
    return this.db
      .prepare(
        `SELECT user_id AS userId, MAX(unique_id) AS uniqueId, MAX(nickname) AS nickname, MAX(avatar_url) AS avatarUrl,
                SUM(comments) AS comments, SUM(likes) AS likes, SUM(diamonds) AS diamonds
         FROM user_stats ${where}
         GROUP BY user_id ORDER BY diamonds DESC, likes DESC, comments DESC LIMIT ?`,
      )
      .all(...params) as LeaderboardRow[];
  }

  topGifters(sessionId: number, n = 3): TopEntry[] {
    return this.leaderboard('session', sessionId, n)
      .filter((r) => r.diamonds > 0)
      .map((r) => ({
        user: {
          id: r.userId,
          uniqueId: r.uniqueId,
          nickname: r.nickname,
          ...(r.avatarUrl ? { avatarUrl: r.avatarUrl } : {}),
        },
        diamonds: r.diamonds,
      }));
  }

  logEvent(sessionId: number, e: LiveEvent): void {
    this.db
      .prepare('INSERT INTO event_log(ts, session_id, type, source, json) VALUES (?, ?, ?, ?, ?)')
      .run(e.ts, sessionId, e.type, e.source, JSON.stringify(e));
  }

  /** Xóa log cũ hơn 7 ngày và giữ tối đa 50k dòng. */
  pruneEventLog(now = Date.now()): void {
    this.db.prepare('DELETE FROM event_log WHERE ts < ?').run(now - EVENT_LOG_MAX_AGE_MS);
    this.db
      .prepare(
        'DELETE FROM event_log WHERE id <= (SELECT id FROM event_log ORDER BY id DESC LIMIT 1 OFFSET ?)',
      )
      .run(EVENT_LOG_MAX_ROWS);
  }
}
