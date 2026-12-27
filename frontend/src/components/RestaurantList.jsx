
import React from "react";
import { MapPin, Star } from "lucide-react";

const getRestaurantImage = (cuisine = "") => {
  const value = cuisine.toLowerCase();

  if (value.includes("south indian")) {
    return "/images/south-indian.jpg";
  }

  if (value.includes("street")) {
    return "/images/street-food.jpg";
  }

  if (
    value.includes("north indian") ||
    value.includes("indian")
  ) {
    return "/images/indian-food.jpg";
  }

  return "/images/restaurant-food.jpg";
};

function RestaurantList({ restaurants = [] }) {
  if (!restaurants.length) {
    return <p className="empty-state">No restaurants found.</p>;
  }

  return (
    <div className="restaurant-grid">
      {restaurants.map((restaurant) => (
        <article className="restaurant-card" key={restaurant.id}>
          <div className="restaurant-image">
            <img
              src={getRestaurantImage(restaurant.cuisine)}
              alt={`${restaurant.cuisine} food`}
              loading="lazy"
              onError={(e) => {
                e.currentTarget.style.display = "none";
              }}
            />
            <span>{restaurant.cuisine || "Restaurant"}</span>
          </div>

          <div className="restaurant-info">
            <h3>{restaurant.name}</h3>
            <p>
              <MapPin size={14} />
              {restaurant.city}
            </p>

            <div className="restaurant-meta">
              <span>
                <Star size={14} />
                {restaurant.rating || "New"}
              </span>
              <span>
                {restaurant.is_open ? "Open" : "Check availability"}
              </span>
            </div>
          </div>
        </article>
      ))}
    </div>
  );
}

export default RestaurantList;
