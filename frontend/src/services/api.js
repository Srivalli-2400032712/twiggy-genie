
import axios from "axios";

const API = axios.create({
  baseURL: `${import.meta.env.VITE_API_URL}/api`,
  headers: {
    "Content-Type": "application/json"
  }
});

// Automatically attach authentication token
API.interceptors.request.use((config) => {
  const token = localStorage.getItem("twiggy_token");

  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }

  return config;
});

// Generate evaluation token
export const getEvalToken = async (profile) => {
  const response = await API.post("/eval/token", profile);
  localStorage.setItem("twiggy_token", response.data.token);
  return response.data;
};

// Send message to AI Genie
export const sendChatMessage = async (message) => {
  const response = await API.post("/agent/chat", { message });
  return response.data;
};

// Get restaurants by city
export const getRestaurants = async (city) => {
  const response = await API.get("/restaurants", {
    params: { city }
  });
  return response.data;
};

// Get dishes
export const getDishes = async (params = {}) => {
  const response = await API.get("/dishes", { params });
  return response.data;
};

// Confirm order after explicit user approval
export const confirmOrder = async (confirmation_id) => {
  const response = await API.post("/order-confirmations/confirm", {
    confirmation_id
  });
  return response.data;
};

export default API;
