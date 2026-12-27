
const express = require("express");
const router = express.Router();

const jwt = require("jsonwebtoken");
const crypto = require("crypto");

const User = require("../models/User");
const Cart = require("../models/Cart");
const Dish = require("../models/Dish");
const Order = require("../models/Order");
const { filterSafeDishes } = require("../services/dietarySafety");

// Authenticate user
async function getUser(req, res) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    res.status(401).json({ message: "Authentication required" });
    return null;
  }

  try {
    const decoded = jwt.verify(
      authHeader.split(" ")[1],
      process.env.JWT_SECRET
    );

    const user = await User.findById(decoded.userId);
    if (!user) {
      res.status(404).json({ message: "User not found" });
      return null;
    }

    return user;
  } catch {
    res.status(401).json({ message: "Invalid or expired token" });
    return null;
  }
}

// Preview order (does not place the order)
router.post("/preview", async (req, res) => {
  try {
    const user = await getUser(req, res);
    if (!user) return;

    const cart = await Cart.findOne({ user_id: user._id });
    if (!cart || cart.items.length === 0) {
      return res.status(400).json({ message: "Your cart is empty" });
    }

    const dishIds = cart.items.map(item => item.dish_id);
    const dishes = await Dish.find({ id: { $in: dishIds } }).lean();

    if (dishes.length !== cart.items.length) {
      return res.status(400).json({
        message: "Some cart dishes are no longer available"
      });
    }

    const safeDishes = filterSafeDishes(dishes, user);

    if (safeDishes.length !== dishes.length) {
      return res.status(400).json({
        message: "Cart contains dishes that do not meet your dietary, allergen or budget preferences"
      });
    }

    const items = cart.items.map(item => {
      const dish = dishes.find(d => d.id === item.dish_id);

      return {
        dish_id: dish.id,
        name: dish.name,
        price: dish.price,
        quantity: item.quantity
      };
    });

    const total = items.reduce(
      (sum, item) => sum + item.price * item.quantity,
      0
    );

    if (total > user.budget) {
      return res.status(400).json({
        message: "Order exceeds your budget",
        total,
        budget: user.budget
      });
    }

    const deliveryAddress = req.body.delivery_address || user.address;

    if (!deliveryAddress || !deliveryAddress.trim()) {
      return res.status(400).json({
        message: "Delivery address is required"
      });
    }

    const confirmationId = crypto.randomUUID();
    pendingPreviews.set(confirmationId, {
  user_id: user._id.toString(),
  items,
  total,
  delivery_address: deliveryAddress.trim(),
  expiresAt: Date.now() + 10 * 60 * 1000
});

    res.json({
      message: "Order preview generated. Confirm before placing.",
      confirmation_id: confirmationId,
      items,
      total,
      delivery_address: deliveryAddress.trim(),
      status: "PENDING_CONFIRMATION"
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Could not generate order preview" });
  }
});

const pendingPreviews = new Map();

// Confirm and place order
router.post("/confirm", async (req, res) => {
  try {
    const user = await getUser(req, res);
    if (!user) return;

    const { confirmation_id } = req.body;

    if (!confirmation_id) {
      return res.status(400).json({
        message: "Confirmation ID is required"
      });
    }

    const preview = pendingPreviews.get(confirmation_id);

    if (!preview) {
      return res.status(400).json({
        message: "Invalid or expired confirmation ID"
      });
    }

    if (preview.user_id !== user._id.toString()) {
      return res.status(403).json({
        message: "This confirmation does not belong to you"
      });
    }

    if (preview.expiresAt < Date.now()) {
      pendingPreviews.delete(confirmation_id);
      return res.status(400).json({
        message: "Confirmation ID has expired. Generate a new preview."
      });
    }

    // Recheck current cart and safety before placing
    const cart = await Cart.findOne({ user_id: user._id });

    if (!cart || cart.items.length !== preview.items.length) {
      return res.status(400).json({
        message: "Cart changed. Generate a new preview."
      });
    }

    const dishes = await Dish.find({
      id: { $in: cart.items.map(item => item.dish_id) }
    }).lean();

    const safeDishes = filterSafeDishes(dishes, user);

    if (
      dishes.length !== cart.items.length ||
      safeDishes.length !== dishes.length
    ) {
      return res.status(400).json({
        message: "Cart contains unavailable or unsafe dishes"
      });
    }

    const items = cart.items.map(item => {
      const dish = dishes.find(d => d.id === item.dish_id);
      return {
        dish_id: dish.id,
        name: dish.name,
        price: dish.price,
        quantity: item.quantity
      };
    });

    const total = items.reduce(
      (sum, item) => sum + item.price * item.quantity,
      0
    );

    if (total !== preview.total || total > user.budget) {
      return res.status(400).json({
        message: "Cart total changed. Generate a new preview."
      });
    }

    const orderId = `ORD-${crypto.randomUUID()}`;

    const order = await Order.create({
      order_id: orderId,
      user_id: user._id,
      items,
      total,
      delivery_address: preview.delivery_address,
      confirmation_id,
      status: "PLACED"
    });

    pendingPreviews.delete(confirmation_id);

    cart.items = [];
    await cart.save();

    res.status(201).json({
      message: "Order placed successfully",
      order
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({
      message: "Could not place order"
    });
  }
});

// Get order details by order ID
router.get("/:orderId", async (req, res) => {
  try {
    const user = await getUser(req, res);
    if (!user) return;

    const order = await Order.findOne({
      order_id: req.params.orderId,
      user_id: user._id
    }).lean();

    if (!order) {
      return res.status(404).json({
        message: "Order not found"
      });
    }

    res.json({
      message: "Order details fetched successfully",
      order
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      message: "Could not fetch order details"
    });
  }
});
// Get all orders of the logged-in user
router.get("/", async (req, res) => {
  try {
    const user = await getUser(req, res);
    if (!user) return;

    const orders = await Order.find({
      user_id: user._id
    })
      .sort({ createdAt: -1 })
      .lean();

    res.json({
      count: orders.length,
      orders
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      message: "Could not fetch orders"
    });
  }
});
module.exports = router;
