
import React, { useEffect, useState } from "react";
import {
  Utensils,
  Sparkles,
  MapPin,
  ShoppingBag,
  Home
} from "lucide-react";

import { getEvalToken, getRestaurants } from "./services/api";
import Chat from "./components/Chat";
import RestaurantList from "./components/RestaurantList";
import "./App.css";

function App() {
  const [city, setCity] = useState("Bengaluru");
  const [diet, setDiet] = useState("veg");
  const [budget, setBudget] = useState(500);
  const [allergens, setAllergens] = useState("");
  const [address, setAddress] = useState("");

  const [restaurants, setRestaurants] = useState([]);
  const [loading, setLoading] = useState(false);

  const [authenticated, setAuthenticated] = useState(
    Boolean(localStorage.getItem("twiggy_token"))
  );

  const [error, setError] = useState("");

  async function startGenie() {
    try {
      setLoading(true);
      setError("");

      if (address.trim().length < 5) {
        setError("Please enter a valid delivery address.");
        return;
      }

      if (!Number.isFinite(budget) || budget <= 0) {
        setError("Please enter a valid food budget.");
        return;
      }

      await getEvalToken({
        name: "Twiggy Genie Guest",
        diet,
        allergens: allergens
          .split(",")
          .map(item => item.trim())
          .filter(Boolean),
        city,
        budget,
        address: address.trim()
      });

      setAuthenticated(true);

    } catch (err) {
      setError(
        err.response?.data?.error ||
        err.response?.data?.message ||
        "Could not create your session. Please try again."
      );

    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    async function loadRestaurants() {
      try {
        const data = await getRestaurants(city);
        setRestaurants(data.restaurants || []);
      } catch {
        setError(
          "Could not load restaurants. Check that the backend is running."
        );
      }
    }

    loadRestaurants();
  }, [city]);

  return (
    <div className="app">
      <header className="navbar">
        <div className="brand">
          <div className="brand-icon">
            <Utensils size={23} />
          </div>

          <div>
            <h1>Twiggy Genie</h1>
            <span>Your intelligent food companion</span>
          </div>
        </div>

        <div className="nav-location">
          <MapPin size={17} />

          <select
            value={city}
            onChange={e => setCity(e.target.value)}
          >
            {[
              "Bengaluru",
              "Chennai",
              "Delhi",
              "Hyderabad",
              "Mumbai",
              "Pune"
            ].map(place => (
              <option key={place}>{place}</option>
            ))}
          </select>
        </div>

        <div className="nav-bag">
          <ShoppingBag size={20} />
          <span>Food discovery</span>
        </div>
      </header>

      <main className="main-content">
        <section className="hero">
          <div className="hero-text">
            <span className="eyebrow">
              <Sparkles size={15} /> YOUR AI FOOD ASSISTANT
            </span>

            <h2>
              Good food.<br />
              <span>Great decisions.</span>
            </h2>

            <p>
              Tell Twiggy Genie what you're craving.
              Discover food that matches your taste, diet and budget.
            </p>
          </div>

          <div className="hero-art">
            <div className="food-circle">🍜</div>
            <span className="floating-food">🥗</span>
            <span className="floating-sparkle">✨</span>
          </div>
        </section>

        {!authenticated ? (
          <section className="profile-card">
            <h2>Let's personalize your food journey</h2>

            <p>
              Set your preferences and delivery details to start chatting.
            </p>

            <label>Diet preference</label>

            <select
              value={diet}
              onChange={e => setDiet(e.target.value)}
            >
              <option value="veg">Vegetarian</option>
              <option value="jain">Jain</option>
              <option value="eggetarian">Eggetarian</option>
              <option value="nonveg">Non-vegetarian</option>
            </select>

            <label>Food allergies (comma separated)</label>

            <input
              value={allergens}
              onChange={e => setAllergens(e.target.value)}
              placeholder="Example: peanuts, milk"
            />

            <label>Maximum food budget (₹)</label>

            <input
              type="number"
              min="1"
              value={budget}
              onChange={e => setBudget(Number(e.target.value))}
            />

            <label>
              <Home size={16} style={{ verticalAlign: "middle" }} />
              {" "}Delivery address
            </label>

            <textarea
              value={address}
              onChange={e => setAddress(e.target.value)}
              placeholder="Enter your complete delivery address, including house/flat number, street, area and landmark"
              rows={3}
              maxLength={300}
            />

            <button
              onClick={startGenie}
              disabled={
                loading ||
                budget <= 0 ||
                address.trim().length < 5
              }
            >
              {loading
                ? "Preparing your Genie..."
                : "Start with Twiggy Genie"}
            </button>

            {error && <p className="error">{error}</p>}
          </section>
        ) : (
          <section className="chat-section">
            <div className="section-heading">
              <h2>
                <Sparkles size={21} /> Chat with Twiggy Genie
              </h2>

              <span className="online-dot">Online</span>
            </div>

            <Chat />
          </section>
        )}

        <section className="restaurants-section">
          <div className="section-heading">
            <div>
              <span className="eyebrow">DISCOVER NEAR YOU</span>
              <h2>Popular restaurants</h2>
            </div>

            <span className="restaurant-count">
              {restaurants.length} found
            </span>
          </div>

          <RestaurantList restaurants={restaurants} />
        </section>
      </main>

      <footer>
        <p>
          Made with ❤️ by Twiggy Genie · AI-powered food discovery
        </p>
      </footer>
    </div>
  );
}

export default App;
