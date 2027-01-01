const crypto = require("node:crypto");
const Session = require("../models/Session");
const { roles } = require("../config/permissions");
const { sessionSecret } = require("../config/env");
const cacheService = require("../services/cacheService");

function parseCookies(cookieHeader) {
  const cookies = {};
  if (!cookieHeader) return cookies;
  const parts = cookieHeader.split(";");
  for (const part of parts) {
    const eqIdx = part.indexOf("=");
    if (eqIdx < 0) continue;
    const key = part.slice(0, eqIdx).trim();
    const val = part.slice(eqIdx + 1).trim();
    if (key) cookies[key] = val;
  }
  return cookies;
}

async function authenticate(req, res, next) {
  try {
    const authHeader = (req.headers.authorization || "").trim();
    const bearerToken = authHeader.startsWith("Bearer ")
      ? authHeader.slice(7).trim()
      : authHeader;
    const cookies = parseCookies(req.headers.cookie);
    const adminRoute = /^\/api\/(?:admin|auth\/admin)(?:\/|\?|$)/.test(req.originalUrl);
    const sessionToken = bearerToken || (adminRoute ? cookies.kgs_admin_session : cookies.kgs_session);

    if (!sessionToken) {
      return res.status(401).json({ error: "Authentication required" });
    }

    const tokenHash = crypto
      .createHmac("sha256", sessionSecret)
      .update(sessionToken)
      .digest("hex");

    const cacheKey = `session:${tokenHash}`;
    const cached = await cacheService.get(cacheKey);

    if (cached) {
      req.session = cached.session;
      req.session.tokenHash = tokenHash;
      if (cached.adminId) {
        if (cached.adminId.active !== true) {
          await cacheService.del(cacheKey);
          return res.status(401).json({ error: "Authentication required" });
        }
        req.admin = cached.adminId;
        if (!req.admin.id && req.admin._id) req.admin.id = String(req.admin._id);
        req.auth = {
          sub: String(cached.adminId._id || cached.adminId.id),
          role: "ADMIN",
        };
        return next();
      } else if (cached.studentId) {
        if (cached.studentId.accountStatus && cached.studentId.accountStatus !== "ACTIVE") {
          await cacheService.del(cacheKey);
          return res.status(401).json({ error: "Authentication required" });
        }
        req.student = cached.studentId;
        if (!req.student.id && req.student._id) req.student.id = String(req.student._id);
        req.auth = {
          sub: String(cached.studentId._id || cached.studentId.id),
          role: "STUDENT",
        };
        return next();
      }
    }

    const session = await Session.findOne({
      tokenHash,
      expiresAt: { $gt: new Date() },
    })
      .populate("studentId")
      .populate("adminId");

    if (!session) {
      return res.status(401).json({ error: "Authentication required" });
    }

    req.session = session;

    if (session.adminId) {
      if (session.adminId.active !== true) {
        return res.status(401).json({ error: "Authentication required" });
      }
      req.admin = session.adminId;
      req.auth = {
        sub: String(session.adminId._id || session.adminId.id),
        role: "ADMIN",
      };

      const adminObj = session.adminId.toObject ? session.adminId.toObject() : session.adminId;
      if (adminObj && !adminObj.id && adminObj._id) {
        adminObj.id = String(adminObj._id);
      }

      await cacheService.set(cacheKey, {
        session: { _id: session._id, id: String(session._id), expiresAt: session.expiresAt },
        adminId: adminObj,
      }, 120);
    } else if (session.studentId) {
      if (session.studentId.accountStatus && session.studentId.accountStatus !== "ACTIVE") {
        return res.status(401).json({ error: "Authentication required" });
      }
      req.student = session.studentId;
      req.auth = {
        sub: String(session.studentId._id || session.studentId.id),
        role: "STUDENT",
      };

      const studentObj = session.studentId.toObject ? session.studentId.toObject() : session.studentId;
      if (studentObj && !studentObj.id && studentObj._id) {
        studentObj.id = String(studentObj._id);
      }

      await cacheService.set(cacheKey, {
        session: { _id: session._id, id: String(session._id || session.id), expiresAt: session.expiresAt },
        studentId: studentObj,
      }, 120);
    } else {
      return res.status(401).json({ error: "Authentication required" });
    }

    next();
  } catch (error) {
    res.status(401).json({ error: "Authentication required" });
  }
}

function requirePermission(permission) {
  return [
    authenticate,
    (req, res, next) => {
      if (
        req.auth.role === "STUDENT" ||
        !roles[req.auth.role]?.includes(permission)
      ) {
        return res.status(403).json({ error: "Insufficient permission" });
      }
      next();
    },
  ];
}

module.exports = { authenticate, requirePermission };
