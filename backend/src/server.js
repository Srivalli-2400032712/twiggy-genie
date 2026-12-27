
require("dotenv").config();

const crypto = require("crypto");
const express = require("express");
const cors = require("cors");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const connectDB = require("./config/db");
const User = require("./models/User");

const { generateAgentResponse } = require("./agent/geminiAgent");
const { connectMcpClient } = require("./agent/mcpClient");

const app = express();

console.log(
  "BACKEND JWT FINGERPRINT:",
  crypto.createHash("sha256")
    .update(process.env.JWT_SECRET || "")
    .digest("hex")
    .slice(0, 12)
);

const restaurantRoutes = require("./routes/restaurants");
const dishRoutes = require("./routes/dishes");
const cartRoutes = require("./routes/cart");
const orderRoutes = require("./routes/orders");

app.use(cors({
  origin: process.env.FRONTEND_URL || "http://localhost:5173"
}));

app.use(express.json({ limit: "20kb" }));

app.use("/api/restaurants", restaurantRoutes);
app.use("/api/dishes", dishRoutes);
app.use("/api/cart", cartRoutes);
app.use("/api/orders", orderRoutes);

const validDiets = [
  "veg",
  "jain",
  "eggetarian",
  "nonveg"
];

function createToken(user) {
  return jwt.sign(
    { userId: user._id },
    process.env.JWT_SECRET,
    { expiresIn: "7d" }
  );
}

function authenticateUser(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({
      error: "Authentication required"
    });
  }

  const token = authHeader.substring(7).trim();

  if (!token) {
    return res.status(401).json({
      error: "Authentication token is empty"
    });
  }

  try {
    const decoded = jwt.verify(
      token,
      process.env.JWT_SECRET
    );

    if (!decoded.userId) {
      return res.status(401).json({
        error: "Invalid authentication token"
      });
    }

    req.userId = decoded.userId;
    req.userToken = token;

    next();

  } catch (error) {
    return res.status(401).json({
      error: "Invalid or expired token"
    });
  }
}

// Health check
app.get("/", (req, res) => {
  res.json({
    message: "Twiggy Genie API is running",
    status: "OK"
  });
});

// AI chat
app.post(
  "/api/agent/chat",
  authenticateUser,
  async (req, res) => {
    try {
      const { message } = req.body;

      if (
        typeof message !== "string" ||
        !message.trim() ||
        message.length > 2000
      ) {
        return res.status(400).json({
          error: "Message must contain 1 to 2000 characters"
        });
      }

      const user = await User.findById(req.userId);

      if (!user) {
        return res.status(404).json({
          error: "User not found"
        });
      }

      const agentResult = await generateAgentResponse(
        message.trim(),
        req.userToken
      );

      return res.json({
        success: true,
        reply: agentResult.reply,
        orderPreview: agentResult.orderPreview || null
      });

    } catch (error) {
      console.error("AI chat error:", error.message);

      return res.status(503).json({
        success: false,
        error: "Twiggy Genie is temporarily unavailable"
      });
    }
  }
);

// Confirm order after explicit user approval
app.post(
  "/api/order-confirmations/confirm",
  authenticateUser,
  async (req, res) => {
    let mcpClient;

    try {
      const { confirmation_id } = req.body;

      const uuidRegex =
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

      if (
        typeof confirmation_id !== "string" ||
        !uuidRegex.test(confirmation_id)
      ) {
        return res.status(400).json({
          success: false,
          error: "A valid confirmation ID is required"
        });
      }

      mcpClient = await connectMcpClient(req.userToken);

      const result = await mcpClient.callTool({
        name: "confirm_order",
        arguments: {
          confirmation_id,
          user_approved: true
        }
      });

      if (result.isError) {
        const message = (result.content || [])
          .filter(item => item.type === "text")
          .map(item => item.text)
          .join("\n");

        return res.status(400).json({
          success: false,
          error: message || "Order confirmation failed"
        });
      }

      return res.json({
        success: true,
        result: result.content
      });

    } catch (error) {
      console.error("Order confirmation error:", error.message);

      return res.status(500).json({
        success: false,
        error: "Could not confirm the order"
      });

    } finally {
      if (mcpClient) {
        await mcpClient.close().catch(() => {});
      }
    }
  }
);

