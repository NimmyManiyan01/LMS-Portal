const { test } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const Attempt = require("../src/models/Attempt");
const Answer = require("../src/models/Answer");
const Exam = require("../src/models/Exam");
const PaperSet = require("../src/models/PaperSet");
const Question = require("../src/models/Question");
const FinalResult = require("../src/models/FinalResult");
const AuditLog = require("../src/models/AuditLog");
const { finalizeAttempt } = require("../src/services/finalizeAttempt");
const { processExpiredAttempts } = require("../src/jobs/expirationWorker");
const { calculateAttemptDeadline } = require("../src/services/attemptDeadline");
const attemptRouter = require("../src/routes/attemptRoutes");

const id = () => new mongoose.Types.ObjectId();
function chain(value) {
  return {
    session() { return this; },
    select() { return this; },
    limit() { return this; },
    async lean() { return value; },
    then(resolve, reject) { return Promise.resolve(value).then(resolve, reject); },
  };
}
function fixture(t, { expired = false, legacy = false, examMarks } = {}) {
  const attempt = {
    _id: id(), examId: id(), studentId: id(), paperSetId: id(), assignedQuestionIds: [id()],
    status: legacy ? "AUTO_SUBMITTED" : "IN_PROGRESS",
    expiresAt: new Date(Date.now() + (expired ? -60000 : 60000)),
    save: t.mock.fn(async () => {}),
  };
  const session = { withTransaction: async fn => fn(), endSession: async () => {} };
  t.mock.method(mongoose, "startSession", async () => session);
  t.mock.method(Attempt, "findOne", () => chain(attempt));
  t.mock.method(FinalResult, "findOne", () => chain(null));
  const persistAnswers = t.mock.method(Answer, "bulkWrite", async () => {});
  t.mock.method(Answer, "updateOne", async () => {});
  t.mock.method(Answer, "find", () => chain([{ questionId: attempt.assignedQuestionIds[0], score: 10, totalTestCases: 2 }]));
  t.mock.method(Question, "find", () => chain([{ _id: attempt.assignedQuestionIds[0], questionType: "CODING", marks: 10 }]));
  t.mock.method(Exam, "findById", () => chain({ totalMarks: examMarks }));
  const paper = t.mock.method(PaperSet, "findOne", filter => {
    assert.deepEqual(filter, { _id: attempt.paperSetId, examId: attempt.examId });
    return chain({ totalMarks: 10 });
  });
  const createResult = t.mock.method(FinalResult, "create", async docs => docs);
  return { attempt, persistAnswers, paper, createResult };
}

test("valid manual finish uses the linked paper maximum when exam marks are unset", async t => {
  const { attempt, paper, createResult } = fixture(t);
  const result = await finalizeAttempt({ attemptId: attempt._id, studentId: attempt.studentId });
  assert.equal(result.maximumMarks, 10);
  assert.equal(result.marksScored, 10);
  assert.equal(attempt.status, "SUBMITTED");
  assert.equal(paper.mock.callCount(), 1);
  assert.equal(createResult.mock.calls[0].arguments[0][0].releaseStatus, "PENDING");
});

test("configured exam marks take precedence over paper marks", async t => {
  const { attempt, paper } = fixture(t, { examMarks: 12 });
  const result = await finalizeAttempt({ attemptId: attempt._id, studentId: attempt.studentId });
  assert.equal(result.maximumMarks, 12);
  assert.equal(paper.mock.callCount(), 0);
});

test("expired manual finish rejects without saving answers, attempt, or result", async t => {
  const { attempt, persistAnswers, createResult } = fixture(t, { expired: true });
  await assert.rejects(finalizeAttempt({
    attemptId: attempt._id, studentId: attempt.studentId,
    answers: { [attempt.assignedQuestionIds[0]]: "late" },
  }), { status: 409, message: /deadline/ });
  assert.equal(attempt.save.mock.callCount(), 0);
  assert.equal(persistAnswers.mock.callCount(), 0);
  assert.equal(createResult.mock.callCount(), 0);
});

test("timeout finalizes an expired attempt from saved answers, including legacy expiry records", async t => {
  const { attempt, persistAnswers, createResult } = fixture(t, { expired: true, legacy: true });
  t.mock.method(Attempt, "find", filter => {
    assert.ok(filter.expiresAt.$lte instanceof Date);
    assert.deepEqual(filter.$or[1], { status: "AUTO_SUBMITTED", submissionReason: { $exists: false } });
    return chain([attempt]);
  });
  assert.equal(await processExpiredAttempts(), 1);
  assert.equal(attempt.status, "AUTO_SUBMITTED");
  assert.equal(attempt.submissionReason, "TIMER_EXPIRY");
  assert.equal(attempt.save.mock.callCount(), 1);
  assert.equal(persistAnswers.mock.callCount(), 0);
  const result = createResult.mock.calls[0].arguments[0][0];
  assert.equal(result.reason, "TIMER_EXPIRY");
  assert.equal(result.marksScored, 10);
  assert.equal(result.releaseStatus, "PENDING");
});

