
import React, { useState } from "react";
import { Send, Sparkles, User, CheckCircle, ShoppingBag } from "lucide-react";
import {
  sendChatMessage,
  confirmOrder
} from "../services/api";

function Chat() {
  const [message, setMessage] = useState("");
  const [messages, setMessages] = useState([
    {
      role: "assistant",
      text: "Hello! I'm Twiggy Genie. What delicious food are you looking for today?"
    }
  ]);

  const [loading, setLoading] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");

  async function handleSend(e) {
    e.preventDefault();

    if (!message.trim() || loading || confirming) return;

    const userMessage = message.trim();

    setMessages(prev => [
      ...prev,
      { role: "user", text: userMessage }
    ]);

    setMessage("");
    setLoading(true);
    setError("");

    try {
      const result = await sendChatMessage(userMessage);

      setMessages(prev => [
        ...prev,
        {
          role: "assistant",
          text: result.reply || "I couldn't generate a response.",
          orderPreview: result.orderPreview || null
        }
      ]);
    } catch (err) {
      setMessages(prev => [
        ...prev,
        {
          role: "assistant",
          text: err.response?.data?.error ||
            "Sorry, something went wrong. Please try again."
        }
      ]);
    } finally {
      setLoading(false);
    }
  }

  async function handleConfirm(confirmationId, messageIndex) {
    if (!confirmationId || confirming) return;

    const approved = window.confirm(
      "Have you checked the order items, total and delivery address, and do you explicitly approve placing this order?"
    );

    if (!approved) return;

    setConfirming(true);
    setError("");

    try {
      const result = await confirmOrder(confirmationId);

      setMessages(prev =>
        prev.map((item, index) =>
          index === messageIndex
            ? {
                ...item,
                orderPreview: null,
                orderConfirmed: true
              }
            : item
        ).concat({
          role: "assistant",
          text: result.success
            ? "Your order confirmation request was successful!"
            : "I couldn't confirm your order."
        })
      );
    } catch (err) {
      setError(
        err.response?.data?.error ||
        "Unable to confirm the order. Please try again."
      );
    } finally {
      setConfirming(false);
    }
  }

  return (
    <div className="chat-box">
      <div className="chat-messages">
        {messages.map((item, index) => (
          <div className={`message ${item.role}`} key={index}>
            <div className="message-avatar">
              {item.role === "assistant"
                ? <Sparkles size={17} />
                : <User size={17} />}
            </div>

            <div className="message-text">
              <div>{item.text}</div>

              {item.orderPreview?.confirmation_id && (
                <div className="order-confirmation">
                  <p>
                    <strong>Order preview ready</strong>
                  </p>

                  <p>
                    Please verify your order details and delivery address
                    before confirming.
                  </p>

                  <button
                    type="button"
                    onClick={() =>
                      handleConfirm(
                        item.orderPreview.confirmation_id,
                        index
                      )
                    }
                    disabled={confirming}
                  >
                    <ShoppingBag size={17} />
                    {confirming
                      ? "Confirming..."
                      : "Confirm Order"}
                  </button>
                </div>
              )}

              {item.orderConfirmed && (
                <p>
                  <CheckCircle size={16} />
                  Order confirmed
                </p>
              )}
            </div>
          </div>
        ))}

        {loading && (
          <div className="typing">
            Twiggy Genie is thinking...
          </div>
        )}

        {error && (
          <div className="typing" role="alert">
            {error}
          </div>
        )}

        {confirming && (
          <div className="typing">
            Processing your order confirmation...
          </div>
        )}
      </div>

      <form className="chat-input" onSubmit={handleSend}>
        <input
          value={message}
          onChange={e => setMessage(e.target.value)}
          placeholder="Ask me about food, restaurants or menus..."
          maxLength={2000}
          disabled={loading || confirming}
        />

        <button
          type="submit"
          disabled={loading || confirming || !message.trim()}
        >
          <Send size={19} />
        </button>
      </form>
    </div>
  );
}

export default Chat;
