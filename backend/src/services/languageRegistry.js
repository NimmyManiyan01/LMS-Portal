const MiB = 1024 * 1024;
const SEC_TO_NS = 1_000_000_000;
const DEFAULT_STDOUT_MAX = 65536;
const DEFAULT_STDERR_MAX = 65536;

const BASE_ENV = [
  "PATH=/usr/local/bin:/usr/bin:/bin",
  "HOME=/tmp",
  "LANG=C.UTF-8",
];

function buildCmd({
  args,
  stdin,
  copyIn,
  copyOutCached,
  cpuNs,
  clockNs,
  memoryBytes,
  procLimit,
  stdoutMax = DEFAULT_STDOUT_MAX,
  stderrMax = DEFAULT_STDERR_MAX,
}) {
  const cmd = {
    args,
    env: BASE_ENV,
    files: [
      stdin !== undefined && stdin !== null ? { content: String(stdin) } : { src: "/dev/null" },
      { name: "stdout", max: stdoutMax },
      { name: "stderr", max: stderrMax },
    ],
    cpuLimit: cpuNs,
    clockLimit: clockNs,
    memoryLimit: memoryBytes,
    procLimit,
  };
  if (copyIn && Object.keys(copyIn).length > 0) {
    cmd.copyIn = copyIn;
  }
  if (copyOutCached && copyOutCached.length > 0) {
    cmd.copyOutCached = copyOutCached;
  }
  return cmd;
}

