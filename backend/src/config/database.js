const mongoose = require("mongoose");
const { safeError } = require("./safeError");

let listenersRegistered = false;

function databaseStatus() {
  return ["disconnected", "connected", "connecting", "disconnecting"][mongoose.connection.readyState] || "unknown";
}

async function connectDatabase(uri) {
  if (!uri) {
    throw new Error("MONGODB_URI is not configured");
  }

  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  mongoose.set("strictQuery", true);

  if (!listenersRegistered) {
    listenersRegistered = true;
    mongoose.connection.on("connected", () => console.info("[mongo] Connected"));
    mongoose.connection.on("error", (err) => console.error("[mongo] Connection error", safeError(err)));
    mongoose.connection.on("disconnected", () => console.warn("[mongo] Disconnected"));
  }

  await mongoose.connect(uri, {
    maxPoolSize: 10,
    serverSelectionTimeoutMS: 10000,
    connectTimeoutMS: 10000,
  });

  return mongoose.connection;
}

async function disconnectDatabase() {
  if (mongoose.connection.readyState === 0) return;
  await mongoose.disconnect();
  console.log("[mongo] Connection closed");
}

module.exports = {
  connectDatabase,
  disconnectDatabase,
  databaseStatus,
};
