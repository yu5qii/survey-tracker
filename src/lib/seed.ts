import { subDays, addDays } from "date-fns";
import { ensureDatabaseReady, prisma } from "./prisma";
import { calculateTatDays } from "./tat";
import { formatIdentifier, formatTitleCase } from "./textFormat";

const globalForSeed = globalThis as unknown as {
  __seedPromise?: Promise<{ seeded: boolean; reports?: number; message: string }>;
};

export async function seedDatabase(options?: { force?: boolean }) {
  if (!options?.force && globalForSeed.__seedPromise) {
    return globalForSeed.__seedPromise;
  }

  const run = async () => {
    await ensureDatabaseReady();

    // Never seed premade/mock user accounts.
    // Only seed sample survey reports, custom fields, and SLA settings if the tracker is empty.
    const existingReports = await prisma.surveyReport.count();
    if (existingReports > 0 && !options?.force) {
      return { seeded: false, message: "Database already contains survey reports." };
    }

    if (options?.force) {
      await prisma.emailLog.deleteMany();
      await prisma.notification.deleteMany();
      await prisma.auditLog.deleteMany();
      await prisma.reminder.deleteMany();
      await prisma.note.deleteMany();
      await prisma.calendarNote.deleteMany();
      await prisma.taskChecklistItem.deleteMany();
      await prisma.surveyReport.deleteMany();
      await prisma.customFieldDefinition.deleteMany();
      await prisma.backupRecord.deleteMany();
      await prisma.systemSetting.deleteMany();
      // Remove any legacy premade demo users when force-resetting
      await prisma.user.deleteMany({
        where: {
          email: {
            in: [
              "admin@surveyops.in",
              "manager@surveyops.in",
              "rahul@surveyops.in",
              "ananya@surveyops.in",
              "entry@surveyops.in",
            ],
          },
        },
      });
    }

    await prisma.systemSetting.upsert({
      where: { key: "sla_thresholds" },
      update: {},
      create: { key: "sla_thresholds", value: { amberDays: 7, redDays: 15 } },
    });
    await prisma.systemSetting.upsert({
      where: { key: "backup_schedule" },
      update: {},
      create: {
        key: "backup_schedule",
        value: { enabled: true, cron: "0 2 * * *", retentionCount: 30 },
      },
    });
    await prisma.systemSetting.upsert({
      where: { key: "email_digest_schedule" },
      update: {},
      create: {
        key: "email_digest_schedule",
        value: { enabled: true, cron: "0 8 * * *" },
      },
    });

    const existingCustomFields = await prisma.customFieldDefinition.count();
    if (existingCustomFields === 0) {
      await prisma.customFieldDefinition.createMany({
        data: [
          {
            key: "estimate_amount",
            label: "Repair Estimate",
            fieldType: "CURRENCY",
            options: [],
            isRequired: false,
            showInGrid: true,
            sortOrder: 1,
          },
          {
            key: "policy_type",
            label: "Policy Cover",
            fieldType: "DROPDOWN",
            options: ["Zero Dep", "Comprehensive", "Third Party", "Bumper-to-Bumper"],
            isRequired: false,
            showInGrid: true,
            sortOrder: 2,
          },
          {
            key: "spot_survey_done",
            label: "Spot Photos Verified",
            fieldType: "CHECKBOX",
            options: [],
            isRequired: false,
            showInGrid: true,
            sortOrder: 3,
          },
          {
            key: "workshop_advisor",
            label: "Service Advisor",
            fieldType: "TEXT",
            options: [],
            isRequired: false,
            showInGrid: false,
            sortOrder: 4,
          },
        ],
      });
    }

    const now = new Date();
    const sampleReports = [
      {
        reportRefNumber: "NIC19-631",
        vehicleNo: "DL1CR6529",
        insuredName: "Ashutosh Kumar",
        insuredPhoneNo: "9810456712",
        dateOfAssignment: subDays(now, 29),
        makeOfVehicle: "Maruti Wagon R",
        garageName: "Rana Motors",
        claimNumber: "NIC-CLM-88412",
        insuranceCompany: "NIC",
        dateOfSurvey: subDays(now, 26),
        statusOfReport: "IN_PROGRESS" as const,
        surveyFees: 4850,
        reportSubmitDate: null,
        additionalInfo: "Awaiting Supplementary Rear Bumper Bill & GST Invoice From Rana Motors",
        isUrgentFlag: true,
        customFields: {
          estimate_amount: 42500,
          policy_type: "Zero Dep",
          spot_survey_done: true,
          workshop_advisor: "Manoj Rana",
        },
      },
      {
        reportRefNumber: "UII26-104",
        vehicleNo: "DL3CAF8812",
        insuredName: "Vikram Malhotra",
        insuredPhoneNo: "9811229901",
        dateOfAssignment: subDays(now, 19),
        makeOfVehicle: "Hyundai Creta",
        garageName: "Elroy Hyundai",
        claimNumber: "CLM-9041",
        insuranceCompany: "UIIC",
        dateOfSurvey: subDays(now, 17),
        statusOfReport: "SURVEY_DONE" as const,
        surveyFees: 6200,
        reportSubmitDate: null,
        additionalInfo: "Re-Inspection Photos Uploaded Waiting Final Invoice Sign-Off",
        isUrgentFlag: true,
        customFields: {
          estimate_amount: 118000,
          policy_type: "Bumper-to-Bumper",
          spot_survey_done: true,
          workshop_advisor: "Rakesh Gupta",
        },
      },
      {
        reportRefNumber: "NIA26-219",
        vehicleNo: "HR26DK4501",
        insuredName: "Priya Sharma",
        insuredPhoneNo: "9910034811",
        dateOfAssignment: subDays(now, 24),
        makeOfVehicle: "Honda City ZX",
        garageName: "Capital Honda",
        claimNumber: "NIA-2026-44109",
        insuranceCompany: "NIACL",
        dateOfSurvey: subDays(now, 22),
        statusOfReport: "COMPLETED" as const,
        surveyFees: 5500,
        reportSubmitDate: subDays(now, 16),
        additionalInfo: "Bill Submitted & NEFT Approved",
        isUrgentFlag: false,
        customFields: {
          estimate_amount: 76400,
          policy_type: "Zero Dep",
          spot_survey_done: true,
          workshop_advisor: "Amit Chauhan",
        },
      },
      {
        reportRefNumber: "OIC26-088",
        vehicleNo: "UP16BT9920",
        insuredName: "Rajesh Verma",
        insuredPhoneNo: "9899412300",
        dateOfAssignment: subDays(now, 6),
        makeOfVehicle: "Tata Nexon EV",
        garageName: "Sagar Motors",
        claimNumber: "OIC-EV-11290",
        insuranceCompany: "OIC",
        dateOfSurvey: addDays(now, 1),
        statusOfReport: "PENDING" as const,
        surveyFees: 7400,
        reportSubmitDate: null,
        additionalInfo: "Battery Tray Inspection Scheduled With OEM Technician",
        isUrgentFlag: false,
        customFields: {
          estimate_amount: 185000,
          policy_type: "Comprehensive",
          spot_survey_done: false,
          workshop_advisor: "Nitin Tiwari",
        },
      },
      {
        reportRefNumber: "TATA26-342",
        vehicleNo: "DL8CAU1145",
        insuredName: "Mohd Khalid Qureshi",
        insuredPhoneNo: "9811776521",
        dateOfAssignment: subDays(now, 21),
        makeOfVehicle: "Kia Seltos",
        garageName: "Frontier Kia",
        claimNumber: "MOT09812344",
        insuranceCompany: "TATA AIG",
        dateOfSurvey: subDays(now, 18),
        statusOfReport: "IN_PROGRESS" as const,
        surveyFees: 5800,
        reportSubmitDate: null,
        additionalInfo: "Front Fender & Headlamp Assembly Approval in Progress",
        isUrgentFlag: false,
        customFields: {
          estimate_amount: 64000,
          policy_type: "Zero Dep",
          spot_survey_done: true,
          workshop_advisor: "Harpreet Singh",
        },
      },
      {
        reportRefNumber: "IFFCO26-517",
        vehicleNo: "HR51BL7732",
        insuredName: "Mohit Bansal",
        insuredPhoneNo: "9871123490",
        dateOfAssignment: subDays(now, 31),
        makeOfVehicle: "Mahindra XUV700",
        garageName: "Koncept Mahindra",
        claimNumber: "C23002600981",
        insuranceCompany: "IFFCO TOKIO",
        dateOfSurvey: subDays(now, 28),
        statusOfReport: "ON_HOLD" as const,
        surveyFees: 8200,
        reportSubmitDate: null,
        additionalInfo: "HOLD: Driving License Verification Pending From RTO Portal",
        isUrgentFlag: true,
        customFields: {
          estimate_amount: 215000,
          policy_type: "Comprehensive",
          spot_survey_done: true,
          workshop_advisor: "Sandeep Yadav",
        },
      },
      {
        reportRefNumber: "NIC26-702",
        vehicleNo: "DL4CNC5510",
        insuredName: "Ritu Agarwal",
        insuredPhoneNo: "9810998812",
        dateOfAssignment: subDays(now, 9),
        makeOfVehicle: "Maruti Swift VXI",
        garageName: "Competent Automobiles",
        claimNumber: "NIC-2026-7712",
        insuranceCompany: "NIC",
        dateOfSurvey: subDays(now, 7),
        statusOfReport: "COMPLETED" as const,
        surveyFees: 3900,
        reportSubmitDate: subDays(now, 3),
        additionalInfo: "Discharged Cleanly Within 6 Days",
        isUrgentFlag: false,
        customFields: {
          estimate_amount: 28900,
          policy_type: "Zero Dep",
          spot_survey_done: true,
          workshop_advisor: "Deepak Kumar",
        },
      },
      {
        reportRefNumber: "BAJAJ26-118",
        vehicleNo: "DL10SA3389",
        insuredName: "Karanveer Singh",
        insuredPhoneNo: "9818234561",
        dateOfAssignment: subDays(now, 2),
        makeOfVehicle: "Toyota Innova Hycross",
        garageName: "Galaxy Toyota",
        claimNumber: "OC-26-1102-1801",
        insuranceCompany: "Bajaj Allianz",
        dateOfSurvey: addDays(now, 1),
        statusOfReport: "PENDING" as const,
        surveyFees: 7900,
        reportSubmitDate: null,
        additionalInfo: "Cashless Request Opened Schedule Morning Inspection",
        isUrgentFlag: false,
        customFields: {
          estimate_amount: 142000,
          policy_type: "Bumper-to-Bumper",
          spot_survey_done: false,
          workshop_advisor: "Pankaj Arora",
        },
      },
    ];

    for (const r of sampleReports) {
      const tat = calculateTatDays({
        dateOfAssignment: r.dateOfAssignment,
        reportSubmitDate: r.reportSubmitDate,
      });
      await prisma.surveyReport.create({
        data: {
          reportRefNumber: formatIdentifier(r.reportRefNumber),
          vehicleNo: formatIdentifier(r.vehicleNo),
          insuredName: formatTitleCase(r.insuredName),
          insuredPhoneNo: r.insuredPhoneNo,
          dateOfAssignment: r.dateOfAssignment,
          makeOfVehicle: formatTitleCase(r.makeOfVehicle),
          garageName: formatTitleCase(r.garageName),
          claimNumber: r.claimNumber ? formatIdentifier(r.claimNumber) : null,
          insuranceCompany: formatTitleCase(r.insuranceCompany),
          dateOfSurvey: r.dateOfSurvey,
          statusOfReport: r.statusOfReport,
          tat,
          surveyFees: r.surveyFees,
          reportSubmitDate: r.reportSubmitDate,
          additionalInfo: formatTitleCase(r.additionalInfo),
          isUrgentFlag: r.isUrgentFlag,
          customFields: r.customFields as never,
          assignedToUserId: null,
          checklists: {
            create: [
              {
                title: "Photos Uploaded",
                completed: r.statusOfReport !== "PENDING",
                sortOrder: 1,
                dueDate: addDays(r.dateOfAssignment, 2),
                completedAt:
                  r.statusOfReport !== "PENDING" ? addDays(r.dateOfAssignment, 1) : null,
              },
              {
                title: "Estimate Received",
                completed: ["SURVEY_DONE", "COMPLETED"].includes(r.statusOfReport),
                sortOrder: 2,
                dueDate: addDays(r.dateOfAssignment, 4),
                completedAt: ["SURVEY_DONE", "COMPLETED"].includes(r.statusOfReport)
                  ? addDays(r.dateOfAssignment, 3)
                  : null,
              },
              {
                title: "Final Report Drafted",
                completed: r.statusOfReport === "COMPLETED",
                sortOrder: 3,
                dueDate: addDays(r.dateOfAssignment, 7),
                completedAt: r.statusOfReport === "COMPLETED" ? r.reportSubmitDate : null,
              },
            ],
          },
        },
      });
    }

    return {
      seeded: true,
      reports: sampleReports.length,
      message: "Seeded sample survey reports, custom fields, and SLA settings (no premade user profiles).",
    };
  };

  if (options?.force) {
    return run();
  }

  globalForSeed.__seedPromise = run().catch((err) => {
    globalForSeed.__seedPromise = undefined;
    throw err;
  });
  return globalForSeed.__seedPromise;
}
