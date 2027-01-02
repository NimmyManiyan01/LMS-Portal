const router = require("express").Router();
const Exam = require("../models/Exam");
const Attempt = require("../models/Attempt");
const FinalResult = require("../models/FinalResult");
const PaperSet = require("../models/PaperSet");
const Question = require("../models/Question");
const { authenticate } = require("../middleware/auth");

function isEligible(exam, student) {
  if (!student || student.accountStatus !== "ACTIVE") return false;
  const rules = exam.eligibility || {};

  const hasAssignedStudents = Array.isArray(rules.studentIds) && rules.studentIds.length > 0;
  if (!hasAssignedStudents) {
    return false;
  }

  const studentDbId = String(student._id || student.id || "");
  const studentCode = String(student.studentId || "");
  const isAssigned = rules.studentIds.some((id) => {
    const sId = String(id);
    return sId === studentDbId || sId === studentCode;
  });

  if (!isAssigned) return false;

  const college =
    !rules.colleges?.length || rules.colleges.includes(student.college);
  const branch =
    !rules.branches?.length || rules.branches.includes(student.branch);
  const year =
    !rules.passOutYears?.length ||
    rules.passOutYears.includes(student.passOutYear);

  return college && branch && year;
}

async function dashboard(req, res) {
  if (!req.student) {
    return res.status(403).json({ error: "Student account required" });
  }
  const now = new Date();
  const exams = await Exam.find({
    status: {
      $in: ["SCHEDULED", "PUBLISHED", "LIVE", "ACTIVE", "CLOSED", "COMPLETED"],
    },
  }).lean();
  const studentId = req.student._id || req.student.id;
  const attempts = await Attempt.find({
    studentId,
  })
    .sort({ createdAt: -1 })
    .lean();
  const releasedResults = await FinalResult.find({
    studentId,
    releaseStatus: "RELEASED",
  })
    .select("examId attemptId releaseStatus")
    .lean();
  const releasedExamIds = new Set(
    releasedResults.map((result) => String(result.examId)),
  );
  const visible = (
    await Promise.all(
      exams
        .filter((exam) => isEligible(exam, req.student))
        .map(async (exam) => {
          const sets = await PaperSet.find({
            examId: exam._id,
            status: "PUBLISHED",
            active: { $ne: false },
          }).lean();
          const expected =
            exam.totalQuestions ||
            sets[0]?.blueprint?.totalQuestions ||
            sets[0]?.questionIds?.length ||
            0;
          const maximumMarks =
            exam.totalMarks ||
            sets[0]?.blueprint?.maximumMarks ||
            sets[0]?.totalMarks ||
            0;
          const validSets = sets.filter((set) => {
            const qCount =
              set.questionIds?.length || set.blueprint?.totalQuestions || 0;
            const marks = set.totalMarks ?? set.blueprint?.maximumMarks ?? 0;
            return (
              qCount > 0 &&
              (!exam.totalQuestions || qCount === exam.totalQuestions) &&
              (!exam.totalMarks || marks === exam.totalMarks)
            );
          });
          if (!validSets.length) return null;
          const selectedSet = validSets[0];
          const mine = attempts.filter(
            (attempt) => String(attempt.examId) === String(exam._id),
          );
          const active = mine.find(
            (attempt) =>
              attempt.status === "IN_PROGRESS" &&
              (!attempt.expiresAt || new Date(attempt.expiresAt) > now),
          );
          const expiredActive = mine.find(
            (attempt) =>
              attempt.status === "IN_PROGRESS" &&
              attempt.expiresAt &&
              new Date(attempt.expiresAt) <= now,
          );
          const submitted = mine.find((attempt) =>
            ["SUBMITTED", "AUTO_SUBMITTED"].includes(attempt.status),
          );
          const attemptsExhausted = mine.length >= (exam.maxAttempts || 1);
          let status = "UPCOMING";
          let nextAction = "VIEW_INSTRUCTIONS";
          if (active) {
            status = "IN_PROGRESS";
            nextAction = "RESUME_EXAM";
          } else if (
            submitted &&
            (exam.resultsPublishedAt || releasedExamIds.has(String(exam._id)))
          ) {
            status = "RESULTS_RELEASED";
            nextAction = "VIEW_MARKS";
          } else if (submitted) {
            status = "RESULTS_PENDING";
            nextAction = "WAIT_FOR_RESULTS";
          } else if (expiredActive && attemptsExhausted) {
            status = "RESULTS_PENDING";
            nextAction = "WAIT_FOR_RESULTS";
          } else if (attemptsExhausted) {
            status = "SUBMITTED";
            nextAction = "VIEW_SUBMISSION";
          } else if (exam.closesAt && new Date(exam.closesAt) <= now) {
            status = "EXPIRED";
            nextAction = "CLOSED";
          } else if (exam.status === "CLOSED" || exam.status === "COMPLETED") {
            status = "CLOSED";
            nextAction = "CLOSED";
          } else if (exam.scheduledAt && new Date(exam.scheduledAt) > now) {
            status = "UPCOMING";
            nextAction = "VIEW_INSTRUCTIONS";
          } else if (
            exam.status === "ACTIVE" ||
            exam.status === "LIVE" ||
            (exam.scheduledAt && new Date(exam.scheduledAt) <= now)
          ) {
            status = "AVAILABLE";
            nextAction = "VIEW_INSTRUCTIONS";
          } else {
            status = "UPCOMING";
            nextAction = "VIEW_INSTRUCTIONS";
          }
          return {
            ...exam,
            id: exam._id,
            totalQuestions:
              selectedSet.questionIds?.length ||
              selectedSet.blueprint?.totalQuestions ||
              expected,
            totalMarks:
              selectedSet.totalMarks ??
              selectedSet.blueprint?.maximumMarks ??
              maximumMarks,
            status,
            nextAction,
            attemptsUsed: mine.length,
            maxAttempts: exam.maxAttempts || 1,
            activeAttempt: active
              ? {
                  attemptId: String(active._id),
                  startedAt: active.startedAt,
                  deadline: active.expiresAt,
                }
              : null,
          };
        }),
    )
  ).filter(Boolean);
  const counts = {
    available: visible.filter((e) => e.status === "AVAILABLE").length,
    upcoming: visible.filter((e) => e.status === "UPCOMING").length,
    inProgress: visible.filter((e) => e.status === "IN_PROGRESS").length,
    completed: visible.filter((e) =>
      [
        "SUBMITTED",
        "RESULTS_PENDING",
        "RESULTS_RELEASED",
        "EXPIRED",
        "CLOSED",
      ].includes(e.status),
    ).length,
    resultsPending: visible.filter((e) => e.status === "RESULTS_PENDING")
      .length,
  };
  res.set("Cache-Control", "no-store");
  res.json({
    student: {
      fullName: req.student.fullName,
      studentId: req.student.studentId,
    },
    summary: counts,
    exams: visible,
  });
}

router.get("/dashboard", authenticate, dashboard);
router.get("/exams", authenticate, dashboard);
router.get("/exams/:examId", authenticate, async (req, res) => {
  if (!req.student) {
    return res.status(403).json({ error: "Student account required" });
  }
  const exam = await Exam.findById(req.params.examId).lean();
  if (!exam || !isEligible(exam, req.student))
    return res.status(404).json({ error: "Exam not found" });
  const studentId = req.student._id || req.student.id;
  const attempts = await Attempt.find({
    examId: exam._id,
    studentId,
  })
    .sort({ createdAt: -1 })
    .lean();
  res.json({
    exam,
    attempts,
    canStart:
      attempts.length < (exam.maxAttempts || 1) &&
      !attempts.some(
        (a) =>
          a.status === "IN_PROGRESS" &&
          (!a.expiresAt || new Date(a.expiresAt) > new Date()),
      ),
  });
});

router.isEligible = isEligible;
module.exports = router;
