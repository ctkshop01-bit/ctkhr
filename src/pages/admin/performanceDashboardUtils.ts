import type { AppDb } from "@/types/domain";

export function buildPerformanceDashboardRows(db: AppDb, month: string) {
  const activeEmployeeIds = new Set(db.users.filter(user => user.role === "employee" && user.status === "active").map(user => user.id));
  return db.performanceMonthlySummaries
    .filter(summary => summary.month === month && activeEmployeeIds.has(summary.userId))
    .map(summary => {
      const user = db.users.find(item => item.id === summary.userId)!;
      const events = db.performanceEvents.filter(item => item.userId === user.id && item.month === month && !item.isReverted);
      const warnings = db.performanceWarnings.filter(item => item.userId === user.id && item.month === month && !item.resolved);
      const fullAttendanceBonus = events.filter(item => item.eventType === "full_attendance_bonus").reduce((sum, item) => sum + item.scoreDelta, 0);
      const taskCompletionBonus = events.filter(item => item.eventType === "task_all_completed").reduce((sum, item) => sum + item.scoreDelta, 0);
      const unfinishedTaskPenalty = events.filter(item => item.category === "task" && item.scoreDelta < 0).reduce((sum, item) => sum + item.scoreDelta, 0);
      const warningPenalty = summary.warningPenaltyScore;
      const explained = summary.baseScore + fullAttendanceBonus + taskCompletionBonus + unfinishedTaskPenalty + warningPenalty;
      const otherAdjustment = summary.finalScore - explained;
      const attentionReasons = [
        ...warnings.map(item => item.warningType),
        ...(summary.finalScore < 80 ? ["low_score"] : []),
      ];
      return { user, summary, fullAttendanceBonus, taskCompletionBonus, unfinishedTaskPenalty, warningPenalty, otherAdjustment, attentionReasons };
    });
}
