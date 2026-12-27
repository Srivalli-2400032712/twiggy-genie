
const { z } = require("zod");

const Cart = require("../../models/Cart");
const Dish = require("../../models/Dish");
const User = require("../../models/User");
const { filterSafeDishes } = require("../../services/dietarySafety");

function registerCartTools(server, userId) {

  // Tool 5: View cart
  server.tool(
    "view_cart",
    "View the authenticated user's shopping cart and total.",
    {},
    async () => {
      const cart = await Cart.findOne({ user_id: userId }).lean();

      if (!cart || !cart.items || cart.items.length === 0) {
        return {
          content: [{
            type: "text",
            text: JSON.stringify({ items: [], total: 0 })
          }]
        };
      }

      const dishes = await Dish.find({
        id: { $in: cart.items.map(item => item.dish_id) }
      }).lean();

      const items = cart.items.map(item => {
        const dish = dishes.find(d => d.id === item.dish_id);

        return dish ? {
          dish_id: dish.id,
          name: dish.name,
          price: dish.price,
          quantity: item.quantity,
          subtotal: dish.price * item.quantity
        } : null;
      }).filter(Boolean);

      const total = items.reduce(
        (sum, item) => sum + item.subtotal, 0
      );

      return {
        content: [{
          type: "text",
          text: JSON.stringify({ items, total })
        }]
      };
    }
  );

  // Tool 6: Add dish to cart
  server.tool(
    "add_to_cart",
    "Add a dietary-safe dish to the authenticated user's cart.",
    {
      dish_id: z.string().min(1),
      quantity: z.number().int().min(1).max(20)
    },
    async ({ dish_id, quantity }) => {
      const user = await User.findById(userId);

      if (!user) throw new Error("User not found");

      const dish = await Dish.findOne({ id: dish_id }).lean();

      if (!dish) throw new Error("Dish not found");

      const safeDishes = filterSafeDishes([dish], user);

      if (safeDishes.length === 0) {
        throw new Error(
          "This dish does not satisfy your dietary restrictions, allergen safety or budget."
        );
      }

      let cart = await Cart.findOne({ user_id: userId });

      if (!cart) {
        cart = new Cart({ user_id: userId, items: [] });
      }

      const existingItem = cart.items.find(
        item => item.dish_id === dish_id
      );

      if (existingItem) {
        existingItem.quantity += quantity;
      } else {
        cart.items.push({ dish_id, quantity });
      }

      const cartDishes = await Dish.find({
        id: { $in: cart.items.map(item => item.dish_id) }
      }).lean();

      const total = cart.items.reduce((sum, item) => {
        const found = cartDishes.find(d => d.id === item.dish_id);
        return sum + (found ? found.price * item.quantity : 0);
      }, 0);

      if (total > user.budget) {
        throw new Error("Cart total exceeds your budget");
      }

      await cart.save();

      return {
        content: [{
          type: "text",
          text: JSON.stringify({
            message: "Dish added to cart",
            total,
            cart
          })
        }]
      };
    }
  );

  // Tool 9: Remove a dish from cart
  server.tool(
    "remove_from_cart",
    "Remove a specific dish from the authenticated user's cart.",
    {
      dish_id: z.string().min(1)
    },
    async ({ dish_id }) => {
      const cart = await Cart.findOne({ user_id: userId });

      if (!cart || !cart.items.length) {
        throw new Error("Your cart is already empty");
      }

      const existingItem = cart.items.find(
        item => item.dish_id === dish_id
      );

      if (!existingItem) {
        throw new Error("This dish is not in your cart");
      }

      cart.items = cart.items.filter(
        item => item.dish_id !== dish_id
      );

      await cart.save();

      return {
        content: [{
          type: "text",
          text: JSON.stringify({
            message: "Dish removed from cart",
            removed_dish_id: dish_id,
            remaining_items: cart.items.length
          })
        }]
      };
    }
  );

  // Tool 10: Clear entire cart
  server.tool(
    "clear_cart",
    "Remove all items from the authenticated user's cart.",
    {},
    async () => {
      const cart = await Cart.findOne({ user_id: userId });

      if (!cart || !cart.items.length) {
        return {
          content: [{
            type: "text",
            text: JSON.stringify({
              message: "Your cart is already empty",
              items: [],
              total: 0
            })
          }]
        };
      }

      cart.items = [];
      await cart.save();

      return {
        content: [{
          type: "text",
          text: JSON.stringify({
            message: "Your cart has been cleared successfully",
            items: [],
            total: 0
          })
        }]
      };
    }
  );
}

module.exports = { registerCartTools };
