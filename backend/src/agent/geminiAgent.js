
const { GoogleGenAI } = require("@google/genai");
const { SYSTEM_PROMPT } = require("./systemPrompt");
const { connectMcpClient } = require("./mcpClient");
const {
  getGeminiToolDeclarations,
  executeMcpTool
} = require("./toolIntegration");

if (!process.env.GEMINI_API_KEY) {
  throw new Error("GEMINI_API_KEY is missing");
}

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY
});

async function generateAgentResponse(userMessage, userToken) {
  if (!userMessage?.trim()) throw new Error("Invalid message");
  if (!userToken) throw new Error("Authentication required");

  let client;

  try {
    client = await connectMcpClient(userToken);

    const { tools } = await client.listTools();
    const declarations = getGeminiToolDeclarations(tools);

    console.log("Available Gemini tools:", declarations.map(t => t.name));

    // Handle clear-cart requests directly and reliably.
    if (/\b(clear|empty|delete|remove all)\b.*\bcart\b|\bcart\b.*\b(clear|empty)\b/i.test(userMessage)) {
      const result = await executeMcpTool(client, "clear_cart", {});
      return {
        reply: "Your cart has been cleared successfully.",
        orderPreview: null
      };
    }

    const contents = [{
      role: "user",
      parts: [{ text: userMessage.trim() }]
    }];

    for (let round = 0; round < 5; round++) {
      const response = await ai.models.generateContent({
        model: "gemini-3.5-flash-lite",
        contents,
        config: {
          systemInstruction: SYSTEM_PROMPT,
          maxOutputTokens: 500,
          tools: [{ functionDeclarations: declarations }]
        }
      });

      const calls = response.functionCalls || [];

      if (!calls.length) {
        return {
          reply: response.text || "How can I help you?",
          orderPreview: null
        };
      }

      contents.push(response.candidates[0].content);

      const responses = [];

      for (const call of calls) {
        const result = await executeMcpTool(
          client,
          call.name,
          call.args || {}
        );

        responses.push({
          functionResponse: {
            name: call.name,
            response: { output: result }
          }
        });
      }

      contents.push({
        role: "user",
        parts: responses
      });
    }

    return {
      reply: "Please try that request again.",
      orderPreview: null
    };

  } catch (error) {
    console.error("Agent error:", error.message);
    throw new Error("Twiggy Genie is temporarily unable to process your request");
  } finally {
    if (client) await client.close().catch(() => {});
  }
}

module.exports = { generateAgentResponse };
