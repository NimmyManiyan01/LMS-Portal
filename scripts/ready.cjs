// Use the installed backend driver on Windows, not a container-local ping.
const { createRequire } = require("node:module");
const req = createRequire(require.resolve("../backend/package.json"));
const mongoose = req("mongoose");
const { mongoUri, isProduction } = req("./src/config/env");
const { isDevSmtpActive } = req("./src/services/auth/devSmtpEmail");
const assert = require("node:assert/strict");
const net = require("node:net");
const { setTimeout: delay } = require("node:timers/promises");

async function database() {
  const client = new mongoose.mongo.MongoClient(mongoUri, { serverSelectionTimeoutMS: 3000 });
  try {
    await client.connect();
    const db = client.db();
    const hello = await db.command({ hello: 1 });
    assert(hello.isWritablePrimary && hello.setName === "rs0");
    assert.deepEqual(hello.hosts, ["localhost:27017"]);
    assert.match((await db.command({ buildInfo: 1 })).version, /^8\./);
    const { authInfo } = await db.command({ connectionStatus: 1 });
    assert(authInfo.authenticatedUsers.some(u => u.user === "lms_app" && u.db === "lms_local"));
    assert(authInfo.authenticatedUserRoles.some(r => r.role === "readWrite" && r.db === "lms_local"));
    await client.withSession(async session => {
      session.startTransaction({ readConcern: { level: "snapshot" } });
      await db.collection("portable_readiness").findOne({}, { session });
      await session.commitTransaction();
    });
  } finally { await client.close(); }
}

async function compiler() {
  const body = JSON.stringify({ cmd: [{ args: ["/bin/true"], files: [
    { src: "/dev/null" }, { name: "stdout", max: 1024 }, { name: "stderr", max: 1024 }
  ], cpuLimit: 1e9, clockLimit: 3e9, memoryLimit: 33554432, procLimit: 8 }] });
  for (const token of ["", process.env.GO_JUDGE_AUTH_TOKEN]) {
    const headers = { "Content-Type": "application/json" };
    if (token) headers.Authorization = "Bearer " + token;
    const res = await fetch(process.env.GO_JUDGE_URL + "/run", {
      headers, body, method: "POST", redirect: "error", signal: AbortSignal.timeout(6000)
    });
    if (!token) assert.equal(res.status, 401);
    else {
      assert.equal(res.status, 200);
      assert.equal((await res.json())[0].status, "Accepted");
    }
  }
}

async function mailpit() {
  await new Promise((resolve, reject) => {
    const s = net.connect(Number(process.env.DEV_SMTP_PORT), process.env.DEV_SMTP_HOST);
    s.setTimeout(3000, () => s.destroy(new Error("timeout")));
    s.once("error", reject);
    s.once("close", () => reject(new Error("SMTP closed")));
    s.once("data", data => { s.destroy(); /^220 /.test(data) ? resolve() : reject(new Error("SMTP")); });
  });
  assert((await fetch("http://127.0.0.1:8025/", {redirect:"error", signal:AbortSignal.timeout(3000)})).ok);
}

async function main() {
  assert(!isProduction && isDevSmtpActive());
  assert(/^mongodb:\/\/lms_app:[a-f0-9]{64}@127\.0\.0\.1:27017\/lms_local\?authSource=lms_local&replicaSet=rs0&directConnection=true$/.test(mongoUri));
  assert.equal(process.env.GO_JUDGE_URL, "http://127.0.0.1:5050");
  assert(/^[a-f0-9]{64}$/.test(process.env.GO_JUDGE_AUTH_TOKEN));
  assert.equal(process.env.DEV_SMTP_HOST, "127.0.0.1");
  assert.equal(process.env.DEV_SMTP_PORT, "1025");
  for (const check of [database, compiler, mailpit]) {
    for (let i = 0; ; i++) {
      try { await check(); console.log(check.name, "ready"); break; }
      catch {
        if (i >= 9) throw new Error(check.name);
        await delay(1000);
      }
    }
  }
}
main().catch(e => {
  console.error("Readiness failed:", ["database","compiler","mailpit"].includes(e.message) ? e.message : "local configuration");
  process.exitCode = 1;
});
