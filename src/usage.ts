// SPDX-License-Identifier: MIT
// Copyright (C) 2026 shiftbloom studio and contributors
// Daily counters for the allowances, in one Durable Object. It only ever sees a kind and a daily keyed
// hash of the connection (see ipHash in index.ts), never a file, a file name or an IP address.

import { DurableObject } from "cloudflare:workers";
import type { Env } from "./types.ts";

const DAY = 86400 * 1000;
export const dayOf = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const today = () => dayOf(Date.now());
// Shortly after midnight UTC, so no counter outlives its day by more than an hour.
const nextCleanup = () => (Math.floor(Date.now() / DAY) + 1) * DAY + 3600 * 1000;

export class Usage extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.storage.sql.exec("CREATE TABLE IF NOT EXISTS usage (day TEXT NOT NULL, subject TEXT NOT NULL, units INTEGER NOT NULL, PRIMARY KEY (day, subject)) WITHOUT ROWID");
  }

  /** Counts one for the subject on that day and returns the day's total. */
  async add(subject: string, day = today()): Promise<number> {
    const { units } = this.ctx.storage.sql.exec<{ units: number }>(
      "INSERT INTO usage (day, subject, units) VALUES (?, ?, 1) ON CONFLICT(day, subject) DO UPDATE SET units = units + 1 RETURNING units", day, subject).one();
    if ((await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm(nextCleanup());
    return units;
  }

  /** Today's totals of the subjects, in their order. */
  async read(subjects: string[]): Promise<number[]> {
    const day = today();
    return subjects.map((s) => this.ctx.storage.sql.exec<{ units: number }>("SELECT units FROM usage WHERE day = ? AND subject = ?", day, s).toArray()[0]?.units ?? 0);
  }

  // Runs once a day while there is something to delete.
  async alarm() {
    this.ctx.storage.sql.exec("DELETE FROM usage WHERE day < ?", today());
    if (this.ctx.storage.sql.exec("SELECT 1 FROM usage LIMIT 1").toArray().length) await this.ctx.storage.setAlarm(nextCleanup());
  }
}