test("timeout rejects a live attempt", async t => {
  const { attempt, createResult } = fixture(t);
  await assert.rejects(finalizeAttempt({ attemptId: attempt._id, reason: "TIMER_EXPIRY" }), { status: 409 });
  assert.equal(createResult.mock.callCount(), 0);
});

test("auto-submit on timer expiry with payload answers persists, calculates score, and stores FinalResult", async t => {
  const { attempt, createResult } = fixture(t, { expired: true });
  const qId = attempt.assignedQuestionIds[0];
  const result = await finalizeAttempt({
    attemptId: attempt._id,
    studentId: attempt.studentId,
    reason: "TIMER_EXPIRY",
    answers: { [qId]: "B" },
  });
  assert.equal(result.status, "FINALIZED");
  assert.equal(result.marksScored, 10);
  assert.equal(result.score, 10);
  assert.equal(attempt.status, "AUTO_SUBMITTED");
  assert.equal(attempt.score, 10);
  assert.equal(createResult.mock.callCount(), 1);
  const saved = createResult.mock.calls[0].arguments[0][0];
  assert.equal(saved.reason, "TIMER_EXPIRY");
  assert.equal(saved.marksScored, 10);
  assert.equal(saved.score, 10);
});

test("manual submit on active attempt persists answers, calculates score, and stores FinalResult", async t => {
  const { attempt, createResult } = fixture(t, { expired: false });
  const qId = attempt.assignedQuestionIds[0];
  const result = await finalizeAttempt({
    attemptId: attempt._id,
    studentId: attempt.studentId,
    reason: "MANUAL",
    answers: { [qId]: "B" },
  });
  assert.equal(result.status, "FINALIZED");
  assert.equal(result.marksScored, 10);
  assert.equal(result.score, 10);
  assert.equal(attempt.status, "SUBMITTED");
  assert.equal(attempt.score, 10);
  assert.equal(createResult.mock.callCount(), 1);
  const saved = createResult.mock.calls[0].arguments[0][0];
  assert.equal(saved.reason, "MANUAL");
  assert.equal(saved.marksScored, 10);
  assert.equal(saved.score, 10);
});

function codeHandler() {
  const route = attemptRouter.stack.find(({ route }) => route?.path === "/:attemptId/submit-code" && route.methods.post).route;
  return route.stack.at(-1).handle;
}
function response() {
  return { code: 200, status(code) { this.code = code; return this; }, json(body) { this.body = body; } };
}
test("expired code cannot be submitted or mark the attempt partially finalized", async t => {
  const attempt = { _id: id(), studentId: id(), status: "IN_PROGRESS", expiresAt: new Date(Date.now() - 60000) };
  t.mock.method(Attempt, "findOne", () => chain(attempt));
  const mutate = t.mock.method(Attempt, "updateOne", async () => {});
  const save = t.mock.method(Answer, "findOneAndUpdate", async () => {});
  const res = response();
  await codeHandler()({params:{attemptId:String(attempt._id)},student:{_id:attempt.studentId},body:{}},res);
  assert.equal(res.code, 409);
  assert.equal(mutate.mock.callCount(), 0);
  assert.equal(save.mock.callCount(), 0);
});
test("live code submission evaluates hidden tests but returns only public details", async t => {
  const questionId = id();
  const attempt = { _id: id(), examId: id(), studentId: id(), status: "IN_PROGRESS", expiresAt: new Date(Date.now() + 60000), assignedQuestionIds: [questionId] };
  t.mock.method(Attempt, "findOne", () => chain(attempt));
  t.mock.method(Attempt, "exists", async () => ({ _id: attempt._id }));
  t.mock.method(Exam, "findById", () => chain({ allowedLanguages: ["javascript"] }));
  t.mock.method(Question, "findById", () => chain({ _id: questionId, questionType: "CODING", marks: 10, testCases: [
    { id: "public", input: "1", expectedOutput: "1", isHidden: false },
    { id: "hidden", input: "2", expectedOutput: "2", isHidden: true },
  ] }));
  const prevUrl = process.env.GO_JUDGE_URL;
  process.env.GO_JUDGE_URL = "http://127.0.0.1:5050";
  t.after(() => {
    if (prevUrl === undefined) delete process.env.GO_JUDGE_URL;
    else process.env.GO_JUDGE_URL = prevUrl;
  });
  t.mock.method(global, "fetch", async (_url, init) => {
    const cmd = JSON.parse(init.body).cmd[0];
    const stdin = cmd.files[0]?.content ?? "";
    return new Response(JSON.stringify([{
      status: "Accepted",
      exitStatus: 0,
      time: 5_000_000,
      files: { stdout: `${stdin}\n`, stderr: "" },
    }]), { status: 200, headers: { "Content-Type": "application/json" } });
  });
  const save = t.mock.method(Answer, "findOneAndUpdate", async () => {});
  t.mock.method(AuditLog, "create", async () => {});
  const res = response();
  await codeHandler()({
    params: { attemptId: String(attempt._id) }, student: { _id: attempt.studentId },
    body: { questionId: String(questionId), code: "function solve(input) { return input; }", language: "javascript" }, headers: {},
  }, res);
  assert.equal(res.code, 200);
  assert.equal(res.body.score, 10);
  assert.equal(res.body.evalResult.passCount, 2);
  assert.deepEqual(res.body.evalResult.testResults.map(row => row.testCaseId), ["public"]);
  assert.equal(save.mock.calls[0].arguments[1].testResults.length, 2);
});

