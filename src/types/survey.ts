export type ReportStatus =
  | "PENDING"
  | "IN_PROGRESS"
  | "SURVEY_DONE"
  | "COMPLETED"
  | "ON_HOLD";

export type CustomFieldType =
  | "TEXT"
  | "NUMBER"
  | "CURRENCY"
  | "DATE"
  | "DROPDOWN"
  | "CHECKBOX";

export interface UserProfile {
  id: string;
  email: string;
  username: string;
  fullName: string;
  roleTitle: string;
  clearanceLevel: number;
  phone?: string | null;
  avatarUrl?: string | null;
  isActive?: boolean;
  isProfileComplete?: boolean;
  googleEmail?: string | null;
  gmailConnected?: boolean;
  notifyOverdueEmail: boolean;
  notifyUpcomingEmail: boolean;
  notifyMentionsEmail: boolean;
  notifyInAppPopups: boolean;
}

export interface CalendarNoteRecord {
  id: string;
  date: string;
  title: string;
  content: string | null;
  color: string;
  createdByUserId: string;
  createdAt: string;
  updatedAt: string;
  createdBy?: {
    id: string;
    fullName: string;
    username: string;
    clearanceLevel: number;
  };
}

export interface UserSummary {
  id: string;
  email: string;
  username: string;
  fullName: string;
  roleTitle: string;
  clearanceLevel: number;
  avatarUrl?: string | null;
  isActive?: boolean;
  phone?: string | null;
}

export interface UserPermissions {
  canCreateReport: boolean;
  canSoftDeleteReport: boolean;
  canHardDeleteReport: boolean;
  canRestoreReport: boolean;
  canDeleteNote: boolean;
  canManageCustomFields: boolean;
  canDeleteCustomFields: boolean;
  canManageUsers: boolean;
  canConfigureSettings: boolean;
  canTriggerBackup: boolean;
  canRestoreBackup: boolean;
  canImportExcel: boolean;
}

export interface TaskChecklistItem {
  id: string;
  reportId: number;
  title: string;
  completed: boolean;
  dueDate: string | null;
  sortOrder: number;
  completedAt: string | null;
}

export interface ReportNote {
  id: string;
  reportId: number;
  authorId: string;
  content: string;
  isPinnedAlert: boolean;
  mentionedUserIds: string[];
  createdAt: string;
  author: {
    id: string;
    fullName: string;
    username: string;
    roleTitle: string;
    clearanceLevel: number;
  };
}

export interface ReportReminder {
  id: string;
  reportId: number;
  userId: string;
  title: string;
  dueAt: string;
  isCompleted: boolean;
  isDismissed: boolean;
  report?: {
    id: number;
    reportRefNumber: string;
    vehicleNo: string;
    insuredName?: string;
    garageName: string;
  };
  user?: {
    id: string;
    fullName: string;
    username: string;
  };
}

export interface AuditLogEntry {
  id: string;
  reportId: number | null;
  actorId: string | null;
  actorName: string;
  action: string;
  summary: string;
  reason?: string | null;
  createdAt: string;
  report?: {
    id: number;
    reportRefNumber: string;
    vehicleNo: string;
  } | null;
}

export interface SurveyReportRecord {
  id: number;
  reportRefNumber: string;
  vehicleNo: string;
  insuredName: string;
  insuredPhoneNo: string | null;
  dateOfAssignment: string;
  makeOfVehicle: string;
  garageName: string;
  claimNumber: string | null;
  insuranceCompany: string;
  dateOfSurvey: string | null;
  statusOfReport: ReportStatus;
  tat: number;
  tatOverride: number | null;
  surveyFees: number;
  reportSubmitDate: string | null;
  additionalInfo: string | null;
  isUrgentFlag: boolean;
  customFields: Record<string, unknown>;
  assignedToUserId: string | null;
  assignedToUser: {
    id: string;
    fullName: string;
    username: string;
    roleTitle: string;
    clearanceLevel: number;
  } | null;
  checklists: TaskChecklistItem[];
  slaSeverity?: "OK" | "WARNING" | "BREACH";
  deletedAt?: string | null;
  deleteReason?: string | null;
  _count?: {
    notes: number;
    reminders: number;
  };
  notes?: ReportNote[];
  reminders?: ReportReminder[];
  auditLogs?: AuditLogEntry[];
}

export interface CustomFieldDefinition {
  id: string;
  key: string;
  label: string;
  fieldType: CustomFieldType;
  options: string[];
  isRequired: boolean;
  showInGrid: boolean;
  sortOrder: number;
}

export interface AppNotification {
  id: string;
  userId: string;
  reportId: number | null;
  type: "REMINDER_DUE" | "MENTION" | "TASK_ASSIGNED" | "SLA_OVERDUE" | "SYSTEM";
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
  report?: {
    id: number;
    reportRefNumber: string;
    vehicleNo: string;
    garageName: string;
  } | null;
}

export interface BackupRecord {
  id: string;
  filename: string;
  format: string;
  triggerType: string;
  recordCount: number;
  fileSizeBytes: number;
  createdAt: string;
  createdBy?: {
    id: string;
    fullName: string;
    email: string;
  } | null;
}

export interface AnalyticsData {
  kpis: {
    totalReports: number;
    mtdCount: number;
    ytdCount: number;
    completedCount: number;
    pendingCount: number;
    completionRate: number;
    avgTat: number;
    billedFees: number;
    pendingFees: number;
    slaWarningCount: number;
    slaBreachCount: number;
  };
  byInsurer: Array<{ name: string; surveys: number; fees: number }>;
  byGarage: Array<{ name: string; surveys: number; fees: number }>;
  monthlyTrend: Array<{ month: string; assigned: number; completed: number }>;
  workload: Array<{
    userId: string;
    fullName: string;
    roleTitle: string;
    totalAssigned: number;
    pending: number;
    completed: number;
    avgTat: number;
    feesTotal: number;
  }>;
}