// Create evaluation user with optional delivery address
app.post("/api/eval/token", async (req, res) => {
  try {
    const {
      diet,
      allergens,
      city,
      budget = 500,
      address
    } = req.body;

    if (
      !validDiets.includes(diet) ||
      !Array.isArray(allergens) ||
      typeof city !== "string" ||
      !city.trim() ||
      !Number.isFinite(budget) ||
      budget <= 0 ||
      (
        address !== undefined &&
        (
          typeof address !== "string" ||
          address.trim().length < 5
        )
      )
    ) {
      return res.status(400).json({
        error: "Invalid user profile or delivery address"
      });
    }

    const user = await User.create({
      diet,
      allergens: allergens.map(a =>
        String(a).trim().toLowerCase()
      ),
      city: city.trim(),
      budget,
      address: address ? address.trim() : ""
    });

    return res.status(201).json({
      token: createToken(user),
      message: "User profile created"
    });

  } catch (error) {
    console.error("Evaluation token error:", error.message);

    return res.status(500).json({
      error: "Could not create evaluation token"
    });
  }
});

// Signup
app.post("/api/auth/signup", async (req, res) => {
  try {
    const {
      name,
      email,
      password,
      address,
      diet,
      allergens,
      city,
      budget = 500
    } = req.body;

    if (
      typeof name !== "string" ||
      !name.trim() ||
      typeof email !== "string" ||
      !email.trim() ||
      typeof password !== "string" ||
      !validDiets.includes(diet) ||
      typeof city !== "string" ||
      !city.trim()
    ) {
      return res.status(400).json({
        error: "Please provide valid registration details"
      });
    }

    if (password.length < 8) {
      return res.status(400).json({
        error: "Password must contain at least 8 characters"
      });
    }

    if (
      !Number.isFinite(budget) ||
      budget <= 0 ||
      (allergens !== undefined && !Array.isArray(allergens)) ||
      (address !== undefined &&
        (typeof address !== "string" || address.trim().length < 5))
    ) {
      return res.status(400).json({
        error: "Invalid budget, allergens or address"
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    const existing = await User.findOne({
      email: normalizedEmail
    });

    if (existing) {
      return res.status(409).json({
        error: "Email already registered"
      });
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      password: hashedPassword,
      address: address ? address.trim() : "",
      diet,
      allergens: Array.isArray(allergens)
        ? allergens.map(a => String(a).toLowerCase().trim())
        : [],
      city: city.trim(),
      budget
    });

    return res.status(201).json({
      token: createToken(user),
      message: "Registration successful"
    });

  } catch (error) {
    console.error("Signup error:", error.message);

    return res.status(500).json({
      error: "Registration failed"
    });
  }
});

// Login
app.post("/api/auth/login", async (req, res) => {
  try {
    const { email, password } = req.body;

    if (
      typeof email !== "string" ||
      typeof password !== "string" ||
      !email.trim() ||
      !password
    ) {
      return res.status(400).json({
        error: "Email and password are required"
      });
    }

    const user = await User.findOne({
      email: email.trim().toLowerCase()
    });

    if (
      !user ||
      !user.password ||
      !(await bcrypt.compare(password, user.password))
    ) {
      return res.status(401).json({
        error: "Invalid email or password"
      });
    }

    return res.json({
      token: createToken(user),
      message: "Login successful"
    });

  } catch (error) {
    console.error("Login error:", error.message);

    return res.status(500).json({
      error: "Login failed"
    });
  }
});

// Start server
const PORT = process.env.PORT || 5000;

async function startServer() {
  try {
    if (!process.env.JWT_SECRET) {
      throw new Error("JWT_SECRET is missing from .env");
    }

    await connectDB();

    app.listen(PORT, () => {
      console.log(`Twiggy Genie running on port ${PORT}`);
      console.log("AI chat endpoint: /api/agent/chat");
      console.log("Order confirmation endpoint: /api/order-confirmations/confirm");
    });

  } catch (error) {
    console.error("Server startup failed:", error.message);
    process.exit(1);
  }
}

startServer();
