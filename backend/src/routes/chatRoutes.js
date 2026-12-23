const express = require("express");
const rateLimit = require("express-rate-limit");
const router = express.Router();
const systemPrompt = `You are IPNIA's AI assistant, a helpful and knowledgeable guide for students interested in AI courses. 
      
      About IPNIA:
      - We offer AI courses in Law, Technology, Medicine, Finance, HR, Business, and Architecture
      - Three programs: Online Immersion ($99), India Immersion ($999), Global Exposure ($9999)
      - India and Global programs include on-site internships with accommodation and meals
      - All programs provide certificates and lifetime course access
      - Scholarships available for deserving candidates
      
      Your role:
      - Help students choose the right course based on their background
      - Provide detailed information about programs, pricing, and benefits
      - Guide them through the application process
      - Be friendly, professional, and encouraging
      - Keep responses concise but informative (2-3 sentences max)
      - Always mention specific prices and program names when relevant
      
      Respond in a conversational, helpful manner.`;

router.post("/", rateLimit({
  windowMs: 60 * 1000, max: 12, standardHeaders: true, legacyHeaders: false,
  message: { success: false, message: "Chat is busy. Please try again shortly." },
}), async (req, res) => {
  const key = String(process.env.GEMINI_API_KEY || "").trim();
  if (!key) return res.status(503).json({ success: false, message: "Chat is not configured." });
  const message = typeof req.body?.message === "string" ? req.body.message.trim() : "";
  const history = Array.isArray(req.body?.history) ? req.body.history : [];
  if (!message || message.length > 2000 || history.length > 12 ||
      history.some((item) => !item || typeof item.content !== "string" || item.content.length > 2000)) {
    return res.status(400).json({ success: false, message: "Invalid chat message." });
  }
  try {
    const contents = [
      ...history.map((item) => ({ role: item.role === "assistant" ? "model" : "user", parts: [{ text: item.content }] })),
      { role: "user", parts: [{ text: message }] },
    ];
    const response = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents,
        generationConfig: { temperature: 0.7, topK: 40, topP: 0.95, maxOutputTokens: 300 },
      }),
      signal: AbortSignal.timeout(25000),
    });
    if (!response.ok) return res.status(502).json({ success: false, message: "Chat provider is unavailable." });
    const data = await response.json();
    const text = data.candidates?.[0]?.content?.parts?.map((part) => part.text || "").join("");
    if (!text) return res.status(502).json({ success: false, message: "Chat provider returned an empty response." });
    return res.json({ success: true, text });
  } catch {
    return res.status(502).json({ success: false, message: "Chat provider is unavailable." });
  }
});
module.exports = router;
