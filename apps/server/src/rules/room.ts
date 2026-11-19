import type {
  Badge,
  GameAction,
  GameManifest,
  LiveUser,
  OverlayConfig,
  RoomSnapshot,
  Team,
  TeamScores,
  TopEntry,
} from '@livearena/shared';

interface Player {
  user: LiveUser;
  badges: Set<Badge>;
  lastActive: number;
  team?: Team;
  score: number;
}

/**
 * Trạng thái game phía server (nguồn sự thật cho snapshot).
 * apply() nhận action từ Rules Engine và trả về các action thực sự gửi tới overlay.
 */
export class RoomState {
  /** Map giữ thứ tự chèn; mỗi lần hoạt động sẽ chuyển user xuống cuối → phần tử đầu là ít hoạt động nhất. */
  private players = new Map<string, Player>();
  private energy = 0;
  private boomUntil = 0;
  private top: TopEntry[] = [];
  private teamScores: TeamScores = { red: 0, blue: 0 };

  constructor(
    readonly game: string,
    private config: OverlayConfig,
    private readonly round?: GameManifest['round'],
  ) {}

  setConfig(config: OverlayConfig): GameAction[] {
    this.config = config;
    const out: GameAction[] = [];
    while (this.players.size > config.maxPlayers) out.push(this.evictOldest());
    return out;
  }

  private evictOldest(): GameAction {
    const [id] = this.players.keys();
    this.players.delete(id!);
    return { type: 'leaveFloor', userId: id! };
  }

  /** Đưa user lên sàn hoặc làm mới thời gian hoạt động. */
  private touch(user: LiveUser, now: number, out: GameAction[]): Player {
    const existing = this.players.get(user.id);
    if (existing) {
      this.players.delete(user.id);
      existing.user = user;
      existing.lastActive = now;
      this.players.set(user.id, existing);
      return existing;
    }
    if (this.players.size >= this.config.maxPlayers) out.push(this.evictOldest());
    const p: Player = { user, badges: new Set(), lastActive: now, score: 0 };
    this.players.set(user.id, p);
    out.push({ type: 'joinFloor', user });
    return p;
  }

  apply(action: GameAction, now: number): GameAction[] {
    const out: GameAction[] = [];
    switch (action.type) {
      case 'joinFloor': {
        const isNew = !this.players.has(action.user.id);
        this.touch(action.user, now, out);
        if (!isNew) out.push(action); // overlay dùng để reset hiệu ứng mờ dần
        return out;
      }
      case 'dance':
      case 'firework':
      case 'spotlight':
        this.touch(action.user, now, out);
        out.push(action);
        return out;
      case 'badge': {
        const p = this.touch(action.user, now, out);
        if (!p.badges.has(action.badge)) {
          p.badges.add(action.badge);
          out.push(action);
        }
        return out;
      }
      case 'joinTeam': {
        const p = this.touch(action.user, now, out);
        if (p.team !== action.team) {
          p.team = action.team;
          out.push(action);
        }
        return out;
      }
      case 'addScore':
        return this.addScore(action.user, action.points, now, out);
      case 'addEnergy':
        if (this.boomUntil > now || action.amount <= 0) return out;
        this.energy = Math.min(this.config.energyMax, this.energy + action.amount);
        out.push({ type: 'energy', value: this.energy, max: this.config.energyMax });
        if (this.energy >= this.config.energyMax) {
          this.boomUntil = now + this.config.boomSeconds * 1000;
          out.push({ type: 'boom', seconds: this.config.boomSeconds });
        }
        return out;
      case 'top':
        this.top = action.entries;
        out.push(action);
        return out;
      case 'leaveFloor':
        if (this.players.delete(action.userId)) out.push(action);
        return out;
      default:
        out.push(action);
        return out;
    }
  }

  /** Đội ít người hơn (để xếp người chưa chọn đội, giữ hai bên cân bằng). */
  private smallerTeam(): Team {
    let red = 0;
    let blue = 0;
    for (const p of this.players.values()) {
      if (p.team === 'red') red++;
      else if (p.team === 'blue') blue++;
    }
    return red <= blue ? 'red' : 'blue';
  }

  private addScore(user: LiveUser, points: number, now: number, out: GameAction[]): GameAction[] {
    const p = this.touch(user, now, out);
    if (this.round?.mode === 'team' && !p.team) {
      p.team = this.smallerTeam();
      out.push({ type: 'joinTeam', user, team: p.team });
    }
    p.score += points;
    if (p.team) this.teamScores[p.team] += points;
    out.push({
      type: 'score',
      user,
      points,
      total: p.score,
      ...(p.team ? { team: p.team } : {}),
      teamScores: { ...this.teamScores },
    });
    const r = this.round;
    if (!r) return out;
    if (r.mode === 'team') {
      const diff = this.teamScores.red - this.teamScores.blue;
      if (Math.abs(diff) >= r.target) {
        out.push({ type: 'roundWin', team: diff > 0 ? 'red' : 'blue' });
        this.resetScores();
      }
    } else if (p.score >= r.target) {
      out.push({ type: 'roundWin', user: p.user });
      this.resetScores();
    }
    return out;
  }

  /** Về 0 cho vòng mới; người chơi và đội của họ được giữ nguyên. */
  private resetScores(): void {
    this.teamScores = { red: 0, blue: 0 };
    for (const p of this.players.values()) p.score = 0;
  }

  /** Gọi định kỳ: kết thúc BÙNG NỔ và cho người không hoạt động rời sàn. */
  tick(now: number): GameAction[] {
    const out: GameAction[] = [];
    if (this.boomUntil && now >= this.boomUntil) {
      this.boomUntil = 0;
      this.energy = 0;
      out.push({ type: 'energy', value: 0, max: this.config.energyMax });
    }
    const cutoff = now - this.config.idleTimeoutSec * 1000;
    for (const [id, p] of this.players) {
      if (p.lastActive >= cutoff) break; // thứ tự theo lastActive tăng dần
      this.players.delete(id);
      out.push({ type: 'leaveFloor', userId: id });
    }
    return out;
  }

  resetTop(): GameAction {
    this.top = [];
    return { type: 'top', entries: [] };
  }

  snapshot(): RoomSnapshot {
    return {
      game: this.game,
      players: [...this.players.values()].map((p) => ({
        user: p.user,
        badges: [...p.badges],
        lastActive: p.lastActive,
        score: p.score,
        ...(p.team ? { team: p.team } : {}),
      })),
      energy: { value: this.energy, max: this.config.energyMax },
      top: this.top,
      boomUntil: this.boomUntil,
      teamScores: { ...this.teamScores },
    };
  }

  get playerCount(): number {
    return this.players.size;
  }
}
