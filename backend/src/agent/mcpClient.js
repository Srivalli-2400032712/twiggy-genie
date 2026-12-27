
const { Client } = require("@modelcontextprotocol/sdk/client/index.js");

const {
  StreamableHTTPClientTransport
} = require("@modelcontextprotocol/sdk/client/streamableHttp.js");

async function connectMcpClient(userToken) {
  if (!userToken || typeof userToken !== "string") {
    throw new Error("User authentication token is required");
  }

  const mcpUrl =
    process.env.MCP_SERVER_URL || "http://localhost:5001/mcp";

  const client = new Client({
    name: "twiggy-genie-gemini-agent",
    version: "1.0.0"
  });

  const transport = new StreamableHTTPClientTransport(
    new URL(mcpUrl),
    {
      requestInit: {
        headers: {
          Authorization: `Bearer ${userToken}`
        }
      }
    }
  );

  try {
    console.log("Connecting to MCP:", mcpUrl);

    await client.connect(transport);

    console.log("MCP client connected successfully");

    return client;

  } catch (error) {
    console.error("Original MCP connection error:", error);

    console.error("Error name:", error.name);
    console.error("Error message:", error.message);

    if (error.cause) {
      console.error("Error cause:", error.cause);
    }

    await client.close().catch(() => {});

    throw new Error("Could not connect to Twiggy Genie MCP server");
  }
}

module.exports = { connectMcpClient };