test("manual finish after expiry does not return the automatic result as a manual success", async t => {
  const { attempt, createResult } = fixture(t, { expired: true, legacy: true });
  const find = t.mock.method(FinalResult, "findOne", () => chain({ reason: "TIMER_EXPIRY" }));
  await assert.rejects(finalizeAttempt({ attemptId: attempt._id, reason: "MANUAL" }), { status: 409, message: /deadline/ });
  assert.equal(find.mock.callCount(), 0);
  assert.equal(createResult.mock.callCount(), 0);
});

test("calculateAttemptDeadline: 4 PM–5 PM window, 60-min duration, joins 4:30 PM -> 30 minutes remaining", () => {
  const exam = {
    scheduledAt: new Date("2027-01-01T16:00:00.000Z"),
    closesAt: new Date("2027-01-01T17:00:00.000Z"),
    durationMinutes: 60,
  };
  const startedAt = new Date("2027-01-01T16:30:00.000Z");
  const deadline = calculateAttemptDeadline(startedAt, exam, 60);

  assert.equal(deadline.toISOString(), "2027-01-01T17:00:00.000Z");
  assert.equal((deadline.getTime() - startedAt.getTime()) / 60000, 30);
});

test("calculateAttemptDeadline: 4 PM–6 PM window, 60-min duration, joins 4:30 PM -> 60 minutes remaining", () => {
  const exam = {
    scheduledAt: new Date("2027-01-01T16:00:00.000Z"),
    closesAt: new Date("2027-01-01T18:00:00.000Z"),
    durationMinutes: 60,
  };
  const startedAt = new Date("2027-01-01T16:30:00.000Z");
  const deadline = calculateAttemptDeadline(startedAt, exam, 60);

  assert.equal(deadline.toISOString(), "2027-01-01T17:30:00.000Z");
  assert.equal((deadline.getTime() - startedAt.getTime()) / 60000, 60);
});

test("calculateAttemptDeadline: 4 PM–6 PM window, 60-min duration, joins 5:30 PM -> 30 minutes remaining", () => {
  const exam = {
    scheduledAt: new Date("2027-01-01T16:00:00.000Z"),
    closesAt: new Date("2027-01-01T18:00:00.000Z"),
    durationMinutes: 60,
  };
  const startedAt = new Date("2027-01-01T17:30:00.000Z");
  const deadline = calculateAttemptDeadline(startedAt, exam, 60);

  assert.equal(deadline.toISOString(), "2027-01-01T18:00:00.000Z");
  assert.equal((deadline.getTime() - startedAt.getTime()) / 60000, 30);
});

