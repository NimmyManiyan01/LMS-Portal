const path = require("node:path");

// Always load backend/.env, even when the API is launched from the repository root.
require("dotenv").config({ path: path.resolve(__dirname, "../../.env") });

const required = (name) => {
  const value = process.env[name];
  if (!value || !value.trim()) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value.trim();
};

const port = Number(required("PORT"));
if (!Number.isInteger(port) || port <= 0) {
  throw new Error("PORT must be a positive integer");
}

const clientOrigins = required("CLIENT_ORIGIN")
  .split(",")
  .map((origin) => origin.trim().replace(/\/$/, ""))
  .filter(Boolean);
if (!clientOrigins.length || clientOrigins.includes("*")) {
  throw new Error("CLIENT_ORIGIN must contain explicit allowed origins");
}
for (const origin of clientOrigins) {
  try {
    const parsed = new URL(origin);
    if (!['http:', 'https:'].includes(parsed.protocol) || parsed.pathname !== "/")
      throw new Error();
  } catch {
    throw new Error(`CLIENT_ORIGIN contains an invalid origin: ${origin}`);
  }
}

module.exports = {
  port,
  mongoUri: required("MONGODB_URI"),
  jwtSecret: required("JWT_SECRET"),
  otpSecret: required("OTP_SECRET"),
  sessionSecret: required("SESSION_SECRET"),
  brevoApiKey: required("BREVO_API_KEY"),
  brevoSenderEmail: required("BREVO_SENDER_EMAIL"),
  brevoSenderName: required("BREVO_SENDER_NAME"),
  cloudinaryApiKey: process.env.CLOUDINARY_API_KEY ? process.env.CLOUDINARY_API_KEY.trim() : "",
  cloudinaryApiSecret: process.env.CLOUDINARY_API_SECRET ? process.env.CLOUDINARY_API_SECRET.trim() : "",
  cloudinaryCloudName: process.env.CLOUDINARY_CLOUD_NAME ? process.env.CLOUDINARY_CLOUD_NAME.trim() : "",
  goJudgeUrl: process.env.GO_JUDGE_URL ? process.env.GO_JUDGE_URL.trim().replace(/\/+$/, "") : "",
  goJudgeAuthToken: process.env.GO_JUDGE_AUTH_TOKEN ? process.env.GO_JUDGE_AUTH_TOKEN.trim() : "",
  goJudgeTimeoutMs: Number.isInteger(Number(process.env.GO_JUDGE_TIMEOUT_MS)) && Number(process.env.GO_JUDGE_TIMEOUT_MS) > 0
    ? Number(process.env.GO_JUDGE_TIMEOUT_MS)
    : 30000,
  goJudgeQueueWaitMs: Number.isInteger(Number(process.env.GO_JUDGE_QUEUE_WAIT_MS)) && Number(process.env.GO_JUDGE_QUEUE_WAIT_MS) > 0
    ? Number(process.env.GO_JUDGE_QUEUE_WAIT_MS)
    : 5000,
  goJudgeMaxConcurrency: Number.isInteger(Number(process.env.GO_JUDGE_MAX_CONCURRENCY)) && Number(process.env.GO_JUDGE_MAX_CONCURRENCY) > 0
    ? Number(process.env.GO_JUDGE_MAX_CONCURRENCY)
    : 4,
  goJudgeMaxQueue: Number.isInteger(Number(process.env.GO_JUDGE_MAX_QUEUE)) && Number(process.env.GO_JUDGE_MAX_QUEUE) > 0
    ? Number(process.env.GO_JUDGE_MAX_QUEUE)
    : 32,
  goJudgeMaxSourceBytes: Number.isInteger(Number(process.env.GO_JUDGE_MAX_SOURCE_BYTES)) && Number(process.env.GO_JUDGE_MAX_SOURCE_BYTES) > 0
    ? Number(process.env.GO_JUDGE_MAX_SOURCE_BYTES)
    : 65536,
  goJudgeMaxStdinBytes: Number.isInteger(Number(process.env.GO_JUDGE_MAX_STDIN_BYTES)) && Number(process.env.GO_JUDGE_MAX_STDIN_BYTES) > 0
    ? Number(process.env.GO_JUDGE_MAX_STDIN_BYTES)
    : 1048576,
  goJudgeMaxTestCases: Number.isInteger(Number(process.env.GO_JUDGE_MAX_TEST_CASES)) && Number(process.env.GO_JUDGE_MAX_TEST_CASES) > 0
    ? Number(process.env.GO_JUDGE_MAX_TEST_CASES)
    : 50,
  goJudgeEvaluationTimeoutMs: Number.isInteger(Number(process.env.GO_JUDGE_EVALUATION_TIMEOUT_MS)) && Number(process.env.GO_JUDGE_EVALUATION_TIMEOUT_MS) > 0
    ? Number(process.env.GO_JUDGE_EVALUATION_TIMEOUT_MS)
    : 120000,
  goJudgeMaxPerStudent: Number.isInteger(Number(process.env.GO_JUDGE_MAX_PER_STUDENT)) && Number(process.env.GO_JUDGE_MAX_PER_STUDENT) > 0
    ? Number(process.env.GO_JUDGE_MAX_PER_STUDENT)
    : 2,
  clientOrigins,
  isProduction: required("NODE_ENV") === "production",
};
