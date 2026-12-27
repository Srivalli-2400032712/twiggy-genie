
const express = require("express");
const router = express.Router();

const jwt = require("jsonwebtoken");
const Cart = require("../models/Cart");
const Dish = require("../models/Dish");
const User = require("../models/User");
const { filterSafeDishes } = require("../services/dietarySafety");

// Verify logged-in user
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

// View cart
router.get("/", async (req, res) => {
  try {
    const user = await getUser(req, res);
    if (!user) return;

    const cart = await Cart.findOne({ user_id: user._id });
    if (!cart) {
      return res.json({ items: [], total: 0 });
    }

    const items = await Promise.all(
      cart.items.map(async (item) => {
        const dish = await Dish.findOne({ id: item.dish_id }).lean();
        return dish
          ? { dish, quantity: item.quantity }
          : null;
      })
    );

    const validItems = items.filter(Boolean);
    const total = validItems.reduce(
      (sum, item) => sum + item.dish.price * item.quantity,
      0
    );

    res.json({ items: validItems, total });
  } catch (error) {
    res.status(500).json({ message: "Could not fetch cart" });
  }
});

// Add a dish to cart
router.post("/add", async (req, res) => {
  try {
    const user = await getUser(req, res);
    if (!user) return;

    const { dish_id, quantity = 1 } = req.body;

    if (!dish_id || !Number.isInteger(quantity) || quantity < 1) {
      return res.status(400).json({ message: "Invalid dish or quantity" });
    }

    const dish = await Dish.findOne({ id: dish_id }).lean();
    if (!dish) {
      return res.status(404).json({ message: "Dish not found" });
    }

    const safeDishes = filterSafeDishes([dish], user);
    if (safeDishes.length === 0) {
      return res.status(400).json({
        message: "This dish does not match your dietary, allergen or budget preferences"
      });
    }

    let cart = await Cart.findOne({ user_id: user._id });

    if (!cart) {
      cart = new Cart({ user_id: user._id, items: [] });
    }

    const existingItem = cart.items.find(
      (item) => item.dish_id === dish_id
    );

    if (existingItem) {
      existingItem.quantity += quantity;
    } else {
      cart.items.push({ dish_id, quantity });
    }

    await cart.save();

    res.json({ message: "Dish added to cart", cart });
  } catch (error) {
    res.status(500).json({ message: "Could not add dish to cart" });
  }
});

// Remove a dish from cart
router.delete("/:dishId", async (req, res) => {
  try {
    const user = await getUser(req, res);
    if (!user) return;

    const cart = await Cart.findOne({ user_id: user._id });
    if (!cart) {
      return res.status(404).json({ message: "Cart not found" });
    }

    cart.items = cart.items.filter(
      (item) => item.dish_id !== req.params.dishId
    );

    const cartDishes = await Dish.find({
  id: { $in: cart.items.map(item => item.dish_id) }
}).lean();

const cartTotal = cart.items.reduce((sum, item) => {
  const dish = cartDishes.find(d => d.id === item.dish_id);
  return sum + (dish ? dish.price * item.quantity : 0);
}, 0);

if (cartTotal > user.budget) {
  return res.status(400).json({
    message: "Cart total exceeds your budget",
    cartTotal,
    budget: user.budget
  });
}

await cart.save();

res.json({ message: "Dish added to cart", cart, total: cartTotal });
  } catch (error) {
    res.status(500).json({ message: "Could not remove dish" });
  }
});

module.exports = router;