test("student dashboard does not return RESUME_EXAM for an expired IN_PROGRESS attempt", async t => {
  const studentRouter = require("../src/routes/studentRoutes");
  const dashboardRoute = studentRouter.stack.find(
    ({ route }) => route?.path === "/exams" && route.methods.get,
  ).route;
  const handler = dashboardRoute.stack.at(-1).handle;

  const examId = id();
  const studentId = id();
  const exam = {
    _id: examId,
    title: "Coding Round",
    status: "PUBLISHED",
    maxAttempts: 1,
    totalQuestions: 1,
    totalMarks: 10,
    scheduledAt: new Date(Date.now() - 3600 * 1000),
    eligibility: { studentIds: [studentId] },
  };
  t.mock.method(Exam, "find", () => chain([exam]));
  t.mock.method(Attempt, "find", () => ({
    sort() { return this; },
    async lean() {
      return [{
        _id: id(),
        examId,
        studentId,
        status: "IN_PROGRESS",
        startedAt: new Date(Date.now() - 7200 * 1000),
        expiresAt: new Date(Date.now() - 60000),
      }];
    },
  }));
  t.mock.method(FinalResult, "find", () => chain([]));
  t.mock.method(PaperSet, "find", () => chain([{
    _id: id(),
    examId,
    status: "PUBLISHED",
    active: true,
    questionIds: [id()],
    totalMarks: 10,
  }]));

  const res = {
    code: 200,
    headers: {},
    set(k, v) { this.headers[k] = v; },
    status(c) { this.code = c; return this; },
    json(b) { this.body = b; },
  };
  await handler({ student: { _id: studentId, id: studentId, accountStatus: "ACTIVE" } }, res);
  assert.equal(res.code, 200);
  assert.equal(res.body.exams.length, 1);
  assert.notEqual(res.body.exams[0].nextAction, "RESUME_EXAM");
  assert.equal(res.body.exams[0].status, "RESULTS_PENDING");
  assert.equal(res.body.exams[0].activeAttempt, null);
});

test("POST /api/exams/:id/start refuses to create an already-expired attempt", async t => {
  const examRouter = require("../src/routes/examRoutes");
  const startRoute = examRouter.stack.find(
    ({ route }) => route?.path === "/:id/start" && route.methods.post,
  ).route;
  const handler = startRoute.stack.at(-1).handle;

  const examId = id();
  const studentId = id();
  const qId = id();
  const exam = {
    _id: examId,
    title: "Late Coding Exam",
    examinationType: "CODING",
    roundNumber: 2,
    status: "PUBLISHED",
    durationMinutes: 60,
    maxAttempts: 2,
    scheduledAt: new Date(Date.now() - 3 * 3600 * 1000),
    eligibility: { studentIds: [studentId] },
  };
  t.mock.method(Exam, "findById", () => chain(exam));
  t.mock.method(Attempt, "findOne", () => chain(null));
  t.mock.method(Attempt, "countDocuments", async () => 0);
  t.mock.method(PaperSet, "find", () => chain([{
    _id: id(),
    examId,
    status: "PUBLISHED",
    active: true,
    questionIds: [qId],
    totalMarks: 10,
    allocationCount: 0,
  }]));
  t.mock.method(Question, "find", () => chain([{
    _id: qId,
    questionType: "CODING",
    marks: 10,
    testCases: [{ id: "1", input: "1", expectedOutput: "1" }],
  }]));
  const createAttempt = t.mock.method(Attempt, "create", async () => {
    throw new Error("Attempt.create must not be called for an expired window");
  });

  const res = response();
  await handler(
    { params: { id: String(examId) }, student: { _id: studentId, id: studentId, accountStatus: "ACTIVE" } },
    res,
    (err) => { if (err) throw err; },
  );
  assert.equal(res.code, 409);
  assert.match(res.body.error, /access window has ended/i);
  assert.equal(createAttempt.mock.callCount(), 0);
});

test("POST /api/coding/attempts/start refuses to create an already-expired attempt", async t => {
  const codingRouter = require("../src/routes/codingRoutes");
  const startRoute = codingRouter.stack.find(
    ({ route }) => route?.path === "/attempts/start" && route.methods.post,
  ).route;
  const handler = startRoute.stack.at(-1).handle;

  const examId = id();
  const studentId = id();
  t.mock.method(Exam, "findById", () => chain({
    _id: examId,
    durationMinutes: 60,
    scheduledAt: new Date(Date.now() - 3 * 3600 * 1000),
  }));
  t.mock.method(Attempt, "findOne", () => chain(null));
  const createAttempt = t.mock.method(Attempt, "create", async () => {
    throw new Error("Attempt.create must not be called for an expired window");
  });

  const res = response();
  await handler(
    { body: { examId: String(examId) }, student: { _id: studentId, id: studentId, accountStatus: "ACTIVE" } },
    res,
  );
  assert.equal(res.code, 409);
  assert.match(res.body.error, /access window has ended/i);
  assert.equal(createAttempt.mock.callCount(), 0);
});
