const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const morgan = require("morgan");
const paymentRoutes = require("./routes/paymentRoutes");
const flightRoutes = require("./routes/flightRoutes");
const hotelRoutes = require("./routes/hotelRoutes");
const authRoutes = require("./routes/authRoutes");
const itineraryRoutes = require("./routes/itineraryRoutes");
const careerRoutes = require("./routes/careerRoutes");
const blogRoutes = require("./routes/blogRoutes");
const globalCareerRoutes = require("./routes/globalCareerRoutes");
const adminRoutes = require("./routes/adminRoutes");
const chatRoutes = require("./routes/chatRoutes");
const { integrationStatus } = require("./config/integrationStatus");
const { notFoundHandler, errorHandler } = require("./middleware/errorHandler");

function createApp({ getReadiness = () => ({ ready: false, database: "unknown" }) } = {}) {
  const app = express();

  app.set("trust proxy", 1);

  app.use(
    helmet({
      // Allow hotel photos from API host to render on ipnia.com
      crossOriginResourcePolicy: { policy: "cross-origin" },
      crossOriginEmbedderPolicy: false,
    })
  );

  const allowedOrigins = [
    process.env.FRONTEND_URL || "https://ipnia.com",
    "https://www.ipnia.com",
    process.env.FRONTEND_DEV_URL || "http://localhost:8080",
  ].filter(Boolean).map((origin) => {
    try { return new URL(origin).origin; } catch { return origin; }
  });

  app.use(
    cors({
      origin(origin, callback) {
        // Allow non-browser clients (webhooks, curl) with no Origin
        if (!origin) return callback(null, true);
        if (allowedOrigins.includes(origin)) return callback(null, true);
        return callback(new Error(`CORS blocked for origin: ${origin}`));
      },
      methods: ["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization", "x-api-key"],
      credentials: true,
    })
  );

  app.use(morgan(process.env.NODE_ENV === "production" ? "combined" : "dev"));

  // Capture raw body for Cashfree webhook signature verification
  app.use(
    express.json({
      verify: (req, res, buf) => {
        req.rawBody = buf.toString("utf8");
      },
    })
  );
  app.use(express.urlencoded({ extended: true }));

  app.get("/health/live", (req, res) => {
    res.json({ status: "alive", service: "IPNIA API" });
  });

  app.get("/health", (req, res) => {
    const { ready, database } = getReadiness();
    res.status(ready ? 200 : 503).json({
      status: ready ? "ready" : "not_ready",
      service: "IPNIA API",
      database,
      integrations: Object.fromEntries(Object.entries(integrationStatus()).map(([name, value]) => [name, value.configured ? "configured" : "missing"])),
    });
  });

  app.use("/api/flights", flightRoutes);
  app.use("/api/hotels", hotelRoutes);
  app.use("/api/payments", paymentRoutes);
  app.use("/api/flight-promotions", require("./routes/flightPromotionRoutes"));
  app.use("/api/auth", authRoutes);
  app.use("/api/itineraries", itineraryRoutes);
  app.use("/api/careers", careerRoutes);
  app.use("/api/global-careers", globalCareerRoutes);
  app.use("/api/blog", blogRoutes);
  app.use("/api/admin", adminRoutes);
  app.use("/api/chat", chatRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

module.exports = {
  createApp,
};
