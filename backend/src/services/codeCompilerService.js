const Exam = require("../models/Exam");
const { defaultAdapter, GoJudgeError, withTimeout } = require("./goJudgeAdapter");
const {
  resolveLanguage,
  isLanguageAllowed,
  listSupportedLanguages,
  resolveEffectiveAllowedLanguages,
} = require("./languageRegistry");

const DEFAULT_TIMEOUT_SECONDS = 2;
const DEFAULT_MEMORY_LIMIT_MB = 256;

class CompilerValidationError extends Error {
  constructor(message, statusCode = 400) {
    super(message);
    this.name = "CompilerValidationError";
    this.statusCode = statusCode;
  }
}

function parsePositiveInt(value, fallback) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function getRequestLimits() {
  return {
    maxSourceBytes: parsePositiveInt(process.env.GO_JUDGE_MAX_SOURCE_BYTES, 65536),
    maxStdinBytes: parsePositiveInt(process.env.GO_JUDGE_MAX_STDIN_BYTES, 1048576),
    maxTestCases: parsePositiveInt(process.env.GO_JUDGE_MAX_TEST_CASES, 50),
  };
}

const LANGUAGE_VERSIONS = Object.fromEntries(
  listSupportedLanguages().map((id) => [id, resolveLanguage(id).version]),
);

function normalizeOutput(output) {
  if (output === null || output === undefined) return "";
  return String(output).replace(/\r\n/g, "\n").trim();
}

function extractFilesText(result, name) {
  const value = result?.files?.[name];
  return typeof value === "string" ? value : "";
}

const RUNNER_FAILURE = "Code execution service is temporarily unavailable. Please try again.";
const GRADABLE_STATUSES = new Set([
  "Accepted", "Nonzero Exit Status", "Signalled",
  "Time Limit Exceeded", "Memory Limit Exceeded", "Output Limit Exceeded",
]);

// Each plan sends exactly one command. Never grade a partial or ambiguous reply.
async function runOne(adapter, deadline, command, artifact) {
  let batch;
  try {
    batch = await withTimeout(deadline - performance.now(), signal => adapter.run([command], { signal }));
    if (performance.now() >= deadline) throw new GoJudgeError(RUNNER_FAILURE);
  } catch {
    // Includes transport failures while streaming the response body.
    throw new GoJudgeError(RUNNER_FAILURE);
  }
  const result = Array.isArray(batch) && batch.length === 1 ? batch[0] : null;
  if (!result || !GRADABLE_STATUSES.has(result.status) ||
      !Number.isSafeInteger(result.exitStatus) || result.exitStatus < 0 ||
      (result.error != null && typeof result.error !== "string") ||
      [result.time, result.runTime].some(v => v !== undefined && (!Number.isFinite(v) || v < 0)) ||
      (result.files !== undefined && (!result.files || Array.isArray(result.files) ||
        typeof result.files !== "object" || Object.values(result.files).some(v => typeof v !== "string"))) ||
      (result.fileError !== undefined && !Array.isArray(result.fileError))) {
    throw new GoJudgeError(RUNNER_FAILURE);
  }

  const { status, exitStatus, files, fileIds, fileError } = result;
  if (status === "Accepted") {
    const id = fileIds?.[artifact];
    const missingOutput = artifact
      ? typeof id !== "string" || !id.trim()
      : typeof files?.stdout !== "string";
    if (exitStatus !== 0 || result.error || fileError?.length || missingOutput) {
      throw new GoJudgeError(RUNNER_FAILURE);
    }
  } else {
    // A failed compilation may itself leave no executable to copy out.
    const unexpectedFileError = fileError?.some(entry => {
      if (artifact && entry?.name === artifact && entry.type === "CopyOutOpen") return false;
      return !(status === "Output Limit Exceeded" && entry?.type === "CollectSizeExceeded" &&
        ["stdout", "stderr"].includes(entry.name));
    });
    if (unexpectedFileError ||
        (exitStatus === 0 && (status === "Nonzero Exit Status" || status === "Signalled"))) {
      throw new GoJudgeError(RUNNER_FAILURE);
    }
  }
  return result;
}