function wrapPythonSource(code) {
  const definesSolve = /\bdef\s+solve\s*\(/.test(code);
  const readsStdinDirectly = /\bsys\.stdin\b|\binput\s*\(/.test(code);
  if (!definesSolve || readsStdinDirectly) {
    return code;
  }
  return `${code}

if 'solve' in globals() and callable(globals()['solve']):
    import sys as _lms_sys
    _lms_res = solve(_lms_sys.stdin.read())
    if _lms_res is not None:
        print(_lms_res)
`;
}

function wrapJavaScriptSource(code) {
  const preamble = [
    'const __lmsFs = require("node:fs");',
    "let __lmsStdinCache = null;",
    "function __lmsReadStdin() {",
    '  if (__lmsStdinCache === null) { __lmsStdinCache = __lmsFs.readFileSync(0, "utf8"); }',
    "  return __lmsStdinCache;",
    "}",
    'if (!Object.prototype.hasOwnProperty.call(globalThis, "input")) {',
    '  Object.defineProperty(globalThis, "input", { configurable: true, get: __lmsReadStdin });',
    "}",
  ].join("\n");

  const definesSolve = /\bfunction\s+solve\s*\(|\b(?:const|let|var)\s+solve\s*=/.test(code);
  const readsStdinDirectly = /\bfs\.readFileSync\b|\bprocess\.stdin\b|\breadline\b/.test(code);

  const footer =
    definesSolve && !readsStdinDirectly
      ? [
          'if (typeof solve === "function") {',
          "  const __lmsResult = solve(__lmsReadStdin());",
          "  if (__lmsResult !== undefined) { console.log(__lmsResult); }",
          "}",
        ].join("\n")
      : "";

  return footer ? `${preamble}\n${code}\n${footer}\n` : `${preamble}\n${code}\n`;
}

function wrapTypeScriptSource(code) {
  const ambientTypes = [
    "declare const input: string;",
    "declare const console: { log(...args: unknown[]): void; error(...args: unknown[]): void; warn(...args: unknown[]): void; };",
    "declare const process: { stdin: { fd: number }; stdout: { write(chunk: string): boolean }; stderr: { write(chunk: string): boolean }; };",
    'declare function require(id: "node:fs" | "fs"): { readFileSync(fd: number | string, enc: "utf8"): string };',
  ].join("\n");

  const definesSolve = /\bfunction\s+solve\s*\(|\b(?:const|let|var)\s+solve\s*=/.test(code);
  const readsStdinDirectly = /\breadFileSync\b|\bprocess\.stdin\b|\breadline\b/.test(code);

  const preamble = [
    'const __lmsFs = require("node:fs");',
    "let __lmsStdinCache: string | null = null;",
    "function __lmsReadStdin(): string {",
    '  if (__lmsStdinCache === null) { __lmsStdinCache = __lmsFs.readFileSync(0, "utf8"); }',
    "  return __lmsStdinCache;",
    "}",
    'if (!Object.prototype.hasOwnProperty.call(globalThis, "input")) {',
    '  Object.defineProperty(globalThis, "input", { configurable: true, get: __lmsReadStdin });',
    "}",
  ].join("\n");

  const footer =
    definesSolve && !readsStdinDirectly
      ? [
          'if (typeof solve === "function") {',
          "  const __lmsResult: unknown = solve(__lmsReadStdin());",
          "  if (__lmsResult !== undefined) { console.log(__lmsResult); }",
          "}",
        ].join("\n")
      : "";

  return footer ? `${ambientTypes}\n${preamble}\n${code}\n${footer}\n` : `${ambientTypes}\n${preamble}\n${code}\n`;
}

function extractJavaClassName(code) {
  const match = code.match(/\bpublic\s+(?:final\s+|abstract\s+)?class\s+([A-Za-z_$][A-Za-z0-9_$]*)/);
  if (match && /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(match[1])) {
    return match[1];
  }
  return "Main";
}

function computeRunLimits({ timeLimitSeconds, memoryLimitMB, minMemoryMB, procLimit }) {
  const clampedSeconds = Math.min(10, Math.max(1, Number(timeLimitSeconds) || 2));
  const clampedMemoryMB = Math.min(512, Math.max(minMemoryMB, Number(memoryLimitMB) || 256));
  const cpuNs = Math.round(clampedSeconds * SEC_TO_NS);
  const clockNs = Math.round(Math.max(clampedSeconds * 2, clampedSeconds + 2) * SEC_TO_NS);
  return {
    cpuNs,
    clockNs,
    memoryBytes: clampedMemoryMB * MiB,
    procLimit,
  };
}

const registry = new Map();
const aliases = new Map();

function registerLanguage(spec) {
  if (!spec || !spec.id) {
    throw new Error("Language spec must include an id");
  }
  const id = String(spec.id).trim().toLowerCase();
  registry.set(id, { ...spec, id });
  aliases.set(id, id);
  for (const alias of spec.aliases || []) {
    aliases.set(String(alias).trim().toLowerCase(), id);
  }
}

function resolveLanguage(language) {
  if (!language || typeof language !== "string") return null;
  const canonical = aliases.get(language.trim().toLowerCase());
  return canonical ? registry.get(canonical) || null : null;
}

function listSupportedLanguages() {
  return Array.from(registry.keys());
}

function listLanguageMetadata() {
  return Array.from(registry.values()).map(({ id, displayName, version, compiled }) => ({
    id,
    displayName,
    version,
    compiled: Boolean(compiled),
  }));
}

function isLanguageAllowed(language, allowedLanguages) {
  const resolved = resolveLanguage(language);
  if (!resolved) return false;
  if (allowedLanguages === undefined || allowedLanguages === null) {
    return true;
  }
  if (!Array.isArray(allowedLanguages) || allowedLanguages.length === 0) {
    return false;
  }
  const allowedCanonical = new Set(
    allowedLanguages.map((lang) => resolveLanguage(lang)?.id).filter(Boolean),
  );
  return allowedCanonical.has(resolved.id);
}

function resolveEffectiveAllowedLanguages(question, exam) {
  const qRaw = Array.isArray(question?.allowedLanguages) ? question.allowedLanguages : [];
  const eRaw = Array.isArray(exam?.allowedLanguages) ? exam.allowedLanguages : [];
  const qList = qRaw.map((lang) => resolveLanguage(lang)?.id).filter(Boolean);
  const eList = eRaw.map((lang) => resolveLanguage(lang)?.id).filter(Boolean);

  if (qRaw.length > 0 && eRaw.length > 0) {
    const eSet = new Set(eList);
    return qList.filter((id) => eSet.has(id));
  }
  if (qRaw.length > 0) return qList;
  if (eRaw.length > 0) return eList;
  return undefined;
}

registerLanguage({
  id: "python",
  aliases: ["py", "python3"],
  displayName: "Python",
  version: "Python 3.13.5",
  compiled: false,
  buildExecutionPlan(code, limits) {
    const runLimits = computeRunLimits({
      ...limits,
      minMemoryMB: 64,
      procLimit: 32,
    });
    const source = wrapPythonSource(code);
    return {
      buildRunCmd: (stdin) =>
        buildCmd({
          args: ["/usr/bin/python3", "/w/main.py"],
          stdin,
          copyIn: { "main.py": { content: source } },
          ...runLimits,
        }),
    };
  },
});

registerLanguage({
  id: "javascript",
  aliases: ["js", "node", "nodejs"],
  displayName: "JavaScript",
  version: "Node.js v26.15.1",
  compiled: false,
  buildExecutionPlan(code, limits) {
    const runLimits = computeRunLimits({
      ...limits,
      minMemoryMB: 512,
      procLimit: 64,
    });
    const source = wrapJavaScriptSource(code);
    return {
      buildRunCmd: (stdin) =>
        buildCmd({
          args: ["/usr/local/bin/node", "/w/main.js"],
          stdin,
          copyIn: { "main.js": { content: source } },
          ...runLimits,
        }),
    };
  },
});

registerLanguage({
  id: "c",
  aliases: [],
  displayName: "C",
  version: "GCC 14.2.0 (C11)",
  compiled: true,
  buildExecutionPlan(code, limits) {
    const runLimits = computeRunLimits({
      ...limits,
      minMemoryMB: 64,
      procLimit: 32,
    });
    const artifact = "main";
    return {
      artifact,
      compileCmd: buildCmd({
        args: ["/usr/bin/gcc", "-O2", "-pipe", "-std=c11", "-o", artifact, "main.c"],
        copyIn: { "main.c": { content: code } },
        copyOutCached: [artifact],
        cpuNs: 10 * SEC_TO_NS,
        clockNs: 30 * SEC_TO_NS,
        memoryBytes: 512 * MiB,
        procLimit: 128,
      }),
      buildRunCmd: (stdin, fileId) =>
        buildCmd({
          args: [`/w/${artifact}`],
          stdin,
          copyIn: { [artifact]: { fileId } },
          ...runLimits,
        }),
    };
  },
});

registerLanguage({
  id: "cpp",
  aliases: ["c++"],
  displayName: "C++",
  version: "GCC 14.2.0 (C++17)",
  compiled: true,
  buildExecutionPlan(code, limits) {
    const runLimits = computeRunLimits({
      ...limits,
      minMemoryMB: 64,
      procLimit: 32,
    });
    const artifact = "main";
    return {
      artifact,
      compileCmd: buildCmd({
        args: ["/usr/bin/g++", "-O2", "-pipe", "-std=c++17", "-o", artifact, "main.cpp"],
        copyIn: { "main.cpp": { content: code } },
        copyOutCached: [artifact],
        cpuNs: 15 * SEC_TO_NS,
        clockNs: 30 * SEC_TO_NS,
        memoryBytes: 768 * MiB,
        procLimit: 128,
      }),
      buildRunCmd: (stdin, fileId) =>
        buildCmd({
          args: [`/w/${artifact}`],
          stdin,
          copyIn: { [artifact]: { fileId } },
          ...runLimits,
        }),
    };
  },
});

registerLanguage({
  id: "java",
  aliases: [],
  displayName: "Java",
  version: "OpenJDK 21.0.13.1",
  compiled: true,
  buildExecutionPlan(code, limits) {
    const runLimits = computeRunLimits({
      ...limits,
      minMemoryMB: 512,
      procLimit: 64,
    });
    const className = extractJavaClassName(code);
    const sourceFile = `${className}.java`;
    const artifact = "app.jar";
    return {
      artifact,
      compileCmd: buildCmd({
        args: [
          "/bin/sh",
          "-c",
          `mkdir -p /w/classes && /usr/bin/javac -J-Xmx256m -d /w/classes ${sourceFile} && /usr/bin/jar --create -C /w/classes . > /w/${artifact}`,
        ],
        copyIn: { [sourceFile]: { content: code } },
        copyOutCached: [artifact],
        cpuNs: 20 * SEC_TO_NS,
        clockNs: 40 * SEC_TO_NS,
        memoryBytes: 768 * MiB,
        procLimit: 128,
      }),
      buildRunCmd: (stdin, fileId) =>
        buildCmd({
          args: ["/usr/bin/java", "-XX:-UsePerfData", "-Xmx128m", "-cp", `/w/${artifact}`, className],
          stdin,
          copyIn: { [artifact]: { fileId } },
          ...runLimits,
        }),
    };
  },
});

registerLanguage({
  id: "typescript",
  aliases: ["ts"],
  displayName: "TypeScript",
  version: "TypeScript 5.9.3 (Node.js v26.15.1)",
  compiled: true,
  buildExecutionPlan(code, limits) {
    const runLimits = computeRunLimits({
      ...limits,
      minMemoryMB: 512,
      procLimit: 64,
    });
    const source = wrapTypeScriptSource(code);
    const artifact = "main.js";
    return {
      artifact,
      compileCmd: buildCmd({
        args: [
          "/bin/sh",
          "-c",
          `mkdir -p /w/dist && /usr/local/bin/node /usr/local/lib/node_modules/typescript/bin/tsc --strict --noEmitOnError --target ES2022 --lib ES2022 --module commonjs --outDir /w/dist /w/main.ts && cp /w/dist/main.js /w/${artifact}`,
        ],
        copyIn: { "main.ts": { content: source } },
        copyOutCached: [artifact],
        cpuNs: 15 * SEC_TO_NS,
        clockNs: 30 * SEC_TO_NS,
        memoryBytes: 512 * MiB,
        procLimit: 64,
      }),
      buildRunCmd: (stdin, fileId) =>
        buildCmd({
          args: ["/usr/local/bin/node", `/w/${artifact}`],
          stdin,
          copyIn: { [artifact]: { fileId } },
          ...runLimits,
        }),
    };
  },
});

module.exports = {
  registerLanguage,
  resolveLanguage,
  listSupportedLanguages,
  listLanguageMetadata,
  isLanguageAllowed,
  resolveEffectiveAllowedLanguages,
  wrapPythonSource,
  wrapJavaScriptSource,
  wrapTypeScriptSource,
  extractJavaClassName,
  MiB,
};
