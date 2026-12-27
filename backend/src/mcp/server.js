
require("dotenv").config();

const crypto = require("crypto");
const express = require("express");
const jwt = require("jsonwebtoken");

const { McpServer } = require("@modelcontextprotocol/sdk/server/mcp.js");

const {
  StreamableHTTPServerTransport
} = require("@modelcontextprotocol/sdk/server/streamableHttp.js");

const connectDB = require("../config/db");

const {
  registerRestaurantTools
} = require("./tools/restaurantTools");

const {
  registerDishTools
} = require("./tools/dishTools");

const {
  registerCartTools
} = require("./tools/cartTools");

const {
  registerOrderTools
} = require("./tools/orderTools");

const app = express();

app.use(express.json());

// JWT fingerprint diagnostic
console.log(
  "MCP JWT FINGERPRINT:",
  crypto.createHash("sha256")
    .update(process.env.JWT_SECRET || "")
    .digest("hex")
    .slice(0, 12)
);

// Check environment variables
if (!process.env.JWT_SECRET) {
  console.error("ERROR: JWT_SECRET is missing");
  process.exit(1);
}

// JWT authentication middleware
function authenticateToken(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({
      message: "Authentication required"
    });
  }

  const token = authHeader.substring(7).trim();

  if (!token) {
    return res.status(401).json({
      message: "Bearer token is empty"
    });
  }

  try {
    const decoded = jwt.verify(
      token,
      process.env.JWT_SECRET
    );

    if (!decoded.userId) {
      return res.status(401).json({
        message: "Token does not contain userId"
      });
    }

    req.userId = decoded.userId;
    next();

  } catch (error) {
    console.error("JWT verification error:", error.name);
    console.error("JWT error message:", error.message);

    return res.status(401).json({
      message: "Invalid or expired token"
    });
  }
}

// MCP endpoint
app.post("/mcp", authenticateToken, async (req, res) => {
  let server;
  let transport;

  try {
    server = new McpServer({
      name: "twiggy-genie",
      version: "1.0.0"
    });

    transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined
    });

    // Register all MCP tools
    registerRestaurantTools(server);
    registerDishTools(server, req.userId);
    registerCartTools(server, req.userId);
    registerOrderTools(server, req.userId);

    await server.connect(transport);

    await transport.handleRequest(req, res, req.body);

  } catch (error) {
    console.error("MCP request error:", error);

    if (!res.headersSent) {
      res.status(500).json({
        message: "MCP request failed"
      });
    }

  } finally {
    if (transport) {
      await transport.close().catch(() => {});
    }

    if (server) {
      await server.close().catch(() => {});
    }
  }
});

// Unsupported methods
app.get("/mcp", (req, res) => {
  res.sendStatus(405);
});

app.delete("/mcp", (req, res) => {
  res.sendStatus(405);
});

// Health check
app.get("/", (req, res) => {
  res.json({
    message: "Twiggy Genie MCP server is running",
    status: "OK"
  });
});

// Start MCP server
const PORT = process.env.MCP_PORT || 5001;

async function startMCPServer() {
  try {
    console.log("Connecting MCP server to MongoDB...");

    await connectDB();

    console.log("MongoDB connected successfully to MCP");

    app.listen(PORT, () => {
      console.log(
        `Twiggy Genie MCP server running on port ${PORT}`
      );

      console.log(
        "Cart tools registered: view_cart, add_to_cart, remove_from_cart, clear_cart"
      );

      console.log(
        "JWT_SECRET loaded:",
        Boolean(process.env.JWT_SECRET)
      );
    });

  } catch (error) {
    console.error(
      "MCP server startup failed:",
      error.message
    );

    process.exit(1);
  }
}

startMCPServer();
