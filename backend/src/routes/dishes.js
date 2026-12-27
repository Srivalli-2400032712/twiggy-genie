const User = require("../models/User");
const { filterSafeDishes } = require("../services/dietarySafety");
const jwt = require("jsonwebtoken");
const express = require("express");
const router = express.Router();
const Dish = require("../models/Dish");

// Search and filter dishes
router.get("/", async (req, res) => {
  try {
    const { search, veg_type, max_price, restaurant_id } = req.query;

    const filter = {};

    if (search) {
      filter.name = { $regex: search, $options: "i" };
    }

    if (veg_type) {
      filter.veg_type = veg_type;
    }

    if (max_price) {
      const price = Number(max_price);

      if (!Number.isFinite(price) || price < 0) {
        return res.status(400).json({ message: "Invalid max_price" });
      }

      filter.price = { $lte: price };
    }

    if (restaurant_id) {
      filter.restaurant_id = restaurant_id;
    }

    const dishes = await Dish.find(filter).limit(100).lean();

    res.json({
      count: dishes.length,
      dishes
    });
  } catch (error) {
    res.status(500).json({ message: "Failed to search dishes" });
  }
});

// Get dishes safe for the authenticated user
router.get("/safe", async (req, res) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({ message: "Authentication required" });
    }

    const token = authHeader.split(" ")[1];

    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    const user = await User.findById(decoded.userId);

    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    const dishes = await Dish.find().lean();

    const safeDishes = filterSafeDishes(dishes, user);

    res.json({
      count: safeDishes.length,
      dishes: safeDishes
    });
  } catch (error) {
    res.status(401).json({ message: "Invalid or expired token" });
  }
});

module.exports = router;

