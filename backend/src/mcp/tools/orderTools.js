
const { z } = require("zod");
const crypto = require("crypto");

const User = require("../../models/User");
const Cart = require("../../models/Cart");
const Dish = require("../../models/Dish");
const Order = require("../../models/Order");

const { filterSafeDishes } = require("../../services/dietarySafety");

// Temporary pending previews
const pendingPreviews = new Map();

function registerOrderTools(server, userId) {

  // Tool 7: Preview order
  server.tool(
    "preview_order",
    "Generate an order preview using the user's saved delivery address. Does not place the order.",
    {},
    async () => {
      const user = await User.findById(userId);

      if (!user) {
        throw new Error("User not found");
      }

      // Use ONLY the address saved in the database
      const address = (user.address || "").trim();

      if (address.length < 5) {
        throw new Error(
          "Valid delivery address is missing. Please update your profile."
        );
      }

      const cart = await Cart.findOne({ user_id: userId });

      if (!cart || cart.items.length === 0) {
        throw new Error("Cart is empty");
      }

      const dishes = await Dish.find({
        id: { $in: cart.items.map(item => item.dish_id) }
      }).lean();

      if (dishes.length !== cart.items.length) {
        throw new Error("Some cart dishes are unavailable");
      }

      // Recheck dietary and allergen safety
      const safeDishes = filterSafeDishes(dishes, user);

      if (safeDishes.length !== dishes.length) {
        throw new Error("Cart contains unsafe dishes");
      }

      const items = cart.items.map(item => {
        const dish = dishes.find(
          d => d.id === item.dish_id
        );

        return {
          dish_id: dish.id,
          name: dish.name,
          price: dish.price,
          quantity: item.quantity
        };
      });

      const total = items.reduce(
        (sum, item) =>
          sum + item.price * item.quantity,
        0
      );

      if (total > user.budget) {
        throw new Error("Order exceeds your budget");
      }

      const confirmationId = crypto.randomUUID();

      pendingPreviews.set(confirmationId, {
        userId: userId.toString(),
        items,
        total,
        address,
        expiresAt: Date.now() + 10 * 60 * 1000,
        processing: false
      });

      return {
        content: [{
          type: "text",
          text: JSON.stringify({
            status: "PENDING_CONFIRMATION",
            confirmation_id: confirmationId,
            items,
            total,
            delivery_address: address,
            message:
              "Show this preview to the user and obtain explicit confirmation before calling confirm_order."
          })
        }]
      };
    }
  );

  // Tool 8: Confirm order
  server.tool(
    "confirm_order",
    "Place an order only after the user explicitly approves the displayed preview.",
    {
      confirmation_id: z.string().uuid(),
      user_approved: z.boolean()
    },
    async ({ confirmation_id, user_approved }) => {

      if (user_approved !== true) {
        throw new Error("Explicit user approval is required");
      }

      const preview = pendingPreviews.get(confirmation_id);

      if (!preview || preview.expiresAt < Date.now()) {
        pendingPreviews.delete(confirmation_id);
        throw new Error("Invalid or expired confirmation ID");
      }

      if (preview.userId !== userId.toString()) {
        throw new Error("Confirmation does not belong to this user");
      }

      if (preview.processing) {
        throw new Error("Order confirmation is already being processed");
      }

      preview.processing = true;

      try {
        // Check for an existing order
        const existingOrder = await Order.findOne({
          confirmation_id
        });

        if (existingOrder) {
          pendingPreviews.delete(confirmation_id);

          return {
            content: [{
              type: "text",
              text: JSON.stringify({
                message: "Order was already placed",
                order: existingOrder
              })
            }]
          };
        }

        const user = await User.findById(userId);
        const cart = await Cart.findOne({
          user_id: userId
        });

        if (!user || !cart || cart.items.length === 0) {
          throw new Error("Cart is empty or user not found");
        }

        // Verify saved address has not changed
        const currentAddress = (user.address || "").trim();

        if (
          currentAddress.length < 5 ||
          currentAddress !== preview.address
        ) {
          throw new Error(
            "Delivery address changed. Generate a new preview."
          );
        }

        if (cart.items.length !== preview.items.length) {
          throw new Error("Cart changed. Generate a new preview.");
        }

        const dishes = await Dish.find({
          id: {
            $in: cart.items.map(item => item.dish_id)
          }
        }).lean();

        const safeDishes = filterSafeDishes(dishes, user);

        if (
          dishes.length !== cart.items.length ||
          safeDishes.length !== dishes.length
        ) {
          throw new Error("Cart contains unavailable or unsafe dishes");
        }

        const currentItems = cart.items.map(item => {
          const dish = dishes.find(
            d => d.id === item.dish_id
          );

          return {
            dish_id: dish.id,
            name: dish.name,
            price: dish.price,
            quantity: item.quantity
          };
        });

        if (
          JSON.stringify(currentItems) !==
          JSON.stringify(preview.items)
        ) {
          throw new Error("Cart changed. Generate a new preview.");
        }

        const total = currentItems.reduce(
          (sum, item) =>
            sum + item.price * item.quantity,
          0
        );

        if (
          total !== preview.total ||
          total > user.budget
        ) {
          throw new Error(
            "Order total changed. Generate a new preview."
          );
        }

        const orderId = `ORD-${crypto.randomUUID()}`;

        const order = await Order.create({
          order_id: orderId,
          user_id: userId,
          items: currentItems,
          total,
          delivery_address: currentAddress,
          status: "PLACED",
          confirmation_id
        });

        // Clear cart after successful order creation
        cart.items = [];
        await cart.save();

        pendingPreviews.delete(confirmation_id);

        return {
          content: [{
            type: "text",
            text: JSON.stringify({
              message: "Order placed successfully",
              order
            })
          }]
        };

      } catch (error) {
        const existingOrder = await Order.findOne({
          confirmation_id
        }).catch(() => null);

        if (existingOrder) {
          pendingPreviews.delete(confirmation_id);
        } else {
          preview.processing = false;
        }

        throw error;
      }
    }
  );
}

module.exports = { registerOrderTools };
