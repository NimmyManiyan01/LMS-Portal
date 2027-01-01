const { test } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const { createGoJudgeAdapter } = require("../src/services/goJudgeAdapter");
const {
  evaluateCode,
  CompilerValidationError,
  LANGUAGE_VERSIONS,
} = require("../src/services/codeCompilerService");
const { studentEvaluation } = require("../src/services/studentEvaluation");
const Attempt = require("../src/models/Attempt");
const Answer = require("../src/models/Answer");
const Exam = require("../src/models/Exam");
const Question = require("../src/models/Question");
const attemptRouter = require("../src/routes/attemptRoutes");

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function makeMockAdapter(handler) {
  const calls = [];
  const adapter = createGoJudgeAdapter({
    baseUrl: "http://127.0.0.1:5050",
    authToken: "test-token-not-a-secret",
    timeoutMs: 5000,
    maxConcurrency: 2,
    maxQueue: 4,
    fetchImpl: async (url, init) => {
      const entry = {
        url: String(url),
        method: init?.method || "GET",
        headers: init?.headers || {},
        body: init?.body ? JSON.parse(init.body) : undefined,
      };
      calls.push(entry);
      return handler(entry, calls);
    },
  });
  return { adapter, calls };
}

for (const lang of [
  { id: "python", code: "def solve(x):\n    return x.strip()", compiled: false, artifact: null, expectedVersion: "Python 3.13.5" },
  { id: "javascript", code: "function solve(x) { return x.trim(); }", compiled: false, artifact: null, expectedVersion: "Node.js v26.15.1" },
  { id: "c", code: "#include <stdio.h>\nint main(){return 0;}", compiled: true, artifact: "main", expectedVersion: "GCC 14.2.0 (C11)" },
  { id: "cpp", code: "#include <iostream>\nint main(){return 0;}", compiled: true, artifact: "main", expectedVersion: "GCC 14.2.0 (C++17)" },
  { id: "java", code: "public class Main { public static void main(String[] a){} }", compiled: true, artifact: "app.jar", expectedVersion: "OpenJDK 21.0.13.1" },
  { id: "typescript", code: "function solve(x: string): string { return x.trim(); }", compiled: true, artifact: "main.js", expectedVersion: "TypeScript 5.9.3 (Node.js v26.15.1)" },
]) {
  test(`[mocked go-judge] ${lang.id}: executes against test cases with auth header`, async () => {
    let runCount = 0;
    const { adapter, calls } = makeMockAdapter(async (entry) => {
      if (entry.method === "DELETE") return new Response(null, { status: 204 });
      const cmd = entry.body.cmd[0];
      if (lang.compiled && cmd.copyOutCached?.length) {
        return jsonResponse([{
          status: "Accepted",
          exitStatus: 0,
          time: 10_000_000,
          files: { stdout: "", stderr: "" },
          fileIds: { [lang.artifact]: `cached_${lang.id}` },
        }]);
      }
      runCount += 1;
      const stdin = cmd.files[0]?.content ?? "";
      return jsonResponse([{
        status: "Accepted",
        exitStatus: 0,
        time: 5_000_000,
        files: { stdout: `${stdin}\n`, stderr: "" },
      }]);
    });

    const result = await evaluateCode({
      code: lang.code,
      language: lang.id,
      adapter,
      testCases: [
        { id: "pub1", input: "hello", expectedOutput: "hello", isHidden: false },
        { id: "hid1", input: "secret", expectedOutput: "secret", isHidden: true },
      ],
    });

    // Wait a tick for async artifact cleanup
    await new Promise((r) => setTimeout(r, 20));

    assert.equal(LANGUAGE_VERSIONS[lang.id], lang.expectedVersion);
    assert.equal(result.passed, true);
    assert.equal(result.passCount, 2);
    assert.equal(result.totalTestCases, 2);
    assert.equal(result.scoreRatio, 1);
    assert.equal(runCount, 2);

    const postCalls = calls.filter((c) => c.method === "POST");
    assert.equal(postCalls.length, lang.compiled ? 3 : 2, "compiled languages must compile once and run once per test case");
    for (const c of postCalls) {
      assert.equal(c.headers.Authorization, "Bearer test-token-not-a-secret");
    }

    if (lang.compiled) {
      const delCalls = calls.filter((c) => c.method === "DELETE");
      assert.equal(delCalls.length, 1);
      assert.ok(delCalls[0].url.endsWith(`/file/cached_${lang.id}`));
    }

    // Hidden test confidentiality check
    const studentView = studentEvaluation(result);
    assert.equal(studentView.passCount, 2);
    assert.deepEqual(studentView.testResults.map((t) => t.testCaseId), ["pub1"]);
  });
}

