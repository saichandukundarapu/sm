
import Stripe from "stripe";
import { buffer } from "micro";
import dbConnect from "../../../utils/dbConnect";
import orderModel from "../../../models/order";
import sendEmail from "../../../lib/sendEmail";

export const config = {
  api: {
    bodyParser: false,
  },
};

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

const escapeHtml = (value = "") =>
  String(value).replace(/[&<>"']/g, (character) => {
    const entities = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };

    return entities[character];
  });

const money = (value) =>
  Number(value || 0).toFixed(2);

async function sendOrderEmails(order) {
  const customer = order.billingInfo || {};

  const productsHtml = (order.products || [])
    .map(
      (product) => `
        <tr>
          <td style="padding:8px;border:1px solid #ddd;">
            ${escapeHtml(product.name)}
          </td>
          <td style="padding:8px;border:1px solid #ddd;text-align:center;">
            ${escapeHtml(product.qty)}
          </td>
          <td style="padding:8px;border:1px solid #ddd;text-align:right;">
            $${money(product.price)}
          </td>
        </tr>
      `
    )
    .join("");

  const customerDetails = [
    customer.fullName,
    customer.email,
    customer.phone,
    customer.house,
    customer.city,
    customer.state,
    customer.zipCode,
    customer.country,
  ]
    .filter(Boolean)
    .map(escapeHtml)
    .join("<br/>");

  const emailHtml = `
    <div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;color:#333;">
      <h2>Order Receipt</h2>
      <p>Thank you for your purchase!</p>

      <p><strong>Order ID:</strong> ${escapeHtml(order.orderId)}</p>
      <p><strong>Order Date:</strong> ${escapeHtml(
        new Date(order.orderDate).toLocaleString("en-AU")
      )}</p>
      <p><strong>Payment Method:</strong> Stripe</p>
      <p><strong>Payment Status:</strong> Paid</p>

      <h3>Customer Details</h3>
      <p>${customerDetails}</p>

      <h3>Items</h3>
      <table width="100%" cellspacing="0" cellpadding="0"
        style="border-collapse:collapse;">
        <thead>
          <tr>
            <th style="padding:8px;border:1px solid #ddd;text-align:left;">Product</th>
            <th style="padding:8px;border:1px solid #ddd;">Qty</th>
            <th style="padding:8px;border:1px solid #ddd;text-align:right;">Price</th>
          </tr>
        </thead>
        <tbody>
          ${productsHtml}
        </tbody>
      </table>

      <h3>Payment Summary</h3>
      <p>Subtotal: AUD $${money(order.totalPrice)}</p>
      <p>Tax: AUD $${money(order.tax)}</p>
      <p>VAT: AUD $${money(order.vat)}</p>
      <p><strong>Total Paid: AUD $${money(order.payAmount)}</strong></p>

      <p>We will process your order shortly.</p>
      <p style="font-size:12px;color:#777;">Brisbane Surgical Supplies</p>
    </div>
  `;

  const customerEmail = customer.email;
  const adminEmail = process.env.ADMIN_EMAIL;

  if (customerEmail) {
    const result = await sendEmail({
      to: customerEmail,
      subject: `Your Receipt - Order ${order.orderId}`,
      html: emailHtml,
    });

    if (!result?.success) {
      console.error("Customer receipt email failed:", order.orderId);
    }
  }

  if (adminEmail) {
    const result = await sendEmail({
      to: adminEmail,
      subject: `New Paid Order - ${order.orderId}`,
      html: emailHtml,
    });

    if (!result?.success) {
      console.error("Admin order email failed:", order.orderId);
    }
  }
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).send("Method Not Allowed");
  }

  if (!process.env.STRIPE_SECRET_KEY) {
    console.error("STRIPE_SECRET_KEY is missing");
    return res.status(500).send("Stripe configuration error");
  }

  if (!process.env.STRIPE_WEBHOOK_SECRET) {
    console.error("STRIPE_WEBHOOK_SECRET is missing");
    return res.status(500).send("Webhook configuration error");
  }

  let event;

  try {
    const signature = req.headers["stripe-signature"];
    const rawBody = await buffer(req);

    event = stripe.webhooks.constructEvent(
      rawBody,
      signature,
      process.env.STRIPE_WEBHOOK_SECRET
    );
  } catch (error) {
    console.error("Stripe signature verification failed:", error.message);
    return res.status(400).send("Invalid Stripe webhook signature");
  }

  try {
    await dbConnect();

    // Handle successful Checkout payments.
    const supportedEvents = [
      "checkout.session.completed",
      "checkout.session.async_payment_succeeded",
    ];

    if (!supportedEvents.includes(event.type)) {
      return res.status(200).json({
        received: true,
        message: "Event acknowledged",
      });
    }

    const session = event.data.object;

    // Do not mark an unpaid session as paid.
    if (session.payment_status !== "paid") {
      return res.status(200).json({
        received: true,
        message: "Payment is not completed",
      });
    }

    if (!session.id || !session.amount_total || !session.currency) {
      console.error("Incomplete Stripe session information:", session.id);
      return res.status(400).send("Incomplete payment information");
    }

    const order = await orderModel.findOne({
      stripeSessionId: session.id,
    });

    if (!order) {
      console.error("Order not found for Stripe session:", session.id);

      // Return an error so Stripe can retry delivery.
      return res.status(500).send("Matching order not found");
    }

    // Verify the order metadata.
    if (
      session.metadata?.orderId &&
      String(session.metadata.orderId) !== String(order.orderId)
    ) {
      console.error("Order ID metadata mismatch:", session.id);
      return res.status(400).send("Order ID mismatch");
    }

    if (
      session.metadata?.orderDbId &&
      String(session.metadata.orderDbId) !== String(order._id)
    ) {
      console.error("Database order ID mismatch:", session.id);
      return res.status(400).send("Database order ID mismatch");
    }

    // Verify currency. This checkout is configured for AUD.
    if (session.currency.toLowerCase() !== "aud") {
      console.error("Unexpected Stripe currency:", session.currency);
      return res.status(400).send("Unexpected payment currency");
    }

    // Stripe amounts are in cents; order.payAmount is stored in AUD.
    const expectedAmount = Math.round(Number(order.payAmount) * 100);

    if (
      !Number.isFinite(expectedAmount) ||
      expectedAmount !== session.amount_total
    ) {
      console.error("Payment amount mismatch:", {
        sessionId: session.id,
        expectedAmount,
        receivedAmount: session.amount_total,
      });

      return res.status(400).send("Payment amount mismatch");
    }

    // Atomically update only if this order has not already been marked Paid.
    const paymentIntentId =
      typeof session.payment_intent === "string"
        ? session.payment_intent
        : session.payment_intent?.id || "";

    const updatedOrder = await orderModel.findOneAndUpdate(
      {
        _id: order._id,
        stripeSessionId: session.id,
        paymentStatus: { $ne: "Paid" },
      },
      {
        $set: {
          paymentStatus: "Paid",
          paymentMethod: "Stripe",
          paymentId: paymentIntentId,
          status: "Pending",
        },
      },
      {
        new: true,
      }
    );

    // A duplicate webhook must not update or email the order again.
    if (!updatedOrder) {
      return res.status(200).json({
        received: true,
        message: "Order already processed",
      });
    }

    console.log("Stripe payment confirmed:", {
      orderId: updatedOrder.orderId,
      sessionId: session.id,
      amount: session.amount_total,
      currency: session.currency,
    });

    // Email failures should not undo a confirmed payment.
    try {
      await sendOrderEmails(updatedOrder);
    } catch (emailError) {
      console.error("Order email processing failed:", emailError);
    }

    return res.status(200).json({
      received: true,
      success: true,
      message: "Payment confirmed and order updated",
    });
  } catch (error) {
    console.error("Stripe webhook processing error:", error);

    return res.status(500).send("Webhook processing failed");
  }
}
