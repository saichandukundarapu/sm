import Stripe from "stripe";
import mongoose from "mongoose";

import productModel from "../../../models/product";
import orderModel from "../../../models/order";
import couponModel from "../../../models/coupon";
import dbConnect from "../../../utils/dbConnect";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

function generateOrderId() {
  return (
    "R" +
    Math.random().toString(36).substring(2, 6).toUpperCase() +
    Date.now().toString().slice(-6)
  );
}

function roundMoney(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

function calculatePercentage(amount, percentage) {
  return roundMoney((amount * Number(percentage || 0)) / 100);
}

function dateFormat(date) {
  const data = new Date(date);

  return new Date(
    data.getFullYear(),
    data.getMonth(),
    data.getDate()
  );
}

function validateBillingInfo(billingInfo) {
  const requiredFields = [
    "fullName",
    "email",
    "phone",
    "house",
    "city",
    "state",
    "zipCode",
  ];

  for (const field of requiredFields) {
    if (!String(billingInfo?.[field] || "").trim()) {
      return `Missing customer information: ${field}`;
    }
  }

  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  if (!emailPattern.test(billingInfo.email.trim())) {
    return "Invalid email address";
  }

  // This Stripe integration currently accepts Australian addresses only.
  if (
    billingInfo.country &&
    !["AU", "Australia"].includes(billingInfo.country.trim())
  ) {
    return "Currently, online checkout is available for Australian addresses only.";
  }

  return null;
}

async function getVerifiedProducts(cartItems) {
  const verifiedItems = [];

  for (const item of cartItems) {
    if (
      !item._id ||
      !mongoose.Types.ObjectId.isValid(item._id)
    ) {
      throw new Error("Invalid product in cart");
    }

    const quantity = Number(item.qty);

    if (
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      quantity > 100
    ) {
      throw new Error("Invalid product quantity");
    }

    const product = await productModel.findById(item._id).lean();

    if (!product) {
      throw new Error("A product in your cart is no longer available");
    }

    let unitPrice = Number(product.discount || 0);
    let availableQuantity = Number(product.quantity);

    let selectedColor = {
      name: null,
      value: null,
    };

    let selectedAttribute = {
      name: null,
      value: null,
      for: null,
    };

    // Validate variable products against MongoDB variant data.
    if (product.type === "variable") {
      const colorName = item.color?.name || null;
      const attributeName = item.attribute?.name || null;

      const variant = (product.variants || []).find(
        (variant) =>
          variant.color === colorName &&
          variant.attr === attributeName
      );

      if (!variant) {
        throw new Error(
          `Selected option is no longer available for ${product.name}`
        );
      }

      unitPrice =
        Number(product.discount || 0) +
        Number(variant.price || 0);

      availableQuantity = Number(variant.qty);

      selectedColor = {
        name: colorName,
        value: item.color?.value || null,
      };

      selectedAttribute = {
        name: attributeName,
        value: item.attribute?.value || null,
        for: item.attribute?.for || null,
      };
    }

    if (!Number.isFinite(unitPrice) || unitPrice <= 0) {
      throw new Error(`Invalid price for ${product.name}`);
    }

    if (
      availableQuantity !== -1 &&
      (!Number.isFinite(availableQuantity) ||
        availableQuantity < quantity)
    ) {
      throw new Error(
        `Insufficient stock for ${product.name}`
      );
    }

    const subtotal = roundMoney(unitPrice * quantity);

    const vat = calculatePercentage(
      subtotal,
      product.vat || 0
    );

    const tax = calculatePercentage(
      subtotal,
      product.tax || 0
    );

    verifiedItems.push({
      _id: product._id,
      uid: item.uid || "",
      name: product.name,
      image: product.image || [],
      price: unitPrice,
      qty: quantity,
      quantity: availableQuantity,
      sku: item.sku || product.sku || "",
      color: selectedColor,
      attribute: selectedAttribute,
      vat: Number(product.vat || 0),
      tax: Number(product.tax || 0),
      subtotal,
      vatAmount: vat,
      taxAmount: tax,
    });
  }

  return verifiedItems;
}

async function getVerifiedCoupon(couponCode) {
  if (!couponCode) {
    return {
      code: "",
      discount: 0,
    };
  }

  const coupon = await couponModel.findOne({
    code: couponCode,
  }).lean();

  if (!coupon) {
    throw new Error("Invalid coupon code");
  }

  const today = dateFormat(new Date());
  const active = dateFormat(coupon.active);
  const expired = dateFormat(coupon.expired);

  if (active > today || today > expired) {
    throw new Error("Coupon code has expired or is not active");
  }

  const discount = Number(coupon.amount || 0);

  if (
    !Number.isFinite(discount) ||
    discount < 0 ||
    discount > 100
  ) {
    throw new Error("Invalid coupon discount");
  }

  return {
    code: coupon.code,
    discount,
  };
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({
      error: "Method not allowed",
    });
  }

  let createdOrder = null;

  try {
    // 1. Check environment configuration.
    if (
      !process.env.STRIPE_SECRET_KEY ||
      !process.env.NEXT_PUBLIC_SITE_URL
    ) {
      return res.status(500).json({
        error: "Payment configuration is incomplete",
      });
    }

    await dbConnect();

    const { cartData, billingInfo } = req.body || {};

    // 2. Validate cart.
    if (
      !cartData ||
      !Array.isArray(cartData.items) ||
      cartData.items.length === 0
    ) {
      return res.status(400).json({
        error: "Your cart is empty",
      });
    }

    if (cartData.items.length > 50) {
      return res.status(400).json({
        error: "Too many products in cart",
      });
    }

    // 3. Validate customer information.
    const billingError = validateBillingInfo(billingInfo);

    if (billingError) {
      return res.status(400).json({
        error: billingError,
      });
    }

    const customerInfo = {
      fullName: billingInfo.fullName.trim(),
      email: billingInfo.email.trim().toLowerCase(),
      phone: billingInfo.phone.trim(),
      house: billingInfo.house.trim(),
      city: billingInfo.city.trim(),
      state: billingInfo.state.trim(),
      zipCode: billingInfo.zipCode.trim(),
      country: "Australia",
    };

    // 4. Retrieve actual product prices and stock from MongoDB.
    const verifiedItems = await getVerifiedProducts(
      cartData.items
    );

    // 5. Calculate totals on the server.
    const subtotal = roundMoney(
      verifiedItems.reduce(
        (total, item) => total + item.subtotal,
        0
      )
    );

    const vat = roundMoney(
      verifiedItems.reduce(
        (total, item) => total + item.vatAmount,
        0
      )
    );

    const tax = roundMoney(
      verifiedItems.reduce(
        (total, item) => total + item.taxAmount,
        0
      )
    );

    // 6. Verify coupon against MongoDB.
    const coupon = await getVerifiedCoupon(
      cartData.coupon?.code || ""
    );

    const discountAmount = roundMoney(
      (subtotal * coupon.discount) / 100
    );

    // 7. Calculate final amount.
    const totalPrice = roundMoney(
      subtotal + vat + tax
    );

    const payAmount = roundMoney(
      Math.max(0, totalPrice - discountAmount)
    );

    if (payAmount <= 0) {
      return res.status(400).json({
        error: "The payment amount must be greater than zero",
      });
    }

    // Stripe AUD amount must be represented in cents.
    const stripeAmount = Math.round(payAmount * 100);

    if (
      !Number.isSafeInteger(stripeAmount) ||
      stripeAmount < 50
    ) {
      return res.status(400).json({
        error: "The payment amount is below the minimum accepted by Stripe",
      });
    }

    // 8. Find or create Stripe customer.
    let customer;

    const existingCustomers = await stripe.customers.list({
      email: customerInfo.email,
      limit: 1,
    });

    if (existingCustomers.data.length > 0) {
      customer = existingCustomers.data[0];

      await stripe.customers.update(customer.id, {
        name: customerInfo.fullName,
        phone: customerInfo.phone,
        address: {
          line1: customerInfo.house,
          city: customerInfo.city,
          state: customerInfo.state,
          postal_code: customerInfo.zipCode,
          country: "AU",
        },
      });
    } else {
      customer = await stripe.customers.create({
        email: customerInfo.email,
        name: customerInfo.fullName,
        phone: customerInfo.phone,
        address: {
          line1: customerInfo.house,
          city: customerInfo.city,
          state: customerInfo.state,
          postal_code: customerInfo.zipCode,
          country: "AU",
        },
      });
    }

    // 9. Create MongoDB order.
    createdOrder = await orderModel.create({
      orderId: generateOrderId(),
      products: verifiedItems,
      billingInfo: customerInfo,
      shippingInfo: customerInfo,
      deliveryInfo: {
        type: "Default",
        cost: 0,
        area: null,
      },
      paymentMethod: "Stripe",
      paymentStatus: "Unpaid",
      status: "Draft",
      totalPrice,
      payAmount,
      coupon,
      vat,
      tax,
    });

    // 10. Create Stripe Checkout line item.
    // One combined line item ensures the Stripe amount matches
    // the server-calculated total, including tax and coupon discount.
    const lineItems = [
      {
        price_data: {
          currency: "aud",
          product_data: {
            name: "Brisbane Surgical Supplies - Order",
            description: verifiedItems
              .map(
                (item) =>
                  `${item.name} x ${item.qty}`
              )
              .join(", ")
              .slice(0, 500),
          },
          unit_amount: stripeAmount,
        },
        quantity: 1,
      },
    ];

    // 11. Create Stripe Checkout Session.
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL.replace(
      /\/$/,
      ""
    );

    const session = await stripe.checkout.sessions.create({
      mode: "payment",

      customer: customer.id,

      customer_update: {
        name: "auto",
        address: "auto",
      },

      billing_address_collection: "required",

      shipping_address_collection: {
        allowed_countries: ["AU"],
      },

      line_items: lineItems,

      success_url:
        `${siteUrl}/checkout/success?session_id={CHECKOUT_SESSION_ID}`,

      cancel_url:
        `${siteUrl}/checkout/cancel`,

      metadata: {
        orderId: createdOrder.orderId,
        orderDbId: createdOrder._id.toString(),
        customer_email: customerInfo.email,
      },

      payment_intent_data: {
        metadata: {
          orderId: createdOrder.orderId,
          orderDbId: createdOrder._id.toString(),
        },
      },
    });

    // 12. Save Stripe session ID.
    createdOrder.stripeSessionId = session.id;
    await createdOrder.save();

    // 13. Return Stripe Checkout URL.
    return res.status(200).json({
      success: true,
      url: session.url,
    });

  } catch (error) {
    console.error(
      "Stripe Checkout Error:",
      error.message
    );

    // Remove draft order if Stripe session creation failed.
    if (createdOrder && !createdOrder.stripeSessionId) {
      try {
        await orderModel.findByIdAndDelete(
          createdOrder._id
        );
      } catch (deleteError) {
        console.error(
          "Draft order cleanup failed:",
          deleteError.message
        );
      }
    }

    return res.status(400).json({
      error:
        error.message ||
        "Unable to create Stripe checkout session",
    });
  }
}