function mapRunResult(res, expectedOutput, languageVersion) {
  const stdout = extractFilesText(res, "stdout");
  const stderr = extractFilesText(res, "stderr");
  const actualOutput = normalizeOutput(stdout);
  const executionTimeMs = Math.round((res?.time || res?.runTime || 0) / 1e6);
  const goStatus = res?.status || "Internal Error";

  if (goStatus === "Accepted" && res?.exitStatus === 0) {
    const passed = actualOutput === expectedOutput;
    return {
      passed,
      status: passed ? "ACCEPTED" : "WRONG_ANSWER",
      actualOutput,
      executionTimeMs,
      error: stderr.trim() ? normalizeOutput(stderr) : null,
      languageVersion,
    };
  }

  if (goStatus === "Time Limit Exceeded") {
    return {
      passed: false,
      status: "TIME_LIMIT_EXCEEDED",
      actualOutput,
      executionTimeMs,
      error: normalizeOutput(stderr) || "Time Limit Exceeded",
      languageVersion,
    };
  }

  if (goStatus === "Memory Limit Exceeded") {
    return {
      passed: false,
      status: "MEMORY_LIMIT_EXCEEDED",
      actualOutput,
      executionTimeMs,
      error: normalizeOutput(stderr) || "Memory Limit Exceeded",
      languageVersion,
    };
  }

  if (goStatus === "Output Limit Exceeded") {
    return {
      passed: false,
      status: "OUTPUT_LIMIT_EXCEEDED",
      actualOutput,
      executionTimeMs,
      error: normalizeOutput(stderr) || "Output Limit Exceeded",
      languageVersion,
    };
  }

  if (goStatus === "Nonzero Exit Status" || goStatus === "Signalled") {
    const detail =
      normalizeOutput(stderr) ||
      res?.error ||
      (goStatus === "Signalled"
        ? `Process terminated with signal ${res?.exitStatus ?? "unknown"}`
        : `Process exited with status ${res?.exitStatus ?? 1}`);
    return {
      passed: false,
      status: "RUNTIME_ERROR",
      actualOutput,
      executionTimeMs,
      error: detail,
      languageVersion,
    };
  }

  throw new GoJudgeError(RUNNER_FAILURE);
}

function buildUniformFailureResults(testCases, { status, error, languageVersion }) {
  return testCases.map((tc, index) => ({
    testCaseId: tc.id || String(index + 1),
    passed: false,
    status,
    input: tc.input || "",
    expectedOutput: normalizeOutput(tc.expectedOutput || ""),
    actualOutput: "",
    executionTimeMs: 0,
    error,
    isHidden: Boolean(tc.isHidden),
    languageVersion,
  }));
}

function validateEvaluationRequest({ code, language, allowedLanguages, testCases }) {
  const limits = getRequestLimits();
  if (typeof code !== "string" || !code.trim()) {
    throw new CompilerValidationError("Source code is required.", 400);
  }
  if (Buffer.byteLength(code, "utf8") > limits.maxSourceBytes) {
    throw new CompilerValidationError(
      `Source code exceeds the maximum allowed size (${limits.maxSourceBytes} bytes).`,
      400,
    );
  }

  const langSpec = resolveLanguage(language);
  if (!langSpec) {
    throw new CompilerValidationError(`Unsupported language: ${String(language || "")}`, 400);
  }
  if (allowedLanguages !== undefined && allowedLanguages !== null) {
    if (!isLanguageAllowed(langSpec.id, allowedLanguages)) {
      throw new CompilerValidationError(
        `Language '${langSpec.id}' is not allowed for this question.`,
        400,
      );
    }
  }

  if (!Array.isArray(testCases)) {
    throw new CompilerValidationError("testCases must be an array.", 400);
  }
  if (testCases.length > limits.maxTestCases) {
    throw new CompilerValidationError(
      `Too many test cases (maximum ${limits.maxTestCases}).`,
      400,
    );
  }
  for (const tc of testCases) {
    const inputStr = tc?.input === undefined || tc?.input === null ? "" : String(tc.input);
    if (Buffer.byteLength(inputStr, "utf8") > limits.maxStdinBytes) {
      throw new CompilerValidationError(
        `Test case input exceeds the maximum allowed size (${limits.maxStdinBytes} bytes).`,
        400,
      );
    }
  }

  return langSpec;
}

const activeByStudent = new Map();

/**
 * Evaluate source code against test cases inside the isolated go-judge runner.
 * Never falls back to host execution.
 */
