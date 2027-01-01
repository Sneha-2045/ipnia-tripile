const { performance } = require("node:perf_hooks");
const { safeError } = require("./config/safeError");

const bootStarted = performance.now();
let server;
let database;
let scheduler;
let flightDiscovery;
let initialized = false;
let shuttingDown = false;
let startupDeadline;

function log(event, details = {}) {
  console.info("[STARTUP]", JSON.stringify({
    event,
    elapsedMs: Math.round(performance.now() - bootStarted),
    ...details,
  }));
}

async function stage(name, operation) {
  const started = performance.now();
  try {
    const result = await operation();
    log(name, { durationMs: Math.round(performance.now() - started) });
    return result;
  } catch (error) {
    console.error("[STARTUP]", JSON.stringify({
      event: name + " failed",
      durationMs: Math.round(performance.now() - started),
      error: safeError(error),
    }));
    throw error;
  }
}

async function shutdown(exitCode, reason) {
  if (shuttingDown) return;
  shuttingDown = true;
  initialized = false;
  clearTimeout(startupDeadline);
  console.info("[server] Shutting down", { reason, exitCode });
  scheduler?.stopBlogAutomationScheduler();
  flightDiscovery?.stopFlightDiscovery();
  const deadline = setTimeout(() => process.exit(exitCode || 1), 10000);
  try {
    if (server?.listening) {
      await new Promise((resolve) => {
        server.close(resolve);
        server.closeIdleConnections?.();
      });
    }
    await database?.disconnectDatabase();
  } catch (error) {
    console.error("[server] Shutdown failed", safeError(error));
    exitCode = 1;
  } finally {
    clearTimeout(deadline);
    process.exit(exitCode);
  }
}

function fatal(error, reason) {
  console.error("[server] " + reason, safeError(error));
  void shutdown(1, reason);
}

process.on("uncaughtException", (error) => fatal(error, "Uncaught exception"));
process.on("unhandledRejection", (error) => fatal(error, "Unhandled rejection"));
process.on("SIGINT", () => void shutdown(0, "SIGINT"));
process.on("SIGTERM", () => void shutdown(0, "SIGTERM"));

async function start() {
  log("Backend process started");
  startupDeadline = setTimeout(() => {
    fatal(new Error("Startup exceeded 45 seconds; check the last startup stage"), "Startup deadline exceeded");
  }, 45000);
  require("dotenv").config({ quiet: true });
  log("Environment loaded");

  const port = Number(process.env.PORT || 5000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("PORT must be an integer between 1 and 65535");
  }

  database = require("./config/database");
  scheduler = require("./services/blogScheduler");
  const app = await stage("Routes registered", () => require("./app").createApp({
    getReadiness: () => {
      const status = database.databaseStatus();
      return { ready: initialized && !shuttingDown && status === "connected", database: status };
    },
  }));

  await stage("Express server listening", () => new Promise((resolve, reject) => {
    server = app.listen(port, "0.0.0.0");
    server.once("error", reject);
    server.once("listening", () => {
      server.removeListener("error", reject);
      resolve();
    });
  }));

  if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI is required");
  log("MongoDB connection starting");
  await stage("MongoDB connected", () => database.connectDatabase(process.env.MONGODB_URI));
  await stage("Cashfree configuration validated", () => require("./config/cashfree").getCashfreeConfig());

  if (shuttingDown) return;
  initialized = true;
  clearTimeout(startupDeadline);
  log("Health endpoint ready", { port, host: "0.0.0.0" });

  // These indexes improve cache cleanup and lookup performance. The document
  // _id indexes already exist, so building secondary indexes need not delay readiness.
  void stage("JSearch indexes initialized", () => Promise.all([
    require("./models/JSearchMonthlyUsage").createIndexes(),
    require("./models/JSearchSearchCache").createIndexes(),
  ])).catch((error) => {
    console.error("[server] Background index initialization failed", safeError(error));
  });

  scheduler.startBlogAutomationScheduler();
  flightDiscovery = require("./services/flightDealDiscovery");
  flightDiscovery.startFlightDiscovery();
}

start().catch((error) => fatal(error, "Startup failed"));
