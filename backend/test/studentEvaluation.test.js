const { test } = require("node:test");
const assert = require("node:assert/strict");
const { evaluateCode } = require("../src/services/codeCompilerService");
const { createGoJudgeAdapter } = require("../src/services/goJudgeAdapter");
const { studentEvaluation } = require("../src/services/studentEvaluation");

test("compiler output (mocked go-judge) retains the grading summary without hidden case details", async () => {
  const adapter = createGoJudgeAdapter({
    baseUrl: "http://127.0.0.1:5050",
    authToken: "test-token",
    fetchImpl: async (_url, init) => {
      const cmd = JSON.parse(init.body).cmd[0];
      const stdin = cmd.files[0]?.content ?? "";
      return new Response(
        JSON.stringify([{
          status: "Accepted",
          exitStatus: 0,
          time: 3_000_000,
          files: { stdout: `${stdin}\n`, stderr: "" },
        }]),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    },
  });
  const evaluation = await evaluateCode({
    code: "console.log(input)",
    language: "javascript",
    adapter,
    testCases: [
      { id: "public", input: "12", expectedOutput: "12", isHidden: false },
      { id: "hidden", input: "35", expectedOutput: "35", isHidden: true },
    ],
  });
  assert.equal(evaluation.testResults.length, 2);
  const result = studentEvaluation(evaluation);
  assert.equal(result.passed, true);
  assert.equal(result.passCount, 2);
  assert.equal(result.totalTestCases, 2);
  assert.deepEqual(result.testResults.map((item) => item.testCaseId), ["public"]);
  assert.equal(result.testResults[0].actualOutput, "12");
  assert.doesNotMatch(JSON.stringify(result), /hidden|35/);
});
