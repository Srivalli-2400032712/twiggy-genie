
require("dotenv").config();

const mongoose = require("mongoose");
const fs = require("fs");
const path = require("path");

const Restaurant = require("./models/Restaurant");
const Dish = require("./models/Dish");

const DATA_DIR = path.resolve(
  __dirname,
  "../../twiggy_genie_v1"
);

async function seedDatabase() {
  try {
    await mongoose.connect(process.env.MONGO_URI);
    console.log("Connected to MongoDB");

    const restaurants = JSON.parse(
      fs.readFileSync(
        path.join(DATA_DIR, "restaurants.json"),
        "utf8"
      )
    );

    const dishes = JSON.parse(
      fs.readFileSync(
        path.join(DATA_DIR, "dishes.json"),
        "utf8"
      )
    );

    console.log("Restaurants found:", restaurants.length);
    console.log("Dishes found:", dishes.length);

    await Restaurant.bulkWrite(
      restaurants.map((item) => ({
        updateOne: {
          filter: { id: item.id },
          update: { $set: item },
          upsert: true
        }
      }))
    );

    await Dish.bulkWrite(
      dishes.map((item) => ({
        updateOne: {
          filter: { id: item.id },
          update: { $set: item },
          upsert: true
        }
      }))
    );

    console.log("Dataset imported successfully!");

    console.log(
      "Restaurants in DB:",
      await Restaurant.countDocuments()
    );

    console.log(
      "Dishes in DB:",
      await Dish.countDocuments()
    );

  } catch (error) {
    console.error("Dataset import failed:", error);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

seedDatabase();