async function evaluateCode({
  code,
  language = "javascript",
  allowedLanguages,
  testCases = [],
  timeLimitSeconds = DEFAULT_TIMEOUT_SECONDS,
  memoryLimitMB = DEFAULT_MEMORY_LIMIT_MB,
  adapter = defaultAdapter,
  studentId,
  onValidated,
}) {
  const langSpec = validateEvaluationRequest({ code, language, allowedLanguages, testCases });
  const plan = langSpec.buildExecutionPlan(code, { timeLimitSeconds, memoryLimitMB });

  if (onValidated) await onValidated(langSpec.id);

  // One monotonic budget spans queue waits, compilation and every test case.
  const deadline = performance.now() + parsePositiveInt(process.env.GO_JUDGE_EVALUATION_TIMEOUT_MS, 120000);
  const student = studentId ? String(studentId) : null;
  let admitted = false;
  let compiledFileId = null;
  try {
    if (student) {
      const count = activeByStudent.get(student) || 0;
      if (count >= parsePositiveInt(process.env.GO_JUDGE_MAX_PER_STUDENT, 2)) {
        throw new GoJudgeError(RUNNER_FAILURE, { code: "RUNNER_BUSY" });
      }
      activeByStudent.set(student, count + 1);
      admitted = true;
    }
    if (langSpec.compiled) {
      const compResult = await runOne(adapter, deadline, plan.compileCmd, plan.artifact);
      const compStderr = normalizeOutput(extractFilesText(compResult, "stderr"));
      const compStdout = normalizeOutput(extractFilesText(compResult, "stdout"));

      if (compResult?.status !== "Accepted" || compResult?.exitStatus !== 0) {
        const diagnostic =
          compStderr ||
          compStdout ||
          compResult?.error ||
          `Compilation failed (${compResult?.status || "error"})`;
        const testResults = buildUniformFailureResults(testCases, {
          status: "COMPILATION_ERROR",
          error: diagnostic,
          languageVersion: langSpec.version,
        });
        return {
          passed: false,
          passCount: 0,
          totalTestCases: testCases.length,
          scoreRatio: 0,
          compilationError: diagnostic,
          testResults,
        };
      }

      compiledFileId = compResult.fileIds[plan.artifact];
    }

    const testResults = [];
    let passCount = 0;
    let totalWeight = 0;
    let earnedWeight = 0;

    for (const tc of testCases) {
      const input = tc.input === undefined || tc.input === null ? "" : String(tc.input);
      const expectedOutput = normalizeOutput(tc.expectedOutput || "");
      const weight = Number(tc.weightage || 1);
      totalWeight += weight;

      const cmd = plan.buildRunCmd(input, compiledFileId);
      const runResult = await runOne(adapter, deadline, cmd);
      const mapped = mapRunResult(runResult, expectedOutput, langSpec.version);

      if (mapped.passed) {
        passCount += 1;
        earnedWeight += weight;
      }

      testResults.push({
        testCaseId: tc.id || String(testResults.length + 1),
        passed: mapped.passed,
        status: mapped.status,
        input,
        expectedOutput,
        actualOutput: mapped.actualOutput,
        executionTimeMs: mapped.executionTimeMs,
        error: mapped.error,
        isHidden: Boolean(tc.isHidden),
        languageVersion: mapped.languageVersion,
      });
    }

    const scoreRatio = totalWeight > 0 ? earnedWeight / totalWeight : 0;
    return {
      passed: passCount === testCases.length,
      passCount,
      totalTestCases: testCases.length,
      scoreRatio,
      testResults,
    };
  } catch (err) {
    if (err instanceof GoJudgeError || err?.name === "GoJudgeError") {
      return {
        passed: false,
        passCount: 0,
        totalTestCases: testCases.length,
        scoreRatio: null,
        retryable: true,
        systemError: true,
        runnerUnavailable: true,
        error: RUNNER_FAILURE,
        testResults: buildUniformFailureResults(testCases, {
          status: "SYSTEM_ERROR",
          error: RUNNER_FAILURE,
          languageVersion: langSpec.version,
        }),
      };
    }
    throw err;
  } finally {
    if (admitted) {
      const remaining = activeByStudent.get(student) - 1;
      if (remaining) activeByStudent.set(student, remaining);
      else activeByStudent.delete(student);
    }
    if (compiledFileId) {
      // Cleanup has its own timeout and must not delay or replace a grade.
      void Promise.resolve().then(() => adapter.deleteFile(compiledFileId)).catch(() => {
        console.warn("[compiler] Runner artifact cleanup failed.");
      });
    }
  }
}

async function evaluateForQuestion({ attempt, question, code, language, testCases, onValidated }) {
  const exam = attempt?.examId
    ? await Exam.findById(attempt.examId).select("allowedLanguages").lean()
    : null;
  const allowedLanguages = resolveEffectiveAllowedLanguages(question, exam);
  return evaluateCode({
    studentId: attempt?.studentId,
    onValidated,
    code,
    language: language || "javascript",
    allowedLanguages,
    testCases,
    timeLimitSeconds: question?.timeLimitSeconds || DEFAULT_TIMEOUT_SECONDS,
    memoryLimitMB: question?.memoryLimitMB || DEFAULT_MEMORY_LIMIT_MB,
  });
}

module.exports = {
  evaluateCode,
  evaluateForQuestion,
  CompilerValidationError,
  LANGUAGE_VERSIONS,
  normalizeOutput,
};
