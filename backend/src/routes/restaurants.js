
const express = require("express");
const router = express.Router();

const Restaurant = require("../models/Restaurant");
const Dish = require("../models/Dish");

// Get all restaurants, optionally filter by city
router.get("/", async (req, res) => {
  try {
    const { city } = req.query;

    const filter = {};

    if (city) {
      filter.city = new RegExp(city, "i");
    }

    const restaurants = await Restaurant.find(filter).lean();

    res.json({
      count: restaurants.length,
      restaurants
    });
  } catch (error) {
    res.status(500).json({ message: "Failed to fetch restaurants" });
  }
});

// Get dishes belonging to a restaurant
router.get("/:id/dishes", async (req, res) => {
  try {
    const dishes = await Dish.find({
      restaurant_id: req.params.id
    }).lean();

    res.json({
      count: dishes.length,
      dishes
    });
  } catch (error) {
    res.status(500).json({ message: "Failed to fetch dishes" });
  }
});

module.exports = router;
