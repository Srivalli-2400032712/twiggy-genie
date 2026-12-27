
const mongoose = require("mongoose");

const dishSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  restaurant_id: String,
  name: String,
  veg_type: {
    type: String,
    enum: ["veg", "egg", "nonveg"]
  },
  jain_friendly: Boolean,
  spice_level: Number,
  allergens: [String],
  price: Number,
  prep_minutes: Number,
  rating: Number
});

module.exports = mongoose.model("Dish", dishSchema);