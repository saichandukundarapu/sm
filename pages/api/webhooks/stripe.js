import Stripe from "stripe";
import { buffer } from "micro";
import dbConnect from "../../../utils/dbConnect";
import orderModel from "../../../models/order";
import { sendOrderEmails } from "../../../lib/emailService";
import { generateInvoice } from "../../../lib/generateInvoice";

export const config = {
  api: {
    bodyParser: false,
  },
};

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

  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

  let event;

  // 1. Verify Stripe webhook signature.
  try {
    const signature = req.headers["stripe-signature"];
    const rawBody = await buffer(req);

    event = stripe.webhooks.constructEvent(
      rawBody,
      signature,
      process.env.STRIPE_WEBHOOK_SECRET
    );
  } catch (error) {
    console.error(
      "Stripe signature verification failed:",
      error.message
    );

    return res.status(400).send("Invalid Stripe webhook signature");
  }

  try {
    await dbConnect();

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

    // 2. Confirm that payment is actually completed.
    if (session.payment_status !== "paid") {
      return res.status(200).json({
        received: true,
        message: "Payment is not completed",
      });
    }

    if (
      !session.id ||
      session.amount_total == null ||
      !session.currency
    ) {
      console.error("Incomplete Stripe session information");
      return res.status(400).send("Incomplete payment information");
    }

    // 3. Find the original MongoDB order.
    const existingOrder = await orderModel.findOne({
      stripeSessionId: session.id,
    });

    if (!existingOrder) {
      console.error("Order not found for Stripe session:", session.id);
      return res.status(500).send("Matching order not found");
    }

    // 4. Verify order metadata.
    if (
      session.metadata?.orderId &&
      String(session.metadata.orderId) !== String(existingOrder.orderId)
    ) {
      return res.status(400).send("Order ID mismatch");
    }

    if (
      session.metadata?.orderDbId &&
      String(session.metadata.orderDbId) !== String(existingOrder._id)
    ) {
      return res.status(400).send("Database order ID mismatch");
    }

    // 5. Verify currency.
    if (session.currency.toLowerCase() !== "aud") {
      console.error("Unexpected Stripe currency:", session.currency);
      return res.status(400).send("Unexpected payment currency");
    }

    // 6. Verify the amount received from Stripe.
    const expectedAmount = Math.round(
      Number(existingOrder.payAmount) * 100
    );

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

    const paymentIntentId =
      typeof session.payment_intent === "string"
        ? session.payment_intent
        : session.payment_intent?.id || "";

    // 7. Mark the order as paid.
    // Do not skip email processing just because it was already Paid.
    const order = await orderModel.findOneAndUpdate(
      {
        _id: existingOrder._id,
        stripeSessionId: session.id,
      },
      {
        $set: {
          paymentStatus: "Paid",
          paymentMethod: "Stripe",
          paymentId: paymentIntentId,
          status: "Pending",
          paidAt: existingOrder.paidAt || new Date(),
        },
      },
      {
        new: true,
      }
    );

    if (!order) {
      return res.status(500).send("Unable to update order");
    }

    console.log("Stripe payment confirmed:", {
      orderId: order.orderId,
      sessionId: session.id,
      amount: session.amount_total,
      currency: session.currency,
    });

    // 8. Check email recipients.
    const customerEmail = order.billingInfo?.email;
    const adminEmail = process.env.ADMIN_EMAIL;

    if (!customerEmail) {
      console.error("Customer email is missing:", order.orderId);
      return res.status(500).send("Customer email is missing");
    }

    if (!adminEmail) {
      console.error("ADMIN_EMAIL is missing");
      return res.status(500).send("Admin email is missing");
    }

    // 9. Check which emails still need to be sent.
    const customerAlreadySent = order.receiptEmailSent === true;
    const adminAlreadySent = order.adminEmailSent === true;

    if (customerAlreadySent && adminAlreadySent) {
      console.log("Both order emails already sent:", order.orderId);

      return res.status(200).json({
        received: true,
        success: true,
        message: "Payment confirmed. Emails already sent.",
      });
    }

    // 10. Generate the PDF invoice.
    const invoiceBuffer = await generateInvoice(order);

    // 11. Send customer confirmation if not already sent.
    if (!customerAlreadySent) {
      const result = await sendOrderEmails({
        order,
        customerEmail,
        invoiceBuffer,
        sendCustomer: true,
        sendAdmin: false,
        customerSubject: `Payment Received - Order ${order.orderId}`,
      });

      if (!result.customer.success) {
        const errorMessage =
          result.customer.error || "Customer email was not sent";

        await orderModel.updateOne(
          { _id: order._id },
          {
            $set: {
              emailLastAttemptAt: new Date(),
              emailError: errorMessage,
            },
          }
        );

        console.error("Customer receipt email failed:", {
          orderId: order.orderId,
          error: errorMessage,
        });

        return res.status(500).send("Customer email delivery failed");
      }

      await orderModel.updateOne(
        { _id: order._id },
        {
          $set: {
            receiptEmailSent: true,
            emailLastAttemptAt: new Date(),
          },
          $unset: {
            emailError: "",
          },
        }
      );

      console.log("Customer receipt email sent:", order.orderId);
    }

    // 12. Send admin notification if not already sent.
    if (!adminAlreadySent) {
      const result = await sendOrderEmails({
        order,
        customerEmail,
        invoiceBuffer,
        sendCustomer: false,
        sendAdmin: true,
        adminSubject: `New Paid Order - ${order.orderId}`,
      });

      if (!result.admin.success) {
        const errorMessage =
          result.admin.error || "Admin email was not sent";

        await orderModel.updateOne(
          { _id: order._id },
          {
            $set: {
              emailLastAttemptAt: new Date(),
              emailError: errorMessage,
            },
          }
        );

        console.error("Admin order email failed:", {
          orderId: order.orderId,
          error: errorMessage,
        });

        return res.status(500).send("Admin email delivery failed");
      }

      await orderModel.updateOne(
        { _id: order._id },
        {
          $set: {
            adminEmailSent: true,
            emailLastAttemptAt: new Date(),
          },
          $unset: {
            emailError: "",
          },
        }
      );

      console.log("Admin order email sent:", order.orderId);
    }

    console.log("Stripe payment and email processing completed:", order.orderId);

    return res.status(200).json({
      received: true,
      success: true,
      message: "Payment confirmed. Customer and admin emails processed.",
    });
  } catch (error) {
    console.error("Stripe webhook processing error:", error);

    return res.status(500).send("Webhook processing failed");
  }
}