test("[mocked go-judge] compilation error maps to COMPILATION_ERROR without running tests", async () => {
  const { adapter, calls } = makeMockAdapter(async () =>
    jsonResponse([{
      status: "Nonzero Exit Status",
      exitStatus: 1,
      time: 8_000_000,
      files: { stdout: "", stderr: "main.c:1:10: fatal error: missing.h" },
      fileError: [{ name: "main", type: "CopyOutOpen" }],
    }]),
  );

  const result = await evaluateCode({
    code: "#include <missing.h>\nint main(){}",
    language: "c",
    adapter,
    testCases: [
      { id: "t1", input: "1", expectedOutput: "1", isHidden: false },
      { id: "t2", input: "2", expectedOutput: "2", isHidden: true },
    ],
  });

  assert.equal(calls.filter((c) => c.method === "POST").length, 1);
  assert.equal(result.passed, false);
  assert.equal(result.passCount, 0);
  assert.equal(result.scoreRatio, 0);
  assert.match(result.compilationError, /missing\.h/);
  assert.ok(result.testResults.every((t) => t.status === "COMPILATION_ERROR"));
});

test("[mocked go-judge] maps runtime error, timeout, memory limit, and output limit", async () => {
  const cases = [
    { goStatus: "Nonzero Exit Status", exitStatus: 1, expected: "RUNTIME_ERROR" },
    { goStatus: "Time Limit Exceeded", exitStatus: 0, expected: "TIME_LIMIT_EXCEEDED" },
    { goStatus: "Memory Limit Exceeded", exitStatus: 0, expected: "MEMORY_LIMIT_EXCEEDED" },
    { goStatus: "Output Limit Exceeded", exitStatus: 0, expected: "OUTPUT_LIMIT_EXCEEDED" },
  ];

  for (const tc of cases) {
    const { adapter } = makeMockAdapter(async () =>
      jsonResponse([{
        status: tc.goStatus,
        exitStatus: tc.exitStatus,
        time: 2_000_000_000,
        files: { stdout: "", stderr: tc.goStatus },
      }]),
    );
    const result = await evaluateCode({
      code: "print('hi')",
      language: "python",
      adapter,
      testCases: [{ id: "1", input: "", expectedOutput: "hi" }],
    });
    assert.equal(result.passed, false);
    assert.equal(result.testResults[0].status, tc.expected);
  }
});

test("[mocked go-judge] rejects unsupported language with CompilerValidationError (no JS fallback)", async () => {
  const { adapter, calls } = makeMockAdapter(async () => jsonResponse([]));
  await assert.rejects(
    evaluateCode({
      code: "fn main() {}",
      language: "rust",
      adapter,
      testCases: [{ id: "1", input: "", expectedOutput: "" }],
    }),
    (err) => err instanceof CompilerValidationError && err.statusCode === 400 && /Unsupported language/i.test(err.message),
  );
  assert.equal(calls.length, 0);
});

test("[mocked go-judge] unavailable runner returns systemError with null scoreRatio", async () => {
  const { adapter } = makeMockAdapter(async () => {
    throw new TypeError("fetch failed");
  });

  const result = await evaluateCode({
    code: "function solve(x) { return x; }",
    language: "javascript",
    adapter,
    testCases: [{ id: "1", input: "a", expectedOutput: "a" }],
  });

  assert.equal(result.runnerUnavailable, true);
  assert.equal(result.systemError, true);
  assert.equal(result.scoreRatio, null);
  assert.equal(result.testResults[0].status, "SYSTEM_ERROR");
});

test("[mocked go-judge] submit-code returns 503 and does not corrupt Answer when runner is unavailable", async (t) => {
  const route = attemptRouter.stack.find(
    ({ route }) => route?.path === "/:attemptId/submit-code" && route.methods.post,
  ).route;
  const handler = route.stack.at(-1).handle;

  const qId = new mongoose.Types.ObjectId();
  const attempt = {
    _id: new mongoose.Types.ObjectId(),
    examId: new mongoose.Types.ObjectId(),
    studentId: new mongoose.Types.ObjectId(),
    status: "IN_PROGRESS",
    expiresAt: new Date(Date.now() + 60_000),
    assignedQuestionIds: [qId],
  };

  const chain = (val) => ({
    select() { return this; },
    async lean() { return val; },
  });
  t.mock.method(Attempt, "findOne", () => chain(attempt));
  t.mock.method(Exam, "findById", () => chain({ allowedLanguages: ["javascript"] }));
  t.mock.method(Question, "findById", () => chain({
    _id: qId,
    questionType: "CODING",
    marks: 10,
    testCases: [{ id: "1", input: "1", expectedOutput: "1", isHidden: false }],
  }));
  const saveAnswer = t.mock.method(Answer, "findOneAndUpdate", async () => {
    throw new Error("Answer must not be overwritten on runner failure");
  });

  const prevUrl = process.env.GO_JUDGE_URL;
  delete process.env.GO_JUDGE_URL;
  try {
    const res = {
      code: 200,
      status(c) { this.code = c; return this; },
      json(b) { this.body = b; },
    };
    await handler(
      {
        params: { attemptId: String(attempt._id) },
        student: { _id: attempt.studentId },
        body: { questionId: String(qId), code: "function solve(x){return x;}", language: "javascript" },
      },
      res,
    );
    assert.equal(res.code, 503);
    assert.equal(res.body.retryable, true);
    assert.equal(saveAnswer.mock.callCount(), 0);
  } finally {
    if (prevUrl !== undefined) process.env.GO_JUDGE_URL = prevUrl;
  }
});
