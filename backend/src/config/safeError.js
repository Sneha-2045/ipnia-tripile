// Keep operational errors useful without logging connection strings or secrets.
function safeError(error) {
  let message = String(error?.message || error || "Unknown error");
  message = message.replace(/mongodb(?:\+srv)?:\/\/[^\s"'`]+/gi, "[redacted MongoDB URI]");
  for (const [name, value] of Object.entries(process.env)) {
    if (value && value.length >= 4 && /(?:SECRET|PASSWORD|TOKEN|API_KEY|MONGODB_URI|PRIVATE_KEY)/i.test(name)) {
      message = message.split(value).join("[redacted]");
    }
  }
  return { name: error?.name || "Error", code: error?.code, syscall: error?.syscall, message };
}

module.exports = { safeError };
