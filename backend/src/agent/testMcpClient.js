
require("dotenv").config();

const { connectMcpClient } = require("./mcpClient");

async function testMcpClient() {
  let client;

  try {
    const token = process.env.TEST_USER_TOKEN;

    if (!token) {
      throw new Error("TEST_USER_TOKEN is missing from .env");
    }

    client = await connectMcpClient(token);

    const result = await client.listTools();

    console.log("\nConnected to Twiggy Genie MCP!");

    console.log("\nAvailable tools:");

    result.tools.forEach((tool, index) => {
      console.log(`${index + 1}. ${tool.name}`);
    });

    console.log("\nTotal tools:", result.tools.length);

  } catch (error) {
    console.error("MCP test failed:", error.message);

  } finally {
    if (client) {
      await client.close();
    }
  }
}

testMcpClient();
