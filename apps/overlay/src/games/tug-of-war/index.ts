import { Container, Graphics, Text, type Application, type Ticker } from 'pixi.js';
import { findGame, type GameAction, type RoomSnapshot, type Team } from '@livearena/shared';
import type { Game, GameContext } from '../../types';
import { Celebration, backdrop, clip, label } from '../common';

const COLORS: Record<Team, { main: number; css: string; name: string }> = {
  red: { main: 0xff4d5e, css: '#ff4d5e', name: 'ĐỎ' },
  blue: { main: 0x3d9bff, css: '#3d9bff', name: 'XANH' },
};
const TEAMS = ['red', 'blue'] as const;
const ROPE_Y = 860;
const SPAN = 380; // nút dây lệch tối đa ±SPAN px khi một đội sắp thắng
const PULLERS = 5;

interface Member {
  nickname: string;
  team: Team;
  score: number;
}

/** Kéo Co Đỏ – Xanh: chênh lệch điểm hai đội kéo nút dây sang trái (Đỏ) hoặc phải (Xanh). */
export class TugOfWarGame implements Game {
  readonly id = 'tug-of-war';
  private app!: Application;
  private ctx!: GameContext;
  private readonly target = findGame('tug-of-war')?.round?.target ?? 600;
  private scores = { red: 0, blue: 0 };
  private readonly members = new Map<string, Member>();
  private knotX = 0;
  private readonly knot = new Graphics();
  private readonly pullers: Record<Team, Container[]> = { red: [], blue: [] };
  private readonly lean = { red: 0, blue: 0 };
  private readonly scoreText = {} as Record<Team, Text>;
  private readonly countText = {} as Record<Team, Text>;
  private readonly topText = {} as Record<Team, Text>;
  private readonly popups: { t: Text; life: number }[] = [];
  private celebration!: Celebration;
  private listTimer = 0;
  private wins = 0;

  private readonly tick = (t: Ticker) => this.update(t.deltaMS);

  async init(app: Application, ctx: GameContext): Promise<void> {
    this.app = app;
    this.ctx = ctx;
    const w = ctx.width;
    this.knotX = w / 2;
    if (ctx.params.get('transparent') !== '1') backdrop(app, w, ctx.height, 0x1b1236, 0x0d0a1c);
    const title = label('KÉO CO ĐỎ – XANH', 72);
    title.anchor.set(0.5, 0);
    title.position.set(w / 2, 60);
    const tip = label('Bình luận 1 = Đỏ  ·  2 = Xanh  ·  Thả tim để kéo', 36, '#ffe066');
    tip.anchor.set(0.5, 0);
    tip.position.set(w / 2, 160);
    const rope = new Graphics()
      .rect(40, ROPE_Y - 7, w - 80, 14)
      .fill(0xc9a36b)
      .rect(w / 2 - 2, ROPE_Y - 120, 4, 240)
      .fill({ color: 0xffffff, alpha: 0.5 })
      .rect(w / 2 - SPAN - 3, ROPE_Y - 90, 6, 180)
      .fill(COLORS.red.main)
      .rect(w / 2 + SPAN - 3, ROPE_Y - 90, 6, 180)
      .fill(COLORS.blue.main);
    app.stage.addChild(title, tip, rope);

    TEAMS.forEach((team, i) => {
      const x = i === 0 ? 60 : w / 2 + 20;
      const panel = new Graphics()
        .roundRect(x, 250, w / 2 - 80, 250, 28)
        .fill({ color: COLORS[team].main, alpha: 0.18 })
        .stroke({ color: COLORS[team].main, width: 4 });
      const name = label(`ĐỘI ${COLORS[team].name}`, 44, COLORS[team].css);
      name.position.set(x + 30, 270);
      this.scoreText[team] = label('0', 110);
      this.scoreText[team].position.set(x + 30, 320);
      this.countText[team] = label('0 thành viên', 30, '#d8d2ee');
      this.countText[team].position.set(x + 30, 450);
      this.topText[team] = label('', 30, '#ffffff', { lineHeight: 44 });
      this.topText[team].position.set(x + 20, 1080);
      app.stage.addChild(panel, name, this.scoreText[team], this.countText[team], this.topText[team]);
      for (let k = 0; k < PULLERS; k++) {
        const p = this.makePuller(COLORS[team].main);
        p.scale.x = team === 'red' ? -1 : 1;
        p.y = ROPE_Y;
        this.pullers[team].push(p);
        app.stage.addChild(p);
      }
    });
    this.knot.circle(0, 0, 34).fill(0xffe066).stroke({ color: 0x120a24, width: 6 });
    this.knot.position.set(w / 2, ROPE_Y);
    this.celebration = new Celebration(app, w, 640);
    app.stage.addChild(this.knot, this.celebration.root);
    app.ticker.add(this.tick);
  }

