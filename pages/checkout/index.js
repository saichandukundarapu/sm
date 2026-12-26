import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useRouter } from "next/router";
import { useSession } from "next-auth/react";
import { toast } from "react-toastify";

import HeadData from "~/components/Head";
import { checkPercentage, postData } from "~/lib/clientFunctions";
import { applyCoupon, resetCart } from "~/redux/cart.slice";

const ImageLoader = dynamic(() => import("~/components/Image"));

const emptyAddress = {
  fullName: "",
  email: "",
  phone: "",
  house: "",
  city: "",
  state: "",
  zipCode: "",
  country: "Australia",
};

const Checkout = () => {
  const cartData = useSelector((state) => state.cart);
  const settings = useSelector((state) => state.settings);

  const dispatch = useDispatch();
  const router = useRouter();

  const { data: session, status } = useSession();

  const currencySymbol =
    settings?.settingsData?.currency?.symbol || "$";

  const logoUrl =
    settings?.settingsData?.logo?.[0]?.url || "";

  const [customer, setCustomer] = useState(emptyAddress);
  const [checkoutMode, setCheckoutMode] = useState("guest");
  const [couponCode, setCouponCode] = useState(
    cartData?.coupon?.code || ""
  );
  const [loading, setLoading] = useState(false);

  // Payment choice: stripe or request
  const [paymentChoice, setPaymentChoice] = useState("request");

  // Prefill member details
  useEffect(() => {
    if (status === "authenticated" && session?.user) {
      setCheckoutMode("member");

      setCustomer((previous) => ({
        ...previous,
        fullName: previous.fullName || session.user.name || "",
        email: previous.email || session.user.email || "",
      }));
    }
  }, [status, session]);

  // Restore existing billing information
  useEffect(() => {
    if (cartData?.billingInfo?.fullName) {
      setCustomer((previous) => ({
        ...previous,
        ...cartData.billingInfo,
      }));
    }
  }, [cartData?.loaded]);

  const handleChange = (e) => {
    const { name, value } = e.target;

    setCustomer((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  const decimalBalance = (num) =>
    Math.round((Number(num) || 0) * 10) / 10;

  const items = cartData?.items || [];

  const getTotalPrice = decimalBalance(
    items.reduce(
      (total, item) =>
        total + Number(item.qty || 0) * Number(item.price || 0),
      0
    )
  );

  const discountPrice =
    ((cartData?.coupon?.discount || 0) / 100) *
    getTotalPrice;

  const getTotalVat = decimalBalance(
    items.reduce(
      (total, item) =>
        total +
        checkPercentage(
          item.qty * item.price,
          item.vat || 0
        ),
      0
    )
  );

  const getTotalTax = decimalBalance(
    items.reduce(
      (total, item) =>
        total +
        checkPercentage(
          item.qty * item.price,
          item.tax || 0
        ),
      0
    )
  );

  const finalPrice = decimalBalance(
    getTotalPrice +
      getTotalVat +
      getTotalTax -
      discountPrice
  );

  const itemCount = items.reduce(
    (total, item) => total + Number(item.qty || 0),
    0
  );

  // Coupon
  const checkCoupon = async () => {
    if (!couponCode.trim()) {
      return toast.warning("Please enter a coupon code");
    }

    try {
      const data = await postData("/api/order/coupon", {
        code: couponCode.trim(),
      });

      if (data?.success) {
        dispatch(
          applyCoupon({
            code: data.code,
            discount: data.discount,
          })
        );

        toast.success(data.message);
      } else {
        toast.error(data?.message || "Invalid coupon");
      }
    } catch (error) {
      toast.error("Unable to apply coupon");
    }
  };

  // Membership sign-in
  const openMembershipCheckout = () => {
    router.push("/signin?callbackUrl=%2Fcheckout");
  };

  // Form field component
  const renderField = (
    label,
    name,
    placeholder,
    type = "text",
    fullWidth = false
  ) => (
    <div
      className={`brand-field ${
        fullWidth ? "brand-field-full" : ""
      }`}
    >
      <label htmlFor={`checkout-${name}`}>
        {label}
        <span className="required-star"> *</span>
      </label>

      <input
        id={`checkout-${name}`}
        type={type}
        name={name}
        value={customer[name] || ""}
        onChange={handleChange}
        placeholder={placeholder}
        autoComplete={
          name === "fullName"
            ? "name"
            : name === "email"
            ? "email"
            : name === "phone"
            ? "tel"
            : name === "house"
            ? "street-address"
            : name === "city"
            ? "address-level2"
            : name === "state"
            ? "address-level1"
            : name === "zipCode"
            ? "postal-code"
            : "country-name"
        }
        required
      />
    </div>
  );

  // Validate customer information
  const validateCustomer = () => {
    if (!items.length) {
      toast.warning("Your cart is empty");
      return null;
    }

    if (
      checkoutMode === "member" &&
      status !== "authenticated"
    ) {
      openMembershipCheckout();
      return null;
    }

    const requiredFields = [
      ["fullName", "Please enter your full name"],
      ["email", "Please enter your email"],
      ["phone", "Please enter your phone number"],
      ["house", "Please enter your street address"],
      ["city", "Please enter your suburb or city"],
      ["state", "Please enter your state"],
      ["zipCode", "Please enter your postcode"],
      ["country", "Please enter your country"],
    ];

    for (const [field, message] of requiredFields) {
      if (!String(customer[field] || "").trim()) {
        toast.warning(message);
        return null;
      }
    }

    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailPattern.test(customer.email.trim())) {
      toast.warning("Please enter a valid email address");
      return null;
    }

    return {
      ...customer,
      fullName: customer.fullName.trim(),
      email: customer.email.trim(),
      phone: customer.phone.trim(),
    };
  };

  // Start Stripe Checkout
  const startStripeCheckout = async (e) => {
    e.preventDefault();

    if (loading) return;

    const customerInfo = validateCustomer();

    if (!customerInfo) return;

    try {
      setLoading(true);

      const response = await postData(
        "/api/checkout/create-checkout-session",
        {
          cartData: {
            items,
            coupon: cartData.coupon || {
              code: "",
              discount: 0,
            },
            deliveryInfo: cartData.deliveryInfo || {
              type: "Default",
              cost: 0,
              area: null,
            },
          },
          billingInfo: customerInfo,
        }
      );

      if (response?.url) {
        window.location.assign(response.url);
        return;
      }

      toast.error(
        response?.error ||
          response?.message ||
          "Unable to start secure payment. Please try again."
      );

      setLoading(false);
    } catch (error) {
      console.error("Stripe checkout error:", error);

      toast.error(
        "Unable to start secure payment. Please try again."
      );

      setLoading(false);
    }
  };

  // Submit order request without online payment
  const submitOrder = async (e) => {
    e.preventDefault();

    if (loading) return;

    const customerInfo = validateCustomer();

    if (!customerInfo) return;

    const orderData = {
      coupon: cartData.coupon || {
        code: "",
        discount: 0,
      },
      products: items,
      billingInfo: customerInfo,
      shippingInfo: customerInfo,
      deliveryInfo: {
        type: "Default",
        cost: 0,
        area: null,
      },
      paymentData: {
        method: "Order Request",
        id: null,
      },
    };

    try {
      setLoading(true);

      const formData = new FormData();

      formData.append(
        "checkoutData",
        JSON.stringify(orderData)
      );

      const response = await postData(
        "/api/order/new",
        formData
      );

      if (
        response?.success &&
        response?.createdOrder?._id
      ) {
        dispatch(resetCart());

        toast.success(
          "Your order request has been submitted!"
        );

        router.push(
          `/checkout/success/${response.createdOrder._id}`
        );
      } else {
        toast.error(
          response?.message ||
            "Unable to submit your order. Please try again."
        );
      }
    } catch (error) {
      console.error("Order submission error:", error);

      toast.error(
        "Something went wrong. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <HeadData title="Checkout | Brisbane Surgical Supplies" />

      <main className="brand-checkout">
        <div className="brand-container">

          {/* HEADER */}
          <header className="brand-header">
            <div className="brand-header-content">

              <div className="brand-logo">
                {logoUrl ? (
                  <ImageLoader
                    src={logoUrl}
                    width={210}
                    height={75}
                    alt="Brisbane Surgical Supplies"
                  />
                ) : (
                  <div className="brand-fallback">
                    BRISBANE
                    <strong>SURGICAL SUPPLIES</strong>
                  </div>
                )}
              </div>

              <div className="brand-heading">
                <span className="brand-eyebrow">
                  SECURE CHECKOUT
                </span>

                <h1>
                  Complete Your <span>Order</span>
                </h1>

                <p>
                  Provide your details and review your
                  selected healthcare products.
                </p>
              </div>

            </div>

            <div className="header-decoration">
              <div className="decoration-circle">
                <svg viewBox="0 0 100 100" fill="none">
                  <path
                    d="M39 15H61V39H85V61H61V85H39V61H15V39H39V15Z"
                    fill="url(#brandGradient)"
                  />
                  <defs>
                    <linearGradient
                      id="brandGradient"
                      x1="15"
                      y1="15"
                      x2="85"
                      y2="85"
                    >
                      <stop stopColor="#078F8C" />
                      <stop offset="1" stopColor="#F39A16" />
                    </linearGradient>
                  </defs>
                </svg>
              </div>
            </div>
          </header>

          {/* PROGRESS */}
          <div className="brand-progress">
            <div className="progress-item active">
              <span>01</span>
              Customer details
            </div>

            <div className="progress-line" />

            <div className="progress-item">
              <span>02</span>
              Order review
            </div>

            <div className="progress-line" />

            <div className="progress-item">
              <span>03</span>
              Confirmation
            </div>
          </div>

          {/* MAIN CONTENT */}
          <div className="brand-layout">

            {/* CUSTOMER DETAILS */}
            <section className="brand-form-card">

              <div className="card-heading">
                <div className="heading-icon">
                  <svg viewBox="0 0 24 24" fill="none">
                    <path
                      d="M20 21V19C20 16.8 18.2 15 16 15H8C5.8 15 4 16.8 4 19V21M12 11C14.2 11 16 9.2 16 7S14.2 3 12 3 8 4.8 8 7 9.8 11 12 11Z"
                      stroke="currentColor"
                      strokeWidth="1.7"
                      strokeLinecap="round"
                    />
                  </svg>
                </div>

                <div>
                  <h2>Customer Information</h2>
                  <p>
                    Enter your contact and delivery details.
                  </p>
                </div>
              </div>

              {/* CHECKOUT MODE */}
              {status !== "authenticated" && (
                <div className="checkout-choice">

                  <button
                    type="button"
                    className={`choice-card ${
                      checkoutMode === "guest"
                        ? "choice-active"
                        : ""
                    }`}
                    onClick={() => setCheckoutMode("guest")}
                  >
                    <span className="choice-top">
                      <span className="choice-symbol">G</span>
                      <span className="choice-check">
                        {checkoutMode === "guest" ? "✓" : ""}
                      </span>
                    </span>

                    <strong>Guest Checkout</strong>

                    <small>
                      Continue without creating an account.
                    </small>
                  </button>

                  <button
                    type="button"
                    className="choice-card membership-choice"
                    onClick={openMembershipCheckout}
                  >
                    <span className="choice-top">
                      <span className="choice-symbol member-symbol">
                        M
                      </span>
                      <span className="member-tag">
                        MEMBERSHIP
                      </span>
                    </span>

                    <strong>Membership Checkout</strong>

                    <small>
                      Sign in or register to manage your orders.
                    </small>
                  </button>

                </div>
              )}

              {status === "authenticated" && (
                <div className="member-message">
                  <span className="member-tick">✓</span>

                  <div>
                    <strong>Welcome back!</strong>
                    <p>
                      Signed in as {session?.user?.email}
                    </p>
                  </div>

                  <span className="member-status">
                    MEMBER
                  </span>
                </div>
              )}

              {checkoutMode === "guest" &&
                status !== "authenticated" && (
                  <div className="guest-message">
                    <span className="info-icon">i</span>
                    <span>
                      You can submit your order without
                      creating an account.
                    </span>
                  </div>
                )}

              {/* CUSTOMER FORM */}
              {(checkoutMode === "guest" ||
                (checkoutMode === "member" &&
                  status === "authenticated")) && (
                <form
                  className="brand-form"
                  onSubmit={
                    paymentChoice === "stripe"
                      ? startStripeCheckout
                      : submitOrder
                  }
                >

                  {/* CONTACT */}
                  <div className="form-section">
                    <div className="form-section-heading">
                      <span>01</span>
                      <h3>Contact details</h3>
                    </div>

                    <div className="form-grid">
                      {renderField(
                        "Full name",
                        "fullName",
                        "Enter your full name",
                        "text",
                        true
                      )}

                      {renderField(
                        "Email address",
                        "email",
                        "name@example.com",
                        "email"
                      )}

                      {renderField(
                        "Phone number",
                        "phone",
                        "Enter phone number",
                        "tel"
                      )}
                    </div>
                  </div>

                  {/* ADDRESS */}
                  <div className="form-section">
                    <div className="form-section-heading">
                      <span>02</span>
                      <h3>Delivery address</h3>
                    </div>

                    <div className="form-grid">
                      {renderField(
                        "Street address",
                        "house",
                        "House number and street",
                        "text",
                        true
                      )}

                      {renderField(
                        "Suburb / City",
                        "city",
                        "Enter suburb or city"
                      )}

                      {renderField(
                        "State",
                        "state",
                        "Enter state"
                      )}

                      {renderField(
                        "Postcode",
                        "zipCode",
                        "Enter postcode"
                      )}

                      {renderField(
                        "Country",
                        "country",
                        "Enter country",
                        "text",
                        true
                      )}
                    </div>
                  </div>

                  {/* PAYMENT OPTIONS */}
                  <div className="form-section">
                    <div className="form-section-heading">
                      <span>03</span>
                      <h3>Choose payment method</h3>
                    </div>

                    <div className="payment-choice-grid">

                      <button
                        type="button"
                        className={`payment-choice-card ${
                          paymentChoice === "stripe"
                            ? "payment-choice-active"
                            : ""
                        }`}
                        onClick={() =>
                          setPaymentChoice("stripe")
                        }
                        aria-pressed={paymentChoice === "stripe"}
                      >
                        <span className="payment-choice-top">
                          <span className="payment-choice-symbol">
                            💳
                          </span>

                          <span className="choice-check">
                            {paymentChoice === "stripe" ? "✓" : ""}
                          </span>
                        </span>

                        <strong>Pay Online</strong>

                        <small>
                          Pay securely online using the Stripe
                          checkout page.
                        </small>

                        <span className="payment-label">
                          SECURE PAYMENT
                        </span>
                      </button>

                      <button
                        type="button"
                        className={`payment-choice-card ${
                          paymentChoice === "request"
                            ? "payment-choice-active"
                            : ""
                        }`}
                        onClick={() =>
                          setPaymentChoice("request")
                        }
                        aria-pressed={paymentChoice === "request"}
                      >
                        <span className="payment-choice-top">
                          <span className="payment-choice-symbol">
                            📋
                          </span>

                          <span className="choice-check">
                            {paymentChoice === "request" ? "✓" : ""}
                          </span>
                        </span>

                        <strong>Order Request</strong>

                        <small>
                          Submit your order without paying online.
                          Our team will contact you.
                        </small>

                        <span className="payment-label">
                          NO ONLINE PAYMENT
                        </span>
                      </button>

                    </div>
                  </div>

                  {/* ORDER INFORMATION */}
                  <div className="order-information">
                    <div className="information-icon">
                      <svg viewBox="0 0 24 24" fill="none">
                        <path
                          d="M12 3L20 7V12C20 17 16.5 20 12 22C7.5 20 4 17 4 12V7L12 3Z"
                          stroke="currentColor"
                          strokeWidth="1.7"
                        />
                        <path
                          d="M9 12L11 14L15 10"
                          stroke="currentColor"
                          strokeWidth="1.7"
                          strokeLinecap="round"
                        />
                      </svg>
                    </div>

                    <div>
                      <strong>
                        {paymentChoice === "stripe"
                          ? "Secure Stripe payment"
                          : "Order request information"}
                      </strong>

                      <p>
                        {paymentChoice === "stripe"
                          ? "You will be redirected to Stripe's secure checkout page to complete your payment."
                          : "This is not an online payment. Our team will contact you to confirm availability, delivery and purchase details."}
                      </p>
                    </div>
                  </div>

                  {/* SUBMIT */}
                  <button
                    type="submit"
                    className="submit-order"
                    disabled={loading || status === "loading"}
                  >
                    <span>
                      {loading
                        ? "Please wait..."
                        : paymentChoice === "stripe"
                        ? `Pay ${currencySymbol}${finalPrice} Securely`
                        : "Submit Order Request"}
                    </span>

                    {!loading && (
                      <span className="submit-arrow">→</span>
                    )}
                  </button>

                  <p className="form-note">
                    {paymentChoice === "stripe"
                      ? "Secure online payment powered by Stripe."
                      : "Our team will contact you regarding your order request."}
                  </p>

                </form>
              )}
            </section>

            {/* ORDER SUMMARY */}
            <aside className="brand-summary">

              <div className="summary-heading">
                <div>
                  <span>YOUR SELECTION</span>
                  <h2>Order Summary</h2>
                </div>

                <span className="item-badge">
                  {itemCount} ITEMS
                </span>
              </div>

              <div className="summary-products">
                {items.map((item, index) => (
                  <div
                    className="summary-product"
                    key={item.uid || item._id || index}
                  >
                    <div className="product-image">
                      <ImageLoader
                        src={item.image?.[0]?.url}
                        width={65}
                        height={65}
                        alt={item.name}
                      />
                    </div>

                    <div className="product-details">
                      <strong>{item.name}</strong>

                      <span>Qty: {item.qty}</span>

                      {item.color?.name && (
                        <span>
                          Color: {item.color.name}
                        </span>
                      )}

                      {item.attribute?.name && (
                        <span>
                          {item.attribute.for}: {item.attribute.name}
                        </span>
                      )}
                    </div>

                    <strong className="product-price">
                      {currencySymbol}
                      {decimalBalance(item.qty * item.price)}
                    </strong>
                  </div>
                ))}

                {!items.length && (
                  <p className="empty-cart">
                    Your cart is currently empty.
                  </p>
                )}
              </div>

              <div className="summary-divider" />

              <div className="price-lines">
                <div>
                  <span>Subtotal</span>
                  <strong>
                    {currencySymbol}{getTotalPrice}
                  </strong>
                </div>

                <div>
                  <span>Tax</span>
                  <strong>
                    {currencySymbol}{getTotalTax}
                  </strong>
                </div>

                <div>
                  <span>VAT</span>
                  <strong>
                    {currencySymbol}{getTotalVat}
                  </strong>
                </div>

                <div>
                  <span>Discount</span>
                  <strong className="discount">
                    -{currencySymbol}{decimalBalance(discountPrice)}
                  </strong>
                </div>

                <div>
                  <span>Delivery</span>
                  <strong>{currencySymbol}0</strong>
                </div>
              </div>

              <div className="summary-divider" />

              <div className="grand-total">
                <div>
                  <strong>Total amount</strong>
                  <small>Including applicable taxes</small>
                </div>

                <strong className="total-price">
                  {currencySymbol}{finalPrice}
                </strong>
              </div>

              {/* COUPON */}
              <div className="coupon-section">
                <label htmlFor="checkout-coupon">
                  PROMO CODE
                </label>

                <div className="coupon-row">
                  <input
                    id="checkout-coupon"
                    type="text"
                    value={couponCode}
                    onChange={(e) =>
                      setCouponCode(e.target.value)
                    }
                    placeholder="Enter coupon code"
                  />

                  <button
                    type="button"
                    onClick={checkCoupon}
                  >
                    Apply
                  </button>
                </div>
              </div>

              <div className="summary-trust">
                <span>✓</span>

                <p>
                  {paymentChoice === "stripe"
                    ? "You will complete your payment securely through Stripe."
                    : "Your order details are submitted securely. Our team will contact you to confirm your request."}
                </p>
              </div>

              {logoUrl && (
                <div className="summary-logo">
                  <ImageLoader
                    src={logoUrl}
                    width={155}
                    height={55}
                    alt="Brisbane Surgical Supplies"
                  />
                </div>
              )}

            </aside>
          </div>

          <footer className="brand-footer">
            © {new Date().getFullYear()} Brisbane Surgical Supplies
          </footer>
        </div>
      </main>

      <style jsx>{`
        .brand-checkout {
          --brand-teal: #078f8c;
          --brand-teal-dark: #067572;
          --brand-orange: #f39a16;
          --brand-navy: #243b45;
          --brand-text: #354650;
          --brand-muted: #7c8a91;
          --brand-border: #e5eeed;

          min-height: 100vh;
          padding: 38px 20px 45px;
          background:
            radial-gradient(
              circle at 0% 0%,
              rgba(7, 143, 140, 0.08),
              transparent 32%
            ),
            radial-gradient(
              circle at 100% 30%,
              rgba(243, 154, 22, 0.07),
              transparent 28%
            ),
            #f6f9f8;
          color: var(--brand-text);
          font-family: inherit;
        }

        .brand-container {
          max-width: 1190px;
          margin: 0 auto;
        }

        /* HEADER */

        .brand-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 25px;
          min-height: 205px;
          padding: 30px 36px;
          margin-bottom: 23px;
          border: 1px solid #e2edeb;
          border-radius: 17px;
          background: linear-gradient(120deg, #ffffff, #f2faf8);
          box-shadow: 0 8px 30px rgba(30, 75, 77, 0.04);
          overflow: hidden;
        }

        .brand-header-content {
          min-width: 0;
        }

        .brand-logo {
          display: flex;
          align-items: center;
          min-height: 62px;
          margin-bottom: 18px;
        }

        .brand-logo :global(img) {
          display: block;
          width: auto;
          max-width: 205px;
          max-height: 65px;
          object-fit: contain;
        }

        .brand-fallback {
          color: var(--brand-teal);
          font-size: 19px;
          font-weight: 900;
          line-height: 1.1;
        }

        .brand-fallback strong {
          display: block;
          color: var(--brand-orange);
          font-size: 12px;
          letter-spacing: 1.5px;
        }

        .brand-eyebrow {
          color: var(--brand-teal);
          font-size: 10px;
          font-weight: 900;
          letter-spacing: 1.8px;
        }

        .brand-heading h1 {
          margin: 8px 0;
          color: var(--brand-navy);
          font-size: clamp(28px, 4vw, 39px);
          font-weight: 850;
          line-height: 1.2;
          letter-spacing: -1px;
        }

        .brand-heading h1 span {
          color: var(--brand-orange);
        }

        .brand-heading p {
          margin: 0;
          color: var(--brand-muted);
          font-size: 13px;
          line-height: 1.7;
        }

        .header-decoration {
          display: flex;
          align-items: center;
          justify-content: center;
          width: 165px;
          height: 165px;
          flex-shrink: 0;
          border-radius: 50%;
          background: conic-gradient(
            from 35deg,
            rgba(7, 143, 140, 0.13),
            rgba(243, 154, 22, 0.16),
            rgba(7, 143, 140, 0.1)
          );
        }

        .decoration-circle {
          width: 105px;
          height: 105px;
        }

        .decoration-circle svg {
          width: 100%;
          height: 100%;
        }

        /* PROGRESS */

        .brand-progress {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 16px;
          padding: 16px;
          margin-bottom: 23px;
          border: 1px solid var(--brand-border);
          border-radius: 12px;
          background: #fff;
        }

        .progress-item {
          display: flex;
          align-items: center;
          gap: 8px;
          color: #9aa7a9;
          font-size: 11px;
          font-weight: 700;
          white-space: nowrap;
        }

        .progress-item > span {
          display: flex;
          align-items: center;
          justify-content: center;
          width: 29px;
          height: 29px;
          border-radius: 50%;
          background: #f0f3f2;
          color: #849292;
          font-size: 10px;
          font-weight: 900;
        }

        .progress-item.active {
          color: var(--brand-teal);
        }

        .progress-item.active > span {
          color: #fff;
          background: var(--brand-teal);
        }

        .progress-line {
          width: 45px;
          height: 1px;
          background: #e5eae8;
        }

        /* MAIN LAYOUT */

        .brand-layout {
          display: grid;
          grid-template-columns: minmax(0, 1.5fr) minmax(300px, 0.82fr);
          gap: 22px;
          align-items: start;
        }

        .brand-form-card,
        .brand-summary {
          min-width: 0;
          padding: 27px;
          border: 1px solid var(--brand-border);
          border-radius: 15px;
          background: #fff;
          box-shadow: 0 8px 28px rgba(30, 75, 77, 0.045);
        }

        /* SECTION HEADING */

        .card-heading {
          display: flex;
          align-items: center;
          gap: 13px;
          margin-bottom: 23px;
        }

        .heading-icon {
          display: flex;
          align-items: center;
          justify-content: center;
          width: 43px;
          height: 43px;
          flex-shrink: 0;
          border-radius: 11px;
          color: var(--brand-teal);
          background: #eaf7f5;
        }

        .heading-icon svg {
          width: 22px;
          height: 22px;
        }

        .card-heading h2 {
          margin: 0 0 5px;
          color: var(--brand-navy);
          font-size: 17px;
          font-weight: 850;
        }

        .card-heading p {
          margin: 0;
          color: var(--brand-muted);
          font-size: 11px;
        }

        /* CHECKOUT OPTIONS */

        .checkout-choice {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 13px;
          margin-bottom: 20px;
        }

        .choice-card {
          display: flex;
          flex-direction: column;
          align-items: stretch;
          min-width: 0;
          min-height: 150px;
          padding: 15px;
          border: 1px solid #e5ebea;
          border-radius: 11px;
          background: #fff;
          text-align: left;
          color: var(--brand-navy);
          cursor: pointer;
          transition: 0.2s ease;
          font-family: inherit;
        }

        .choice-card:hover {
          border-color: var(--brand-teal);
          transform: translateY(-2px);
        }

        .choice-active {
          border: 1.5px solid var(--brand-teal);
          background: linear-gradient(135deg, #f0faf8, #fff);
          box-shadow: 0 5px 16px rgba(7, 143, 140, 0.08);
        }

        .choice-top {
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin-bottom: 12px;
        }

        .choice-symbol {
          display: flex;
          align-items: center;
          justify-content: center;
          width: 34px;
          height: 34px;
          border-radius: 9px;
          color: var(--brand-teal);
          background: #e8f5f3;
          font-size: 14px;
          font-weight: 900;
        }

        .member-symbol {
          color: #bd760d;
          background: #fff3df;
        }

        .choice-check {
          display: flex;
          align-items: center;
          justify-content: center;
          width: 19px;
          height: 19px;
          border: 1px solid #d8e0df;
          border-radius: 50%;
          color: #fff;
          font-size: 10px;
        }

        .choice-active .choice-check {
          border-color: var(--brand-teal);
          background: var(--brand-teal);
        }

        .member-tag {
          color: #b87712;
          font-size: 8px;
          font-weight: 900;
          letter-spacing: 1px;
        }

        .choice-card > strong {
          margin-bottom: 6px;
          font-size: 12px;
          font-weight: 850;
        }

        .choice-card > small {
          color: var(--brand-muted);
          font-size: 10px;
          line-height: 1.6;
        }

        .member-message {
          display: flex;
          align-items: center;
          gap: 11px;
          padding: 13px;
          margin-bottom: 20px;
          border: 1px solid #cde9e3;
          border-radius: 9px;
          background: #f0faf7;
        }

        .member-tick {
          display: flex;
          align-items: center;
          justify-content: center;
          width: 30px;
          height: 30px;
          flex-shrink: 0;
          border-radius: 50%;
          color: #fff;
          background: var(--brand-teal);
        }

        .member-message strong {
          font-size: 12px;
          color: var(--brand-teal-dark);
        }

        .member-message p {
          margin: 4px 0 0;
          color: #718d88;
          font-size: 10px;
          overflow-wrap: anywhere;
        }

        .member-status {
          margin-left: auto;
          color: var(--brand-teal);
          font-size: 8px;
          font-weight: 900;
        }

        .guest-message {
          display: flex;
          align-items: center;
          gap: 11px;
          padding: 13px 15px;
          margin-bottom: 21px;
          border: 1px solid #dcecea;
          border-radius: 9px;
          color: #56777b;
          background: #f2f8f8;
          font-size: 12px;
          line-height: 1.5;
        }

        .info-icon {
          display: flex;
          align-items: center;
          justify-content: center;
          width: 23px;
          height: 23px;
          flex-shrink: 0;
          border-radius: 50%;
          color: #fff;
          background: var(--brand-teal);
          font-weight: 900;
        }

        /* FORM */

        .form-section {
          padding: 22px 0 7px;
          border-top: 1px solid #e9efed;
        }

        .form-section-heading {
          display: flex;
          align-items: center;
          gap: 11px;
          margin-bottom: 22px;
        }

        .form-section-heading > span {
          display: flex;
          align-items: center;
          justify-content: center;
          width: 34px;
          height: 34px;
          flex-shrink: 0;
          border-radius: 9px;
          color: #fff;
          background: var(--brand-teal);
          font-size: 11px;
          font-weight: 900;
        }

        .form-section-heading h3 {
          margin: 0;
          color: var(--brand-navy);
          font-size: 15px;
          font-weight: 850;
        }

        .form-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 18px 19px;
          align-items: start;
        }

        .brand-field {
          display: flex !important;
          flex-direction: column !important;
          align-items: stretch !important;
          justify-content: flex-start !important;
          width: 100% !important;
          min-width: 0;
          margin: 0 !important;
          padding: 0 !important;
          float: none !important;
        }

        .brand-field-full {
          grid-column: 1 / -1;
        }

        .brand-field label {
          display: block !important;
          position: static !important;
          width: 100% !important;
          margin: 0 0 8px !important;
          padding: 0 !important;
          color: #354c56 !important;
          font-size: 12px !important;
          font-weight: 750 !important;
          line-height: 1.4 !important;
          text-align: left !important;
          transform: none !important;
        }

        .brand-field .required-star {
          color: var(--brand-orange);
        }

        .brand-field input {
          display: block !important;
          position: static !important;
          width: 100% !important;
          max-width: none !important;
          min-width: 0 !important;
          height: 47px !important;
          box-sizing: border-box !important;
          margin: 0 !important;
          padding: 0 13px !important;
          border: 1px solid #dce8e6 !important;
          border-radius: 8px !important;
          outline: none !important;
          color: #304750 !important;
          background: #fbfdfc !important;
          box-shadow: none !important;
          font-family: inherit !important;
          font-size: 13px !important;
          line-height: normal !important;
          transition: border-color 0.2s ease, box-shadow 0.2s ease !important;
        }

        .brand-field input::placeholder {
          color: #a2b0b2 !important;
          opacity: 1;
        }

        .brand-field input:focus {
          border-color: var(--brand-teal) !important;
          background: #fff !important;
          box-shadow: 0 0 0 3px rgba(7, 143, 140, 0.1) !important;
        }

        /* PAYMENT OPTIONS */

        .payment-choice-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 13px;
        }

        .payment-choice-card {
          display: flex;
          flex-direction: column;
          align-items: stretch;
          min-width: 0;
          min-height: 175px;
          padding: 16px;
          border: 1px solid #e5ebea;
          border-radius: 11px;
          background: #fff;
          text-align: left;
          color: var(--brand-navy);
          cursor: pointer;
          transition: 0.2s ease;
          font-family: inherit;
        }

        .payment-choice-card:hover {
          border-color: var(--brand-teal);
          transform: translateY(-2px);
        }

        .payment-choice-active {
          border: 1.5px solid var(--brand-teal);
          background: linear-gradient(135deg, #f0faf8, #fff);
          box-shadow: 0 5px 16px rgba(7, 143, 140, 0.08);
        }

        .payment-choice-top {
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin-bottom: 12px;
        }

        .payment-choice-symbol {
          display: flex;
          align-items: center;
          justify-content: center;
          width: 36px;
          height: 36px;
          border-radius: 9px;
          background: #e8f5f3;
          font-size: 18px;
        }

        .payment-choice-card > strong {
          margin-bottom: 7px;
          font-size: 13px;
          font-weight: 850;
        }

        .payment-choice-card > small {
          color: var(--brand-muted);
          font-size: 10px;
          line-height: 1.6;
        }

        .payment-label {
          margin-top: 12px;
          color: var(--brand-teal);
          font-size: 8px;
          font-weight: 900;
          letter-spacing: 1px;
        }

        /* INFORMATION BOX */

        .order-information {
          display: flex;
          align-items: flex-start;
          gap: 13px;
          padding: 17px;
          margin-top: 17px;
          border: 1px solid #f0e5d2;
          border-radius: 11px;
          background: linear-gradient(110deg, #fffaf2, #ffffff);
        }

        .information-icon {
          display: flex;
          align-items: center;
          justify-content: center;
          width: 39px;
          height: 39px;
          flex-shrink: 0;
          border-radius: 10px;
          color: var(--brand-orange);
          background: #fff0d8;
        }

        .information-icon svg {
          width: 22px;
          height: 22px;
        }

        .order-information strong {
          color: #53645f;
          font-size: 12px;
          font-weight: 850;
        }

        .order-information p {
          margin: 6px 0 0;
          color: #7f8b88;
          font-size: 11px;
          line-height: 1.7;
        }

        /* SUBMIT BUTTON */

        .submit-order {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 13px;
          width: 100%;
          min-height: 52px;
          margin-top: 20px;
          padding: 12px 18px;
          border: none;
          border-radius: 9px;
          color: #fff;
          background: linear-gradient(
            105deg,
            #078f8c,
            #0aa7a0
          );
          box-shadow: 0 6px 16px rgba(7, 143, 140, 0.18);
          font-family: inherit;
          font-size: 13px;
          font-weight: 850;
          cursor: pointer;
          transition: 0.2s ease;
        }

        .submit-order:hover:not(:disabled) {
          background: linear-gradient(
            105deg,
            #067572,
            #078f8c
          );
          transform: translateY(-1px);
          box-shadow: 0 9px 20px rgba(7, 143, 140, 0.22);
        }

        .submit-order:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }

        .submit-arrow {
          font-size: 21px;
          line-height: 1;
        }

        .form-note {
          margin: 10px 0 0;
          color: #9aa7a6;
          text-align: center;
          font-size: 10px;
          line-height: 1.6;
        }

        /* ORDER SUMMARY */

        .brand-summary {
          position: sticky;
          top: 20px;
        }

        .summary-heading {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          margin-bottom: 22px;
        }

        .summary-heading > div > span {
          color: var(--brand-orange);
          font-size: 8px;
          font-weight: 900;
          letter-spacing: 1.5px;
        }

        .summary-heading h2 {
          margin: 5px 0 0;
          color: var(--brand-navy);
          font-size: 18px;
          font-weight: 850;
        }

        .item-badge {
          padding: 7px 10px;
          border-radius: 20px;
          color: var(--brand-teal);
          background: #eaf7f5;
          font-size: 9px;
          font-weight: 900;
          white-space: nowrap;
        }

        .summary-products {
          display: flex;
          flex-direction: column;
          gap: 16px;
        }

        .summary-product {
          display: flex;
          align-items: center;
          gap: 11px;
          min-width: 0;
        }

        .product-image {
          display: flex;
          align-items: center;
          justify-content: center;
          width: 59px;
          height: 59px;
          flex-shrink: 0;
          overflow: hidden;
          border: 1px solid #e8efed;
          border-radius: 9px;
          background: #f6faf9;
        }

        .product-image :global(img) {
          max-width: 100%;
          max-height: 100%;
          object-fit: contain;
        }

        .product-details {
          display: flex;
          flex: 1;
          flex-direction: column;
          gap: 4px;
          min-width: 0;
        }

        .product-details strong {
          color: #344c55;
          font-size: 11px;
          font-weight: 800;
          line-height: 1.5;
          overflow-wrap: anywhere;
        }

        .product-details span {
          color: #8b9b9e;
          font-size: 9px;
          line-height: 1.4;
          overflow-wrap: anywhere;
        }

        .product-price {
          color: var(--brand-navy);
          font-size: 11px;
          font-weight: 850;
          white-space: nowrap;
        }

        .empty-cart {
          color: var(--brand-muted);
          font-size: 12px;
          text-align: center;
          padding: 15px;
        }

        .summary-divider {
          height: 1px;
          margin: 20px 0;
          background: #e9efed;
        }

        .price-lines {
          display: flex;
          flex-direction: column;
          gap: 13px;
        }

        .price-lines > div {
          display: flex;
          justify-content: space-between;
          gap: 10px;
          color: #7e8f91;
          font-size: 11px;
        }

        .price-lines strong {
          color: #344d55;
          font-weight: 800;
          white-space: nowrap;
        }

        .price-lines .discount {
          color: var(--brand-teal);
        }

        .grand-total {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
        }

        .grand-total > div {
          display: flex;
          flex-direction: column;
          gap: 5px;
        }

        .grand-total > div strong {
          color: var(--brand-navy);
          font-size: 13px;
        }

        .grand-total small {
          color: #9ba9a9;
          font-size: 9px;
        }

        .total-price {
          color: var(--brand-teal);
          font-size: 24px;
          font-weight: 900;
          white-space: nowrap;
        }

        /* COUPON */

        .coupon-section {
          margin-top: 22px;
        }

        .coupon-section > label {
          display: block;
          margin-bottom: 8px;
          color: #7e9292;
          font-size: 9px;
          font-weight: 900;
          letter-spacing: 1.3px;
        }

        .coupon-row {
          display: flex;
          gap: 7px;
        }

        .coupon-row input {
          width: 100%;
          min-width: 0;
          height: 42px;
          padding: 0 11px;
          border: 1px solid #dce8e6;
          border-radius: 7px;
          outline: none;
          background: #fbfdfc;
          font-size: 12px;
        }

        .coupon-row input:focus {
          border-color: var(--brand-teal);
        }

        .coupon-row button {
          min-width: 68px;
          padding: 0 12px;
          border: 0;
          border-radius: 7px;
          color: #fff;
          background: var(--brand-navy);
          font-size: 10px;
          font-weight: 800;
          cursor: pointer;
        }

        .coupon-row button:hover {
          background: var(--brand-teal);
        }

        .summary-trust {
          display: flex;
          align-items: flex-start;
          gap: 10px;
          padding: 13px;
          margin-top: 21px;
          border-radius: 9px;
          background: #f1f8f7;
        }

        .summary-trust > span {
          display: flex;
          align-items: center;
          justify-content: center;
          width: 23px;
          height: 23px;
          flex-shrink: 0;
          border-radius: 50%;
          color: #fff;
          background: var(--brand-teal);
          font-size: 11px;
          font-weight: 900;
        }

        .summary-trust p {
          margin: 0;
          color: #708b89;
          font-size: 9px;
          line-height: 1.7;
        }

        .summary-logo {
          display: flex;
          justify-content: center;
          align-items: center;
          padding-top: 16px;
          margin-top: 17px;
          border-top: 1px solid #edf1ef;
        }

        .summary-logo :global(img) {
          width: auto;
          max-width: 155px;
          max-height: 50px;
          object-fit: contain;
        }

        .brand-footer {
          padding-top: 22px;
          color: #91a09e;
          text-align: center;
          font-size: 10px;
        }

        /* TABLET */

        @media (max-width: 900px) {
          .brand-layout {
            grid-template-columns: minmax(0, 1.2fr) minmax(260px, 0.8fr);
            gap: 15px;
          }

          .brand-form-card,
          .brand-summary {
            padding: 20px;
          }
        }

        @media (max-width: 760px) {
          .brand-layout {
            grid-template-columns: 1fr;
          }

          .brand-summary {
            position: static;
          }

          .brand-header {
            min-height: 180px;
          }

          .header-decoration {
            width: 120px;
            height: 120px;
          }

          .decoration-circle {
            width: 80px;
            height: 80px;
          }
        }

        /* MOBILE */

        @media (max-width: 520px) {
          .brand-checkout {
            padding: 17px 11px 28px;
          }

          .brand-header {
            padding: 20px;
            border-radius: 12px;
          }

          .brand-logo {
            margin-bottom: 12px;
          }

          .brand-logo :global(img) {
            max-width: 170px;
            max-height: 55px;
          }

          .brand-heading h1 {
            font-size: 29px;
          }

          .brand-heading p {
            font-size: 11px;
          }

          .header-decoration {
            display: none;
          }

          .brand-progress {
            gap: 7px;
            padding: 12px 6px;
          }

          .progress-item {
            gap: 5px;
            font-size: 8px;
          }

          .progress-item > span {
            width: 23px;
            height: 23px;
            font-size: 8px;
          }

          .progress-line {
            width: 13px;
          }

          .brand-form-card,
          .brand-summary {
            padding: 17px;
            border-radius: 12px;
          }

          .card-heading h2 {
            font-size: 15px;
          }

          .checkout-choice {
            gap: 8px;
          }

          .choice-card {
            min-height: 145px;
            padding: 11px;
          }

          .choice-card > strong {
            font-size: 11px;
          }

          .choice-card > small {
            font-size: 9px;
          }

          .payment-choice-grid {
            gap: 8px;
          }

          .payment-choice-card {
            min-height: 160px;
            padding: 11px;
          }

          .payment-choice-card > strong {
            font-size: 11px;
          }

          .payment-choice-card > small {
            font-size: 9px;
          }

          .form-grid {
            grid-template-columns: minmax(0, 1fr);
            gap: 15px;
          }

          .brand-field-full {
            grid-column: auto;
          }

          .brand-field label {
            font-size: 12px !important;
            margin-bottom: 7px !important;
          }

          .brand-field input {
            height: 47px !important;
            font-size: 16px !important;
          }

          .form-section {
            padding-top: 19px;
          }

          .form-section-heading {
            margin-bottom: 17px;
          }

          .order-information {
            padding: 13px;
          }

          .submit-order {
            min-height: 50px;
            font-size: 12px;
          }

          .summary-heading h2 {
            font-size: 16px;
          }

          .total-price {
            font-size: 22px;
          }
        }

        @media (max-width: 350px) {
          .checkout-choice,
          .payment-choice-grid {
            grid-template-columns: 1fr;
          }

          .choice-card,
          .payment-choice-card {
            min-height: 125px;
          }

          .progress-item {
            font-size: 7px;
          }

          .progress-line {
            width: 7px;
          }
        }
      `}</style>
    </>
  );
};

export default Checkout;
