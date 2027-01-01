// Run via mongosh inside mongo. Ignore the temporary standalone init server.
const admin = db.getSiblingDB("admin");
const hello = admin.hello();
if (!hello.isreplicaset && !hello.setName) quit(2);
const auth = admin.auth("lmsBootstrap", require("fs").readFileSync("/data/db/.bootstrap-password","utf8"));
if (auth !== 1 && !auth.ok) quit(3);
if (!hello.setName) {
  if (!admin.runCommand({replSetInitiate: {
    _id: "rs0", members: [{_id: 0, host: "localhost:27017"}]
  }}).ok) quit(4);
}
for (let i = 0; i < 60 && !admin.hello().isWritablePrimary; i++) sleep(500);
const h = admin.hello();
if (!h.isWritablePrimary || h.setName !== "rs0" || h.hosts.length !== 1 ||
    h.hosts[0] !== "localhost:27017") quit(5);
const localDb = db.getSiblingDB("lms_local");
if (!localDb.getUser("lms_app")) {
  const pwd = process.env.LMS_APP_PASSWORD;
  if (!/^[a-f0-9]{64}$/.test(pwd)) quit(6);
  localDb.createUser({user: "lms_app", pwd, roles: [{role:"readWrite", db:"lms_local"}]});
}
quit(0);
