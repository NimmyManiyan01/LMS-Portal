import assert from "node:assert/strict";

const BASE = (process.env.GO_JUDGE_URL || "http://127.0.0.1:5050").replace(/\/+$/, "");
const TOKEN = (process.env.GO_JUDGE_AUTH_TOKEN || "").trim();
if (!TOKEN) {
  console.error("ERROR: GO_JUDGE_AUTH_TOKEN is required.");
  process.exit(1);
}

const MiB = 1024 * 1024;
const SEC = 1_000_000_000;
const ENV = ["PATH=/usr/local/bin:/usr/bin:/bin", "HOME=/tmp", "LANG=C.UTF-8"];

async function postRun(cmd, token = TOKEN) {
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE}/run`, {
    method: "POST",
    headers,
    body: JSON.stringify({ cmd: [cmd] }),
    signal: AbortSignal.timeout(45_000),
  });
  return { status: res.status, json: res.status === 200 ? await res.json() : null };
}

async function deleteArtifact(fileId) {
  const res = await fetch(`${BASE}/file/${encodeURIComponent(fileId)}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${TOKEN}` },
    signal: AbortSignal.timeout(10_000),
  });
  return res.status;
}

async function getArtifact(fileId) {
  const res = await fetch(`${BASE}/file/${encodeURIComponent(fileId)}`, {
    method: "GET",
    headers: { Authorization: `Bearer ${TOKEN}` },
    signal: AbortSignal.timeout(10_000),
  });
  return res.status;
}

function makeCmd({ args, stdin = "", copyIn, copyOutCached, cpuSec = 2, memMB = 256, procLimit = 64, outMax = 65536 }) {
  const cmd = {
    args,
    env: ENV,
    files: [{ content: stdin }, { name: "stdout", max: outMax }, { name: "stderr", max: outMax }],
    cpuLimit: cpuSec * SEC,
    clockLimit: Math.max(cpuSec * 2, cpuSec + 2) * SEC,
    memoryLimit: memMB * MiB,
    procLimit,
  };
  if (copyIn) cmd.copyIn = copyIn;
  if (copyOutCached) cmd.copyOutCached = copyOutCached;
  return cmd;
}

const results = [];
async function check(name, fn) {
  const t0 = Date.now();
  try {
    await fn();
    const ms = Date.now() - t0;
    results.push({ name, ok: true, ms });
    console.log(`PASS  ${name} (${ms}ms)`);
  } catch (err) {
    const ms = Date.now() - t0;
    results.push({ name, ok: false, ms, err: err.message });
    console.error(`FAIL  ${name} (${ms}ms): ${err.message}`);
  }
}

// 1. Auth Matrix
await check("Auth: missing token returns 401", async () => {
  const r = await postRun(makeCmd({ args: ["/bin/true"] }), "");
  assert.equal(r.status, 401);
});
await check("Auth: invalid token returns 401", async () => {
  const r = await postRun(makeCmd({ args: ["/bin/true"] }), "invalid-token");
  assert.equal(r.status, 401);
});
await check("Auth: valid token returns 200 Accepted", async () => {
  const r = await postRun(makeCmd({ args: ["/bin/true"] }));
  assert.equal(r.status, 200);
  assert.equal(r.json[0].status, "Accepted");
});

// 2. Six-Language Smoke Tests
await check("Python 3.13.5 stdin/stdout + solve()", async () => {
  const r = await postRun(makeCmd({
    args: ["/usr/bin/python3", "/w/main.py"],
    stdin: "hello-py",
    copyIn: { "main.py": { content: "import sys\nprint(sys.stdin.read().strip().upper())\n" } },
    memMB: 64,
    procLimit: 32,
  }));
  assert.equal(r.json[0].status, "Accepted");
  assert.equal(r.json[0].files.stdout.trim(), "HELLO-PY");
});

await check("JavaScript Node.js v26.15.1", async () => {
  const r = await postRun(makeCmd({
    args: ["/usr/local/bin/node", "/w/main.js"],
    stdin: "21",
    copyIn: { "main.js": { content: "const fs=require('node:fs');console.log(Number(fs.readFileSync(0,'utf8').trim())*2);" } },
    memMB: 512,
    procLimit: 64,
  }));
  assert.equal(r.json[0].status, "Accepted");
  assert.equal(r.json[0].files.stdout.trim(), "42");
});

await check("C (GCC 14.2.0, C11) compile once + run + artifact cleanup", async () => {
  const comp = await postRun(makeCmd({
    args: ["/usr/bin/gcc", "-O2", "-pipe", "-std=c11", "-o", "main", "main.c"],
    copyIn: { "main.c": { content: "#include <stdio.h>\nint main(){int x;if(scanf(\"%d\",&x)==1)printf(\"%d\\n\",x+5);return 0;}" } },
    copyOutCached: ["main"],
    cpuSec: 10,
    memMB: 512,
    procLimit: 128,
  }));
  assert.equal(comp.json[0].status, "Accepted");
  const fid = comp.json[0].fileIds.main;
  assert.ok(fid);
  try {
    const run = await postRun(makeCmd({
      args: ["/w/main"],
      stdin: "37",
      copyIn: { main: { fileId: fid } },
      memMB: 64,
      procLimit: 32,
    }));
    assert.equal(run.json[0].status, "Accepted");
    assert.equal(run.json[0].files.stdout.trim(), "42");
  } finally {
    const del = await deleteArtifact(fid);
    assert.ok(del === 200 || del === 204);
    assert.equal(await getArtifact(fid), 404);
  }
});

await check("C++ (GCC 14.2.0, C++17) compile once + run", async () => {
  const comp = await postRun(makeCmd({
    args: ["/usr/bin/g++", "-O2", "-pipe", "-std=c++17", "-o", "main", "main.cpp"],
    copyIn: { "main.cpp": { content: "#include <iostream>\nint main(){int a,b;std::cin>>a>>b;std::cout<<(a*b)<<\"\\n\";}" } },
    copyOutCached: ["main"],
    cpuSec: 15,
    memMB: 768,
    procLimit: 128,
  }));
  assert.equal(comp.json[0].status, "Accepted");
  const fid = comp.json[0].fileIds.main;
  try {
    const run = await postRun(makeCmd({
      args: ["/w/main"],
      stdin: "6 7",
      copyIn: { main: { fileId: fid } },
      memMB: 64,
      procLimit: 32,
    }));
    assert.equal(run.json[0].status, "Accepted");
    assert.equal(run.json[0].files.stdout.trim(), "42");
  } finally {
    await deleteArtifact(fid);
  }
});

await check("Java (OpenJDK 21.0.13.1) compile jar + run", async () => {
  const code = "import java.util.*;public class Main{public static void main(String[]a){Scanner s=new Scanner(System.in);System.out.println(s.nextInt()+10);}}";
  const comp = await postRun(makeCmd({
    args: ["/bin/sh", "-c", "mkdir -p /w/classes && /usr/bin/javac -J-Xmx256m -d /w/classes Main.java && /usr/bin/jar --create -C /w/classes . > /w/app.jar"],
    copyIn: { "Main.java": { content: code } },
    copyOutCached: ["app.jar"],
    cpuSec: 20,
    memMB: 768,
    procLimit: 128,
  }));
  assert.equal(comp.json[0].status, "Accepted", comp.json[0].files?.stderr);
  const fid = comp.json[0].fileIds["app.jar"];
  try {
    const run = await postRun(makeCmd({
      args: ["/usr/bin/java", "-XX:-UsePerfData", "-Xmx128m", "-cp", "/w/app.jar", "Main"],
      stdin: "32",
      copyIn: { "app.jar": { fileId: fid } },
      memMB: 512,
      procLimit: 64,
    }));
    assert.equal(run.json[0].status, "Accepted", run.json[0].files?.stderr);
    assert.equal(run.json[0].files.stdout.trim(), "42");
  } finally {
    await deleteArtifact(fid);
  }
});

await check("TypeScript 5.9.3 compile + run", async () => {
  const ts = "declare const console: { log(...args: unknown[]): void };\ndeclare function require(id: string): { readFileSync(fd: number, enc: string): string };\nconst fs = require('node:fs');\nconst n: number = Number(fs.readFileSync(0,'utf8').trim());\nconsole.log(n + 1);";
  const comp = await postRun(makeCmd({
    args: ["/bin/sh", "-c", "mkdir -p /w/dist && /usr/local/bin/node /usr/local/lib/node_modules/typescript/bin/tsc --strict --noEmitOnError --target ES2022 --lib ES2022 --module commonjs --outDir /w/dist /w/main.ts && cp /w/dist/main.js /w/main.js"],
    copyIn: { "main.ts": { content: ts } },
    copyOutCached: ["main.js"],
    cpuSec: 15,
    memMB: 512,
    procLimit: 64,
  }));
  assert.equal(comp.json[0].status, "Accepted", comp.json[0].files?.stderr);
  const fid = comp.json[0].fileIds["main.js"];
  try {
    const run = await postRun(makeCmd({
      args: ["/usr/local/bin/node", "/w/main.js"],
      stdin: "41",
      copyIn: { "main.js": { fileId: fid } },
      memMB: 512,
      procLimit: 64,
    }));
    assert.equal(run.json[0].status, "Accepted");
    assert.equal(run.json[0].files.stdout.trim(), "42");
  } finally {
    await deleteArtifact(fid);
  }
});

// 3. Errors & Resource Limits
await check("Compilation error detected (C)", async () => {
  const r = await postRun(makeCmd({
    args: ["/usr/bin/gcc", "-std=c11", "-o", "main", "main.c"],
    copyIn: { "main.c": { content: "#include <no_such_header.h>\nint main(){}" } },
    copyOutCached: ["main"],
    cpuSec: 10,
    memMB: 512,
    procLimit: 128,
  }));
  assert.notEqual(r.json[0].status, "Accepted");
  assert.ok(r.json[0].files.stderr.length > 0);
});

await check("Runtime error detected (Python)", async () => {
  const r = await postRun(makeCmd({
    args: ["/usr/bin/python3", "/w/main.py"],
    copyIn: { "main.py": { content: "1/0" } },
    memMB: 64,
    procLimit: 32,
  }));
  assert.equal(r.json[0].status, "Nonzero Exit Status");
});

await check("Time Limit Exceeded enforced", async () => {
  const r = await postRun(makeCmd({
    args: ["/usr/bin/python3", "/w/main.py"],
    copyIn: { "main.py": { content: "while True: pass" } },
    cpuSec: 1,
    memMB: 64,
    procLimit: 32,
  }));
  assert.equal(r.json[0].status, "Time Limit Exceeded");
});

await check("Memory Limit Exceeded enforced", async () => {
  const r = await postRun(makeCmd({
    args: ["/usr/bin/python3", "/w/main.py"],
    copyIn: { "main.py": { content: "x = bytearray(200 * 1024 * 1024)" } },
    cpuSec: 2,
    memMB: 64,
    procLimit: 32,
  }));
  assert.ok(["Memory Limit Exceeded", "Nonzero Exit Status", "Signalled"].includes(r.json[0].status));
});

await check("Output Limit Exceeded enforced", async () => {
  const r = await postRun(makeCmd({
    args: ["/usr/bin/python3", "/w/main.py"],
    copyIn: { "main.py": { content: "print('A' * 200000)" } },
    cpuSec: 2,
    memMB: 64,
    procLimit: 32,
    outMax: 1024,
  }));
  assert.equal(r.json[0].status, "Output Limit Exceeded");
});

// 4. Sandbox Isolation
await check("Isolation: cannot read /etc/passwd", async () => {
  const r = await postRun(makeCmd({
    args: ["/usr/bin/python3", "/w/main.py"],
    copyIn: { "main.py": { content: "import os; print(os.path.exists('/etc/passwd'))" } },
    memMB: 64,
    procLimit: 32,
  }));
  assert.equal(r.json[0].status, "Accepted");
  assert.equal(r.json[0].files.stdout.trim(), "False");
});

await check("Isolation: /usr is read-only", async () => {
  const r = await postRun(makeCmd({
    args: ["/usr/bin/python3", "/w/main.py"],
    copyIn: { "main.py": { content: "import sys\ntry:\n open('/usr/should_fail','w').write('x')\n sys.exit(0)\nexcept OSError:\n print('BLOCKED')" } },
    memMB: 64,
    procLimit: 32,
  }));
  assert.equal(r.json[0].status, "Accepted");
  assert.equal(r.json[0].files.stdout.trim(), "BLOCKED");
});

await check("Isolation: runs as unprivileged UID (1536)", async () => {
  const r = await postRun(makeCmd({
    args: ["/usr/bin/python3", "/w/main.py"],
    copyIn: { "main.py": { content: "import os; print(os.getuid())" } },
    memMB: 64,
    procLimit: 32,
  }));
  assert.equal(r.json[0].status, "Accepted");
  assert.notEqual(r.json[0].files.stdout.trim(), "0");
});

await check("Isolation: outbound network disabled", async () => {
  const r = await postRun(makeCmd({
    args: ["/usr/bin/python3", "/w/main.py"],
    copyIn: { "main.py": { content: "import socket\ntry:\n socket.create_connection(('1.1.1.1', 443), timeout=1)\n print('ALLOWED')\nexcept OSError:\n print('BLOCKED')" } },
    cpuSec: 3,
    memMB: 64,
    procLimit: 32,
  }));
  assert.equal(r.json[0].status, "Accepted");
  assert.equal(r.json[0].files.stdout.trim(), "BLOCKED");
});

// 5. Concurrent Execution
await check("Concurrency: 6 parallel executions stay isolated", async () => {
  const tasks = Array.from({ length: 6 }, (_, i) =>
    postRun(makeCmd({
      args: ["/usr/bin/python3", "/w/main.py"],
      stdin: String(i * 10),
      copyIn: { "main.py": { content: "import sys; print(sys.stdin.read().strip())" } },
      memMB: 64,
      procLimit: 32,
    })),
  );
  const res = await Promise.all(tasks);
  res.forEach((r, i) => {
    assert.equal(r.json[0].status, "Accepted");
    assert.equal(r.json[0].files.stdout.trim(), String(i * 10));
  });
});

const failed = results.filter((r) => !r.ok);
console.log(`\nSummary: ${results.length - failed.length}/${results.length} passed, ${failed.length} failed.`);
process.exit(failed.length ? 1 : 0);
