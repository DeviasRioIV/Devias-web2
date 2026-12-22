// Which alert (if any) a renewal is due for today.
//
// A renewal is mailed at "milestones", not every day, so the team isn't spammed:
//
//   window     the day it enters its notice window (e.g. 30 days before)
//   d7         7 days before            (only if the window is longer than 7 days)
//   d1         1 day before             (only if the window is longer than 1 day)
//   d0         the day it expires
//   overdue_wN once the day after, then every 7 days while still overdue
//
// `currentMilestone` returns the MOST ADVANCED milestone already reached. The
// caller compares it with what was already sent (per recipient, per expiry
// date): if it was sent, nothing; if not, send it. Because only the latest one
// matters, a day the job missed is caught up on the next run without replaying
// the older ones.
//
// Pure and dependency-free on purpose: scripts/test-alert-milestones.mjs runs it
// directly with Node.

export type MilestoneKind = "window" | "d7" | "d1" | "d0" | "overdue";
export type Milestone = { key: string; kind: MilestoneKind };

export function currentMilestone(daysRemaining: number, noticeDays: number): Milestone | null {
  // Not in its notice window yet (or window is shorter than the days left).
  if (daysRemaining > noticeDays) return null;

  if (daysRemaining < 0) {
    const overdueDays = -daysRemaining; // 1, 2, 3...
    return { key: `overdue_w${Math.floor((overdueDays - 1) / 7)}`, kind: "overdue" };
  }
  if (daysRemaining === 0) return { key: "d0", kind: "d0" };
  if (daysRemaining <= 1 && noticeDays > 1) return { key: "d1", kind: "d1" };
  if (daysRemaining <= 7 && noticeDays > 7) return { key: "d7", kind: "d7" };
  return { key: "window", kind: "window" };
}
