
const mongoose = require("mongoose");

const userSchema = new mongoose.Schema({
  name: {
    type: String,
    trim: true
  },
  email: {
    type: String,
    unique: true,
    sparse: true
  },
  password: String,
  address: {
    type: String,
    default: ""
  },
  diet: {
    type: String,
    enum: ["veg", "jain", "eggetarian", "nonveg"],
    required: true
  },
  allergens: {
    type: [String],
    default: []
  },
  city: {
    type: String,
    required: true
  },
  budget: {
    type: Number,
    default: 500
  }
}, { timestamps: true });

module.exports = mongoose.model("User", userSchema);