  /** Người kéo dây: thân + đầu vẽ bằng Graphics, ngả người về phía đội mình. */
  private makePuller(color: number): Container {
    const c = new Container();
    c.addChild(
      new Graphics()
        .roundRect(-10, 30, 22, 90, 10)
        .fill(0x2a2140)
        .roundRect(-20, -60, 46, 100, 18)
        .fill(color)
        .circle(4, -90, 30)
        .fill(0xf3c9a5)
        .roundRect(-6, -40, 60, 14, 7)
        .fill(0xf3c9a5),
    );
    return c;
  }

  applySnapshot(s: RoomSnapshot): void {
    this.members.clear();
    for (const p of s.players) {
      if (p.team) this.members.set(p.user.id, { nickname: p.user.nickname, team: p.team, score: p.score });
    }
    this.scores = { ...s.teamScores };
    this.refresh();
  }

  handle(a: GameAction): void {
    if (a.type === 'joinTeam') {
      const m = this.members.get(a.user.id);
      this.members.set(a.user.id, { nickname: a.user.nickname, team: a.team, score: m?.score ?? 0 });
      this.refresh();
    } else if (a.type === 'score') {
      this.scores = { ...a.teamScores };
      if (a.team) {
        this.members.set(a.user.id, { nickname: a.user.nickname, team: a.team, score: a.total });
        this.lean[a.team] = 1;
        this.popup(a.team, a.points);
      }
      this.refresh();
    } else if (a.type === 'roundWin' && a.team) {
      this.wins++;
      for (const m of this.members.values()) m.score = 0;
      this.scores = { red: 0, blue: 0 };
      this.celebration.show(`ĐỘI ${COLORS[a.team].name} THẮNG!`, 'Vòng mới bắt đầu', COLORS[a.team].css);
      this.ctx.sound?.boom();
      this.refresh();
    }
  }

  private popup(team: Team, points: number): void {
    let item = this.popups.find((p) => p.life <= 0);
    if (!item) {
      if (this.popups.length >= 14) return;
      item = { t: label('', 44), life: 0 };
      item.t.anchor.set(0.5);
      this.app.stage.addChild(item.t);
      this.popups.push(item);
    }
    item.t.text = `+${points}`;
    item.t.style.fill = COLORS[team].css;
    item.t.position.set(
      this.ctx.width / 2 + (team === 'red' ? -1 : 1) * (200 + Math.random() * 200),
      ROPE_Y - 160,
    );
    item.life = 900;
    item.t.visible = true;
  }

  private refresh(): void {
    for (const team of TEAMS) {
      this.scoreText[team].text = this.scores[team].toLocaleString('vi-VN');
      let n = 0;
      for (const m of this.members.values()) if (m.team === team) n++;
      this.countText[team].text = `${n} thành viên`;
    }
  }

  private update(dt: number): void {
    const diff = this.scores.blue - this.scores.red; // Đỏ dẫn → nút lệch sang trái
    const targetX = this.ctx.width / 2 + Math.max(-1, Math.min(1, diff / this.target)) * SPAN;
    this.knotX += (targetX - this.knotX) * Math.min(1, dt / 200);
    this.knot.x = this.knotX;
    const now = performance.now();
    for (const team of TEAMS) {
      const dir = team === 'red' ? -1 : 1;
      this.lean[team] = Math.max(0, this.lean[team] - dt / 400);
      this.pullers[team].forEach((p, k) => {
        p.rotation = dir * (0.25 + 0.2 * this.lean[team] + 0.03 * Math.sin(now / 120 + k));
        // Giữ người kéo trong khung dù nút dây lệch hẳn về một phía.
        p.x = Math.max(70, Math.min(this.ctx.width - 70, this.knotX + dir * (120 + k * 66)));
      });
    }
    for (const p of this.popups) {
      if (p.life <= 0) continue;
      p.life -= dt;
      p.t.y -= dt * 0.12;
      p.t.alpha = Math.max(0, p.life / 900);
      if (p.life <= 0) p.t.visible = false;
    }
    this.listTimer -= dt;
    if (this.listTimer <= 0) {
      this.listTimer = 500; // vẽ lại danh sách tối đa 2 lần/giây (mỗi lần đổi chữ là một lần tải texture)
      for (const team of TEAMS) {
        const top = [...this.members.values()]
          .filter((m) => m.team === team && m.score > 0)
          .sort((a, b) => b.score - a.score)
          .slice(0, 5)
          .map((m, i) => `${i + 1}. ${clip(m.nickname, 14)}  ${m.score.toLocaleString('vi-VN')}`)
          .join('\n');
        const text = top ? `Lực sĩ đội ${COLORS[team].name}\n${top}` : '';
        if (this.topText[team].text !== text) this.topText[team].text = text;
      }
    }
    this.celebration.update(dt);
  }

  destroy(): void {
    this.app.ticker.remove(this.tick);
    this.app.stage.removeChildren().forEach((c) => c.destroy({ children: true }));
  }

  debugState(): Record<string, unknown> {
    return { red: this.scores.red, blue: this.scores.blue, members: this.members.size, wins: this.wins };
  }
}
