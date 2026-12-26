
export const order = {
  orderId: String,
  orderDate: { type: Date, default: Date.now },
  products: Array,

  // Order status
  status: String,
  orderStatus: String,

  // Payment details
  paymentStatus: String,
  paymentMethod: String,
  paymentId: String,
  stripeSessionId: String,
  paidAt: Date,

  // Refund tracking
  refundStatus: {
    type: String,
    default: "Not Refunded",
  },
  refundedAmount: {
    type: Number,
    default: 0,
  },

  // Email delivery tracking
  receiptEmailSent: {
    type: Boolean,
    default: false,
  },
  adminEmailSent: {
    type: Boolean,
    default: false,
  },
  emailLastAttemptAt: Date,
  emailError: String,

  // Customer and delivery information
  billingInfo: Object,
  shippingInfo: Object,
  deliveryInfo: Object,

  // Order totals
  totalPrice: Number,
  payAmount: Number,
  coupon: Object,
  vat: { type: Number, default: 0 },
  tax: { type: Number, default: 0 },

  new: { type: Boolean, default: true },

  user: [
    {
      type: mongoose.Schema.Types.ObjectId,
      ref: "user",
    },
  ],
};
