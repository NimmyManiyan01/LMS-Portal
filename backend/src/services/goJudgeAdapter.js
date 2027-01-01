const DEFAULT_TIMEOUT_MS = 30000;
const DEFAULT_MAX_CONCURRENCY = 4;
const DEFAULT_MAX_QUEUE = 32;

class GoJudgeError extends Error {
  constructor(message, { code = "RUNNER_UNAVAILABLE", statusCode = 503 } = {}) {
    super(message);
    this.name = "GoJudgeError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

function parsePositiveInt(value, fallback) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

// Bound even a stalled response body. Abort the underlying fetch as well.
async function withTimeout(ms, work, parent) {
  const timeout = new GoJudgeError("Runner deadline exceeded.", { code: "RUNNER_TIMEOUT" });
  if (ms <= 0 || parent?.aborted) throw timeout;
  const controller = new AbortController();
  const signal = parent ? AbortSignal.any([controller.signal, parent]) : controller.signal;
  const timer = setTimeout(() => controller.abort(), Math.ceil(ms));
  let rejectOnAbort;
  const interrupted = new Promise((_, reject) => {
    rejectOnAbort = () => reject(timeout);
    signal.addEventListener("abort", rejectOnAbort, { once: true });
  });
  try {
    return await Promise.race([work(signal), interrupted]);
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", rejectOnAbort);
  }
}

function readEnvConfig() {
  const rawUrl = (process.env.GO_JUDGE_URL || "").trim().replace(/\/+$/, "");
  const authToken = (process.env.GO_JUDGE_AUTH_TOKEN || "").trim();
  return {
    baseUrl: rawUrl,
    authToken,
    timeoutMs: parsePositiveInt(process.env.GO_JUDGE_TIMEOUT_MS, DEFAULT_TIMEOUT_MS),
    queueWaitMs: parsePositiveInt(process.env.GO_JUDGE_QUEUE_WAIT_MS, 5000),
    maxConcurrency: parsePositiveInt(process.env.GO_JUDGE_MAX_CONCURRENCY, DEFAULT_MAX_CONCURRENCY),
    maxQueue: parsePositiveInt(process.env.GO_JUDGE_MAX_QUEUE, DEFAULT_MAX_QUEUE),
  };
}

function validateBaseUrl(baseUrl, authToken) {
  if (!baseUrl) {
    throw new GoJudgeError("Code execution runner is not configured.", {
      code: "RUNNER_UNAVAILABLE",
      statusCode: 503,
    });
  }
  let parsed;
  try {
    parsed = new URL(baseUrl);
  } catch {
    throw new GoJudgeError("Code execution runner configuration is invalid.", {
      code: "RUNNER_UNAVAILABLE",
      statusCode: 503,
    });
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new GoJudgeError("Code execution runner protocol is not supported.", {
      code: "RUNNER_UNAVAILABLE",
      statusCode: 503,
    });
  }
  if (process.env.NODE_ENV === "production") {
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(parsed.hostname);
    if (!authToken || /\s/.test(authToken) || parsed.username || parsed.password ||
        parsed.search || parsed.hash || (!local && parsed.protocol !== "https:")) {
      throw new GoJudgeError("Production runner configuration is invalid.", { code: "RUNNER_AUTH_ERROR" });
    }
  }
  return baseUrl;
}

function createGoJudgeAdapter(overrides = {}) {
  let active = 0;
  const queue = [];

  function getConfig() {
    const envCfg = readEnvConfig();
    return {
      baseUrl: overrides.baseUrl !== undefined ? String(overrides.baseUrl).trim().replace(/\/+$/, "") : envCfg.baseUrl,
      authToken: overrides.authToken !== undefined ? String(overrides.authToken).trim() : envCfg.authToken,
      timeoutMs: overrides.timeoutMs ?? envCfg.timeoutMs,
      maxConcurrency: overrides.maxConcurrency ?? envCfg.maxConcurrency,
      queueWaitMs: overrides.queueWaitMs ?? envCfg.queueWaitMs,
      maxQueue: overrides.maxQueue ?? envCfg.maxQueue,
      fetchImpl: overrides.fetchImpl || fetch,
    };
  }

  function acquireSlot({ maxConcurrency, maxQueue, queueWaitMs }, signal) {
    if (signal?.aborted) throw new GoJudgeError("Runner request expired.");
    if (active < maxConcurrency) {
      active += 1;
      return Promise.resolve();
    }
    if (queue.length >= maxQueue) {
      return Promise.reject(
        new GoJudgeError("Code execution queue is full. Please try again shortly.", {
          code: "RUNNER_BUSY",
          statusCode: 503,
        }),
      );
    }
    return new Promise((resolve, reject) => {
      const expires = performance.now() + queueWaitMs;
      function finish() {
        clearTimeout(timer);
        signal?.removeEventListener("abort", cancel);
      }
      function cancel() {
        const index = queue.indexOf(grant);
        if (index !== -1) queue.splice(index, 1);
        finish();
        reject(new GoJudgeError("Runner queue deadline exceeded.", { code: "RUNNER_TIMEOUT" }));
      }
      function grant() {
        if (signal?.aborted || performance.now() >= expires) {
          cancel();
          return false;
        }
        finish();
        resolve();
        return true;
      }
      const timer = setTimeout(cancel, queueWaitMs);
      signal?.addEventListener("abort", cancel, { once: true });
      queue.push(grant);
    });
  }

  function releaseSlot() {
    while (queue.length) {
      if (queue.shift()()) return;
    }
    active = Math.max(0, active - 1);
  }

  function buildHeaders(authToken, hasBody) {
    const headers = {};
    if (hasBody) {
      headers["Content-Type"] = "application/json";
    }
    if (authToken) {
      headers.Authorization = `Bearer ${authToken}`;
    }
    return headers;
  }

  async function requestJson(method, routePath, body, timeoutOverride, parent) {
    const cfg = getConfig();
    const baseUrl = validateBaseUrl(cfg.baseUrl, cfg.authToken);
    try {
      return await withTimeout(timeoutOverride || cfg.timeoutMs, async signal => {
        const response = await cfg.fetchImpl(baseUrl + routePath, {
          method, redirect: "error", signal,
          headers: buildHeaders(cfg.authToken, body !== undefined),
          body: body !== undefined ? JSON.stringify(body) : undefined,
        });
        if (!response.ok) {
          await response.body?.cancel();
          if (response.status === 401 || response.status === 403) {
            throw new GoJudgeError("Runner authentication failed.", { code: "RUNNER_AUTH_ERROR" });
          }
          throw new GoJudgeError("Runner request failed.");
        }
        return JSON.parse(await response.text());
      }, parent);
    } catch (err) {
      if (err instanceof GoJudgeError) throw err;
      throw new GoJudgeError("Runner response unavailable or invalid.");
    }
  }

  async function run(cmds, options = {}) {
    if (!Array.isArray(cmds) || cmds.length === 0) {
      throw new GoJudgeError("Execution command list must not be empty.", {
        code: "INVALID_REQUEST",
        statusCode: 400,
      });
    }
    const cfg = getConfig();
    await acquireSlot(cfg, options.signal);
    try {
      const result = await requestJson("POST", "/run", { cmd: cmds }, options.timeoutMs, options.signal);
      if (!Array.isArray(result)) {
        throw new GoJudgeError("Code execution runner returned an unexpected payload.", {
          code: "RUNNER_UNAVAILABLE",
          statusCode: 503,
        });
      }
      return result;
    } finally {
      releaseSlot();
    }
  }

  async function deleteFile(fileId) {
    if (!fileId) return;
    try {
      const cfg = getConfig();
      const base = validateBaseUrl(cfg.baseUrl, cfg.authToken);
      const response = await withTimeout(5000, async signal => {
        const res = await cfg.fetchImpl(base + "/file/" + encodeURIComponent(fileId), {
          method: "DELETE", redirect: "error", signal,
          headers: buildHeaders(cfg.authToken, false),
        });
        await res.body?.cancel();
        return res;
      });
      if (response.ok || response.status === 404) return;
      throw new GoJudgeError("Artifact deletion failed.");
    } catch {
      // Never include the file id, URL, headers or runner response in logs.
      console.warn("[compiler] Runner artifact cleanup failed. Check runner access and file expiry.");
    }
  }

  async function healthCheck() {
    try {
      // /version is public. Verify a protected read without exposing file metadata.
      const protectedRead = process.env.NODE_ENV === "production";
      const data = await requestJson("GET", protectedRead ? "/file" : "/version", undefined, 3000);
      if (!data || typeof data !== "object" || Array.isArray(data)) throw new GoJudgeError("Invalid health response.");
      return {
        available: true,
        version: protectedRead ? "unknown" : data.buildVersion || data.version || "unknown",
      };
    } catch (err) {
      return {
        available: false,
        error: err.message,
      };
    }
  }

  function getConcurrencyState() {
    const cfg = getConfig();
    return {
      active,
      queued: queue.length,
      maxConcurrency: cfg.maxConcurrency,
      maxQueue: cfg.maxQueue,
    };
  }

  return {
    run,
    deleteFile,
    healthCheck,
    getConcurrencyState,
  };
}

const defaultAdapter = createGoJudgeAdapter();

module.exports = {
  withTimeout,
  GoJudgeError,
  createGoJudgeAdapter,
  defaultAdapter,
};
