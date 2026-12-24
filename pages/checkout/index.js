
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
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

  const currencySymbol =
    settings?.settingsData?.currency?.symbol || "$";

  const dispatch = useDispatch();
  const router = useRouter();
  const { t } = useTranslation();
  const { data: session, status } = useSession();

  const [customer, setCustomer] = useState(emptyAddress);
  const [couponCode, setCouponCode] = useState(
    cartData?.coupon?.code || ""
  );
  const [loading, setLoading] = useState(false);
  const [checkoutMode, setCheckoutMode] = useState("guest");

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
  }, [session, status]);

  // Restore saved cart billing information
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

  const getTotalPrice = decimalBalance(
    (cartData.items || []).reduce(
      (acc, item) => acc + item.qty * item.price,
      0
    )
  );

  const discountPrice =
    ((cartData.coupon?.discount || 0) / 100) * getTotalPrice;

  const getTotalVat = decimalBalance(
    (cartData.items || []).reduce(
      (acc, item) =>
        acc +
        checkPercentage(
          item.qty * item.price,
          item.vat || 0
        ),
      0
    )
  );

  const getTotalTax = decimalBalance(
    (cartData.items || []).reduce(
      (acc, item) =>
        acc +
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

  // Coupon functionality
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

  // Submit order
  const submitOrder = async (e) => {
    e.preventDefault();

    if (loading) return;

    if (!cartData.items || cartData.items.length === 0) {
      return toast.warning("Your cart is empty");
    }

    if (checkoutMode === "member" && status !== "authenticated") {
      return router.push("/signin?callbackUrl=%2Fcheckout");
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
        return toast.warning(message);
      }
    }

    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailPattern.test(customer.email.trim())) {
      return toast.warning("Please enter a valid email address");
    }

    const customerInfo = {
      ...customer,
      fullName: customer.fullName.trim(),
      email: customer.email.trim(),
      phone: customer.phone.trim(),
    };

    const orderData = {
      coupon: cartData.coupon || {
        code: "",
        discount: 0,
      },
      products: cartData.items,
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

      if (response?.success && response.createdOrder?._id) {
        dispatch(resetCart());

        toast.success("Your order request has been submitted!");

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
      toast.error("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  // Reusable form field
  const renderField = (
    label,
    name,
    placeholder,
    type = "text",
    fullWidth = false
  ) => (
    <div className={`premium-field ${fullWidth ? "field-full" : ""}`}>
      <label htmlFor={`checkout-${name}`}>
        {label} <span>*</span>
      </label>

      <input
        id={`checkout-${name}`}
        type={type}
        name={name}
        value={customer[name]}
        onChange={handleChange}
        placeholder={placeholder}
        required
      />
    </div>
  );

  const itemCount = (cartData.items || []).reduce(
    (total, item) => total + Number(item.qty || 0),
    0
  );

  return (
    <>
      <HeadData title="Premium Checkout | Brisbane Surgical Supplies" />

      <main className="premium-checkout">
        <div className="checkout-container">

          {/* PREMIUM HEADER */}
          <header className="checkout-header">
            <div className="header-copy">
              <div className="brand-label">
                <span className="brand-line" />
                BRISBANE SURGICAL SUPPLIES
              </div>

              <h1>
                Complete Your
                <span> Order.</span>
              </h1>

              <p>
                A seamless and secure way to request your
                professional medical and surgical supplies.
              </p>

              <div className="header-trust">
                <span>
                  <i>✓</i> Professional service
                </span>
                <span>
                  <i>✓</i> Dedicated support
                </span>
              </div>
            </div>

            <div className="header-art">
              <div className="art-glow" />

              <div className="art-orbit orbit-one" />
              <div className="art-orbit orbit-two" />

              <div className="medical-illustration">
                <svg
                  viewBox="0 0 240 240"
                  width="100%"
                  height="100%"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                  aria-label="Medical cross illustration"
                  role="img"
                >
                  <defs>
                    <linearGradient id="goldPrism" x1="30" y1="20" x2="210" y2="210">
                      <stop stopColor="#FFF0BF" />
                      <stop offset=".45" stopColor="#D5AE60" />
                      <stop offset="1" stopColor="#92713A" />
                    </linearGradient>

                    <linearGradient id="glassPrism" x1="20" y1="10" x2="200" y2="210">
                      <stop stopColor="#FFFFFF" stopOpacity=".95" />
                      <stop offset="1" stopColor="#D6B56D" stopOpacity=".3" />
                    </linearGradient>
                  </defs>

                  <circle
                    cx="120"
                    cy="120"
                    r="88"
                    stroke="url(#goldPrism)"
                    strokeWidth="1.5"
                    strokeDasharray="5 8"
                  />

                  <circle
                    cx="120"
                    cy="120"
                    r="68"
                    fill="url(#glassPrism)"
                    fillOpacity=".15"
                    stroke="#D6B56D"
                    strokeOpacity=".55"
                  />

                  <path
                    d="M100 62H140V100H178V140H140V178H100V140H62V100H100V62Z"
                    fill="url(#goldPrism)"
                    stroke="#F8E7BC"
                    strokeWidth="2"
                  />

                  <path
                    d="M120 74V166M74 120H166"
                    stroke="#FFFFFF"
                    strokeOpacity=".35"
                    strokeWidth="2"
                  />

                  <circle cx="42" cy="77" r="5" fill="#D6B56D" />
                  <circle cx="192" cy="58" r="4" fill="#B8A2DA" />
                  <circle cx="199" cy="171" r="6" fill="#A8DAD6" />
                  <circle cx="54" cy="181" r="3" fill="#D6B56D" />

                  <path
                    d="M35 121L49 121L56 106L68 139L78 120L91 120"
                    stroke="#D6B56D"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>

              <div className="art-caption">
                <span className="caption-dot" />
                PROFESSIONAL HEALTHCARE SUPPLIES
              </div>
            </div>
          </header>

          {/* PROGRESS INDICATOR */}
          <div className="checkout-progress">
            <div className="progress-step active">
              <span className="step-number">01</span>
              <span>Customer details</span>
            </div>

            <div className="progress-connector" />

            <div className="progress-step">
              <span className="step-number">02</span>
              <span>Order review</span>
            </div>

            <div className="progress-connector" />

            <div className="progress-step">
              <span className="step-number">03</span>
              <span>Confirmation</span>
            </div>
          </div>

          <div className="checkout-layout">

            {/* LEFT COLUMN */}
            <section className="checkout-main-card">

              <div className="section-heading">
                <div className="section-icon">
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
                  <p>Choose your preferred checkout experience.</p>
                </div>
              </div>

              {/* CHECKOUT OPTIONS */}
              {status !== "authenticated" && (
                <div className="checkout-options">

                  <button
                    type="button"
                    className={`checkout-option ${
                      checkoutMode === "guest" ? "selected" : ""
                    }`}
                    onClick={() => setCheckoutMode("guest")}
                  >
                    <div className="option-top">
                      <div className="option-icon guest-icon">
                        <svg viewBox="0 0 24 24" fill="none">
                          <path
                            d="M20 21V19C20 16.8 18.2 15 16 15H8C5.8 15 4 16.8 4 19V21M12 11C14.2 11 16 9.2 16 7S14.2 3 12 3 8 4.8 8 7 9.8 11 12 11Z"
                            stroke="currentColor"
                            strokeWidth="1.7"
                            strokeLinecap="round"
                          />
                        </svg>
                      </div>

                      <span className="option-radio">
                        {checkoutMode === "guest" ? "✓" : ""}
                      </span>
                    </div>

                    <strong>Guest Checkout</strong>
                    <small>
                      Quick order request without creating an account.
                    </small>

                    <span className="option-tag">QUICK & SIMPLE</span>
                  </button>

                  <button
                    type="button"
                    className="checkout-option membership-option"
                    onClick={openMembershipCheckout}
                  >
                    <div className="option-top">
                      <div className="option-icon member-icon">
                        <svg viewBox="0 0 24 24" fill="none">
                          <path
                            d="M12 3L20 7V12C20 17 16.5 20 12 22C7.5 20 4 17 4 12V7L12 3Z"
                            stroke="currentColor"
                            strokeWidth="1.7"
                            strokeLinejoin="round"
                          />
                          <path
                            d="M9 12L11 14L15 10"
                            stroke="currentColor"
                            strokeWidth="1.7"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      </div>

                      <span className="membership-badge">
                        MEMBER
                      </span>
                    </div>

                    <strong>Membership Checkout</strong>
                    <small>
                      Sign in or register to manage your orders.
                    </small>

                    <span className="option-tag gold-tag">
                      PERSONAL ACCOUNT
                    </span>
                  </button>
                </div>
              )}

              {status === "authenticated" && (
                <div className="member-welcome">
                  <div className="welcome-icon">✓</div>

                  <div>
                    <strong>Welcome back!</strong>
                    <p>
                      Signed in as {session?.user?.email}
                    </p>
                  </div>

                  <span className="member-label">MEMBER</span>
                </div>
              )}

              {checkoutMode === "guest" &&
                status !== "authenticated" && (
                  <div className="checkout-notice">
                    <span className="notice-icon">i</span>
                    You can submit your order without creating an account.
                  </div>
                )}

              {/* FORM */}
              {(checkoutMode === "guest" ||
                (checkoutMode === "member" &&
                  status === "authenticated")) && (
                <form onSubmit={submitOrder}>

                  <div className="form-section">
                    <div className="form-section-title">
                      <span>01</span>
                      Contact details
                    </div>

                    <div className="field-grid">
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

                  <div className="form-section">
                    <div className="form-section-title">
                      <span>02</span>
                      Delivery address
                    </div>

                    <div className="field-grid">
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

                  <div className="order-notice">
                    <div className="notice-shield">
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
                      <strong>Order request information</strong>
                      <p>
                        This is not an online payment. Our team will
                        contact you to confirm availability, delivery
                        and purchase details.
                      </p>
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="submit-order"
                    disabled={loading || status === "loading"}
                  >
                    <span>
                      {loading
                        ? "Submitting your order..."
                        : "Submit Order Request"}
                    </span>

                    {!loading && (
                      <svg viewBox="0 0 24 24" fill="none">
                        <path
                          d="M5 12H19M12 5L19 12L12 19"
                          stroke="currentColor"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    )}
                  </button>

                  <p className="form-footer">
                    By submitting, you are requesting our team to
                    contact you regarding this order.
                  </p>
                </form>
              )}
            </section>

            {/* RIGHT COLUMN: ORDER SUMMARY */}
            <aside className="order-summary">

              <div className="summary-header">
                <div>
                  <span className="summary-eyebrow">
                    YOUR SELECTION
                  </span>
                  <h2>Order Summary</h2>
                </div>

                <span className="item-count">
                  {itemCount} ITEMS
                </span>
              </div>

              <div className="summary-products">
                {(cartData.items || []).map((item, index) => (
                  <div
                    className="summary-product"
                    key={item.uid || item._id || index}
                  >
                    <div className="product-image">
                      <ImageLoader
                        src={item.image?.[0]?.url}
                        height={66}
                        width={66}
                        alt={item.name}
                      />
                    </div>

                    <div className="product-info">
                      <strong>{item.name}</strong>

                      <span>
                        Quantity: {item.qty}
                      </span>

                      {item.color?.name && (
                        <span>Color: {item.color.name}</span>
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

                {(cartData.items || []).length === 0 && (
                  <p className="empty-cart">
                    Your cart is currently empty.
                  </p>
                )}
              </div>

              <div className="summary-divider" />

              <div className="price-breakdown">
                <div className="price-line">
                  <span>Subtotal</span>
                  <strong>
                    {currencySymbol}{getTotalPrice}
                  </strong>
                </div>

                <div className="price-line">
                  <span>Tax</span>
                  <strong>
                    {currencySymbol}{getTotalTax}
                  </strong>
                </div>

                <div className="price-line">
                  <span>VAT</span>
                  <strong>
                    {currencySymbol}{getTotalVat}
                  </strong>
                </div>

                <div className="price-line">
                  <span>Discount</span>
                  <strong className="discount-value">
                    -{currencySymbol}{decimalBalance(discountPrice)}
                  </strong>
                </div>

                <div className="price-line">
                  <span>Delivery</span>
                  <strong>{currencySymbol}0</strong>
                </div>
              </div>

              <div className="summary-divider" />

              <div className="grand-total">
                <div>
                  <span>Total amount</span>
                  <small>Including applicable taxes</small>
                </div>

                <strong>
                  {currencySymbol}{finalPrice}
                </strong>
              </div>

              {/* COUPON */}
              <div className="coupon-section">
                <label htmlFor="checkout-coupon">
                  PROMO CODE
                </label>

                <div className="coupon-input">
                  <input
                    id="checkout-coupon"
                    type="text"
                    value={couponCode}
                    onChange={(e) =>
                      setCouponCode(e.target.value)
                    }
                    placeholder="Enter coupon code"
                  />

                  <button type="button" onClick={checkCoupon}>
                    Apply
                  </button>
                </div>
              </div>

              {/* SUMMARY FOOTER */}
              <div className="summary-footer">
                <div className="footer-shield">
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

                <p>
                  Your order details are submitted securely.
                  Our team will contact you to confirm your request.
                </p>
              </div>

              <div className="summary-brand">
                BRISBANE SURGICAL SUPPLIES
                <span>PROFESSIONAL HEALTHCARE SOLUTIONS</span>
              </div>
            </aside>
          </div>

          <footer className="checkout-bottom">
            <span>
              © {new Date().getFullYear()} Brisbane Surgical Supplies
            </span>
            <span>Professional healthcare supplies and support</span>
          </footer>
        </div>
      </main>

      <style jsx>{`
        .premium-checkout {
          --navy: #14243a;
          --navy-light: #243b56;
          --gold: #d6b56d;
          --gold-light: #f2e4c4;
          --teal: #168b89;
          --muted: #8190a2;
          --border: #e9e7e1;
          --pearl: #faf9f6;

          min-height: 100vh;
          padding: 45px 22px 35px;
          color: var(--navy);
          background:
            radial-gradient(
              ellipse at 4% 10%,
              rgba(214, 181, 109, 0.13),
              transparent 32%
            ),
            radial-gradient(
              ellipse at 95% 40%,
              rgba(134, 174, 190, 0.12),
              transparent 34%
            ),
            linear-gradient(135deg, #faf9f6 0%, #f5f6f5 50%, #f7f4ed 100%);
          font-family: inherit;
        }

        .checkout-container {
          max-width: 1200px;
          margin: 0 auto;
        }

        .checkout-header {
          display: grid;
          grid-template-columns: 1.15fr 0.85fr;
          align-items: center;
          gap: 30px;
          min-height: 270px;
          padding: 30px 44px;
          margin-bottom: 25px;
          overflow: hidden;
          position: relative;
          border: 1px solid rgba(214, 181, 109, 0.32);
          border-radius: 20px;
          background:
            linear-gradient(
              115deg,
              #ffffff 0%,
              #faf9f5 54%,
              #f2ede2 100%
            );
          box-shadow: 0 15px 45px rgba(20, 36, 58, 0.045);
        }

        .header-copy {
          position: relative;
          z-index: 2;
        }

        .brand-label {
          display: flex;
          align-items: center;
          gap: 10px;
          color: #9b7a3f;
          font-size: 10px;
          font-weight: 850;
          letter-spacing: 2.2px;
          margin-bottom: 18px;
        }

        .brand-line {
          width: 27px;
          height: 2px;
          background: var(--gold);
        }

        .header-copy h1 {
          margin: 0;
          color: var(--navy);
          font-size: clamp(32px, 4.3vw, 48px);
          font-weight: 850;
          line-height: 1.1;
          letter-spacing: -1.9px;
        }

        .header-copy h1 span {
          color: #ad8849;
        }

        .header-copy > p {
          max-width: 500px;
          margin: 15px 0 20px;
          color: #788698;
          font-size: 14px;
          line-height: 1.8;
        }

        .header-trust {
          display: flex;
          flex-wrap: wrap;
          gap: 19px;
        }

        .header-trust span {
          display: flex;
          align-items: center;
          gap: 7px;
          color: #526477;
          font-size: 11px;
          font-weight: 700;
        }

        .header-trust i {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          width: 17px;
          height: 17px;
          border-radius: 50%;
          color: #ffffff;
          background: #a98b54;
          font-size: 10px;
          font-style: normal;
        }

        .header-art {
          min-height: 220px;
          position: relative;
          display: flex;
          align-items: center;
          justify-content: center;
        }

        .art-glow {
          position: absolute;
          width: 220px;
          height: 220px;
          border-radius: 50%;
          background: conic-gradient(
            from 30deg,
            rgba(214, 181, 109, 0.22),
            rgba(180, 160, 211, 0.13),
            rgba(126, 193, 185, 0.22),
            rgba(214, 181, 109, 0.22)
          );
          filter: blur(22px);
        }

        .art-orbit {
          position: absolute;
          width: 190px;
          height: 190px;
          border: 1px solid rgba(180, 143, 75, 0.32);
          border-radius: 50%;
        }

        .orbit-one {
          transform: rotate(28deg) scaleX(1.4);
        }

        .orbit-two {
          transform: rotate(-34deg) scaleX(1.4);
          border-color: rgba(125, 161, 177, 0.4);
        }

        .medical-illustration {
          width: 210px;
          height: 210px;
          position: relative;
          z-index: 1;
          filter: drop-shadow(0 12px 16px rgba(132, 103, 49, 0.15));
        }

        .art-caption {
          position: absolute;
          bottom: 0;
          display: flex;
          align-items: center;
          gap: 8px;
          color: #967746;
          font-size: 8px;
          font-weight: 850;
          letter-spacing: 1.5px;
        }

        .caption-dot {
          width: 6px;
          height: 6px;
          border-radius: 50%;
          background: #b99b60;
        }

        .checkout-progress {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 17px;
          padding: 18px 20px;
          margin-bottom: 25px;
          border: 1px solid var(--border);
          border-radius: 13px;
          background: rgba(255, 255, 255, 0.83);
        }

        .progress-step {
          display: flex;
          align-items: center;
          gap: 9px;
          color: #a0aab5;
          font-size: 11px;
          font-weight: 700;
        }

        .step-number {
          width: 29px;
          height: 29px;
          display: flex;
          align-items: center;
          justify-content: center;
          border-radius: 50%;
          background: #f0f1f1;
          color: #8290a0;
          font-size: 10px;
          font-weight: 850;
        }

        .progress-step.active {
          color: var(--navy);
        }

        .progress-step.active .step-number {
          color: #fff;
          background: var(--navy);
          box-shadow: 0 3px 10px rgba(20, 36, 58, 0.2);
        }

        .progress-connector {
          height: 1px;
          width: 55px;
          background: #e6e6e2;
        }

        .checkout-layout {
          display: grid;
          grid-template-columns: minmax(0, 1.48fr) minmax(300px, 0.82fr);
          align-items: start;
          gap: 24px;
        }

        .checkout-main-card,
        .order-summary {
          border: 1px solid var(--border);
          border-radius: 17px;
          background: #ffffff;
          box-shadow: 0 12px 35px rgba(20, 36, 58, 0.045);
          min-width: 0;
        }

        .checkout-main-card {
          padding: 29px;
        }

        .section-heading {
          display: flex;
          align-items: center;
          gap: 13px;
          margin-bottom: 24px;
        }

        .section-icon {
          width: 44px;
          height: 44px;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
          border-radius: 12px;
          color: #9e7b3f;
          background: linear-gradient(135deg, #f8f0dc, #fffaf0);
          border: 1px solid #efe2c3;
        }

        .section-icon svg {
          width: 22px;
          height: 22px;
        }

        .section-heading h2 {
          margin: 0 0 5px;
          color: var(--navy);
          font-size: 17px;
          font-weight: 850;
        }

        .section-heading p {
          margin: 0;
          color: var(--muted);
          font-size: 11px;
        }

        .checkout-options {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 13px;
          margin-bottom: 21px;
        }

        .checkout-option {
          min-width: 0;
          min-height: 170px;
          padding: 16px;
          position: relative;
          text-align: left;
          border: 1px solid #e8e8e4;
          border-radius: 12px;
          background: #fff;
          color: var(--navy);
          cursor: pointer;
          transition: transform 0.2s ease, border-color 0.2s ease, box-shadow 0.2s ease;
          font-family: inherit;
        }

        .checkout-option:hover {
          transform: translateY(-3px);
          border-color: #c9aa6a;
          box-shadow: 0 9px 22px rgba(20, 36, 58, 0.07);
        }

        .checkout-option.selected {
          border: 1.5px solid #bd9955;
          background: linear-gradient(135deg, #fffdf8, #f9f5ea);
          box-shadow: 0 5px 18px rgba(184, 148, 82, 0.1);
        }

        .option-top {
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin-bottom: 13px;
        }

        .option-icon {
          width: 37px;
          height: 37px;
          display: flex;
          align-items: center;
          justify-content: center;
          border-radius: 10px;
        }

        .option-icon svg {
          width: 20px;
          height: 20px;
        }

        .guest-icon {
          color: #4f7388;
          background: #edf4f7;
        }

        .member-icon {
          color: #a17c3e;
          background: linear-gradient(135deg, #f8edcf, #fffaf0);
        }

        .option-radio {
          display: flex;
          align-items: center;
          justify-content: center;
          width: 19px;
          height: 19px;
          border: 1px solid #d8dce0;
          border-radius: 50%;
          color: #fff;
          background: transparent;
          font-size: 11px;
          font-weight: 900;
        }

        .selected .option-radio {
          border-color: #aa884c;
          background: #aa884c;
        }

        .checkout-option > strong {
          display: block;
          margin-bottom: 6px;
          font-size: 13px;
          font-weight: 850;
        }

        .checkout-option > small {
          display: block;
          min-height: 34px;
          color: #7f8b99;
          font-size: 10px;
          line-height: 1.6;
        }

        .option-tag {
          display: inline-block;
          margin-top: 9px;
          color: #618092;
          font-size: 8px;
          font-weight: 850;
          letter-spacing: 1px;
        }

        .gold-tag {
          color: #9b7944;
        }

        .membership-badge {
          color: #8d6a32;
          background: #f5e9ca;
          border-radius: 20px;
          padding: 5px 8px;
          font-size: 8px;
          font-weight: 850;
          letter-spacing: 0.8px;
        }

        .member-welcome {
          display: flex;
          align-items: center;
          gap: 12px;
          padding: 15px;
          margin-bottom: 23px;
          border: 1px solid #e6d5ae;
          border-radius: 11px;
          background: linear-gradient(110deg, #fffaf0, #f9f5eb);
        }

        .welcome-icon {
          width: 34px;
          height: 34px;
          display: flex;
          align-items: center;
          justify-content: center;
          border-radius: 50%;
          color: white;
          background: #aa884c;
          font-weight: 850;
        }

        .member-welcome strong {
          display: block;
          color: #66502e;
          font-size: 13px;
        }

        .member-welcome p {
          margin: 4px 0 0;
          color: #8b7959;
          font-size: 10px;
          overflow-wrap: anywhere;
        }

        .member-label {
          margin-left: auto;
          color: #9b7944;
          font-size: 8px;
          font-weight: 850;
          letter-spacing: 1px;
        }

        .checkout-notice {
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 12px 14px;
          margin-bottom: 21px;
          color: #617787;
          background: #f2f7f8;
          border: 1px solid #e2edf0;
          border-radius: 9px;
          font-size: 11px;
          line-height: 1.6;
        }

        .notice-icon {
          display: flex;
          align-items: center;
          justify-content: center;
          width: 18px;
          height: 18px;
          flex-shrink: 0;
          border-radius: 50%;
          color: #fff;
          background: #678a9d;
          font-size: 11px;
          font-weight: 850;
        }

        .form-section {
          padding: 22px 0 6px;
          border-top: 1px solid #eeeee9;
        }

        .form-section-title {
          display: flex;
          align-items: center;
          gap: 10px;
          margin-bottom: 19px;
          color: var(--navy);
          font-size: 13px;
          font-weight: 850;
        }

        .form-section-title span {
          display: flex;
          align-items: center;
          justify-content: center;
          width: 25px;
          height: 25px;
          border-radius: 7px;
          color: #997642;
          background: #f8f0df;
          font-size: 9px;
          font-weight: 850;
        }

        .field-grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 0 15px;
        }

        .premium-field {
          min-width: 0;
          margin-bottom: 17px;
        }

        .premium-field.field-full {
          grid-column: 1 / -1;
        }

        .premium-field label {
          display: block;
          margin-bottom: 7px;
          color: #435369;
          font-size: 10px;
          font-weight: 800;
        }

        .premium-field label span {
          color: #b28d4c;
        }

        .premium-field input {
          display: block;
          width: 100%;
          height: 46px;
          padding: 0 12px;
          box-sizing: border-box;
          border: 1px solid #e4e5e1;
          border-radius: 8px;
          outline: none;
          background: #fcfcfa;
          color: #253b50;
          font-family: inherit;
          font-size: 12px;
          transition: border-color 0.2s ease, box-shadow 0.2s ease, background 0.2s ease;
        }

        .premium-field input::placeholder {
          color: #aab2ba;
        }

        .premium-field input:focus {
          border-color: #b89a60;
          background: #fff;
          box-shadow: 0 0 0 3px rgba(214, 181, 109, 0.13);
        }

        .order-notice {
          display: flex;
          align-items: flex-start;
          gap: 12px;
          padding: 15px;
          margin-top: 8px;
          border: 1px solid #e9e0ce;
          border-radius: 10px;
          background: linear-gradient(110deg, #fcfaf5, #fff);
        }

        .notice-shield {
          display: flex;
          align-items: center;
          justify-content: center;
          width: 34px;
          height: 34px;
          flex-shrink: 0;
          color: #a2834c;
          background: #f7efdf;
          border-radius: 9px;
        }

        .notice-shield svg {
          width: 20px;
          height: 20px;
        }

        .order-notice strong {
          color: #5a4b34;
          font-size: 11px;
        }

        .order-notice p {
          margin: 5px 0 0;
          color: #8b8478;
          font-size: 10px;
          line-height: 1.7;
        }

        .submit-order {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 13px;
          width: 100%;
          min-height: 53px;
          margin-top: 20px;
          padding: 12px 18px;
          border: 1px solid #e4cb91;
          border-radius: 9px;
          color: #1a2b3e;
          background: linear-gradient(
            110deg,
            #d8bd7f 0%,
            #f0dfb5 45%,
            #c9a45e 100%
          );
          box-shadow: 0 7px 18px rgba(174, 139, 73, 0.17);
          font-family: inherit;
          font-size: 12px;
          font-weight: 900;
          cursor: pointer;
          transition: transform 0.2s ease, box-shadow 0.2s ease;
        }

        .submit-order:hover:not(:disabled) {
          transform: translateY(-2px);
          box-shadow: 0 10px 23px rgba(174, 139, 73, 0.25);
        }

        .submit-order:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }

        .submit-order svg {
          width: 18px;
          height: 18px;
        }

        .form-footer {
          margin: 11px 0 0;
          color: #a0a9b1;
          text-align: center;
          font-size: 9px;
          line-height: 1.6;
        }

        /* ORDER SUMMARY */

        .order-summary {
          position: sticky;
          top: 20px;
          padding: 24px;
          overflow: hidden;
          background:
            linear-gradient(155deg, #fff 0%, #fff 70%, #fbf8f0 100%);
        }

        .summary-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          margin-bottom: 22px;
        }

        .summary-eyebrow {
          color: #a2854e;
          font-size: 8px;
          font-weight: 900;
          letter-spacing: 1.7px;
        }

        .summary-header h2 {
          margin: 5px 0 0;
          color: var(--navy);
          font-size: 18px;
          font-weight: 850;
        }

        .item-count {
          padding: 7px 10px;
          border: 1px solid #eee2c8;
          border-radius: 20px;
          color: #927441;
          background: #fbf6e9;
          font-size: 8px;
          font-weight: 900;
          letter-spacing: 0.7px;
          white-space: nowrap;
        }

        .summary-products {
          display: flex;
          flex-direction: column;
          gap: 17px;
        }

        .summary-product {
          display: flex;
          align-items: center;
          gap: 11px;
          min-width: 0;
        }

        .product-image {
          width: 60px;
          height: 60px;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
          overflow: hidden;
          border: 1px solid #eeece6;
          border-radius: 9px;
          background: #f8f8f6;
        }

        .product-image :global(img) {
          max-width: 100%;
          max-height: 100%;
          object-fit: contain;
        }

        .product-info {
          display: flex;
          flex: 1;
          flex-direction: column;
          gap: 4px;
          min-width: 0;
        }

        .product-info strong {
          color: #304357;
          font-size: 11px;
          font-weight: 800;
          line-height: 1.5;
          overflow-wrap: anywhere;
        }

        .product-info span {
          color: #9aa4af;
          font-size: 9px;
          line-height: 1.4;
          overflow-wrap: anywhere;
        }

        .product-price {
          color: #35495e;
          font-size: 11px;
          font-weight: 850;
          white-space: nowrap;
        }

        .empty-cart {
          padding: 20px 0;
          color: #8996a3;
          font-size: 12px;
          text-align: center;
        }

        .summary-divider {
          height: 1px;
          margin: 21px 0;
          background: linear-gradient(
            90deg,
            transparent,
            #e9e2d3 15%,
            #e9e2d3 85%,
            transparent
          );
        }

        .price-breakdown {
          display: flex;
          flex-direction: column;
          gap: 14px;
        }

        .price-line {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          color: #83909d;
          font-size: 11px;
        }

        .price-line strong {
          color: #35485b;
          font-size: 11px;
          font-weight: 800;
          white-space: nowrap;
        }

        .price-line .discount-value {
          color: #168b78;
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

        .grand-total > div > span {
          color: var(--navy);
          font-size: 13px;
          font-weight: 900;
        }

        .grand-total small {
          color: #9aa4af;
          font-size: 9px;
        }

        .grand-total > strong {
          color: #a17d43;
          font-size: 25px;
          font-weight: 900;
          letter-spacing: -0.8px;
          white-space: nowrap;
        }

        .coupon-section {
          margin-top: 23px;
        }

        .coupon-section > label {
          display: block;
          margin-bottom: 9px;
          color: #8995a1;
          font-size: 8px;
          font-weight: 900;
          letter-spacing: 1.5px;
        }

        .coupon-input {
          display: flex;
          gap: 7px;
          min-width: 0;
        }

        .coupon-input input {
          width: 100%;
          min-width: 0;
          height: 42px;
          padding: 0 10px;
          border: 1px solid #e5e5df;
          border-radius: 7px;
          outline: none;
          background: #fcfcfa;
          color: var(--navy);
          font-size: 11px;
        }

        .coupon-input input:focus {
          border-color: #bd9a5a;
          box-shadow: 0 0 0 3px rgba(214, 181, 109, 0.12);
        }

        .coupon-input button {
          min-width: 69px;
          padding: 0 12px;
          border: 0;
          border-radius: 7px;
          color: #fff;
          background: var(--navy);
          font-size: 10px;
          font-weight: 800;
          cursor: pointer;
          transition: background 0.2s ease;
        }

        .coupon-input button:hover {
          background: #304d6d;
        }

        .summary-footer {
          display: flex;
          align-items: flex-start;
          gap: 10px;
          margin-top: 22px;
          padding: 13px;
          border: 1px solid #eee9dc;
          border-radius: 9px;
          background: #fbfaf6;
        }

        .footer-shield {
          display: flex;
          align-items: center;
          justify-content: center;
          width: 27px;
          height: 27px;
          flex-shrink: 0;
          color: #a0834c;
          background: #f4ead4;
          border-radius: 7px;
        }

        .footer-shield svg {
          width: 16px;
          height: 16px;
        }

        .summary-footer p {
          margin: 0;
          color: #8b928f;
          font-size: 9px;
          line-height: 1.7;
        }

        .summary-brand {
          margin-top: 20px;
          padding-top: 16px;
          border-top: 1px solid #efeee9;
          color: #8d774e;
          text-align: center;
          font-size: 9px;
          font-weight: 900;
          letter-spacing: 1.5px;
        }

        .summary-brand span {
          display: block;
          margin-top: 5px;
          color: #aab0b5;
          font-size: 7px;
          font-weight: 700;
          letter-spacing: 1px;
        }

        .checkout-bottom {
          display: flex;
          justify-content: space-between;
          gap: 15px;
          padding: 23px 3px 0;
          color: #9ba4aa;
          font-size: 9px;
        }

        /* TABLET */

        @media (max-width: 950px) {
          .checkout-layout {
            grid-template-columns: minmax(0, 1.2fr) minmax(270px, 0.8fr);
            gap: 16px;
          }

          .checkout-main-card {
            padding: 21px;
          }

          .order-summary {
            padding: 19px;
          }

          .checkout-header {
            padding: 28px;
          }
        }

        /* TABLET / SMALL LAPTOP */

        @media (max-width: 760px) {
          .premium-checkout {
            padding: 28px 15px;
          }

          .checkout-header {
            grid-template-columns: 1fr 0.65fr;
            padding: 25px;
            min-height: 220px;
          }

          .medical-illustration {
            width: 165px;
            height: 165px;
          }

          .art-orbit {
            width: 150px;
            height: 150px;
          }

          .checkout-layout {
            grid-template-columns: 1fr;
          }

          .order-summary {
            position: static;
          }
        }

        /* MOBILE */

        @media (max-width: 520px) {
          .premium-checkout {
            padding: 17px 11px 25px;
          }

          .checkout-header {
            grid-template-columns: 1fr;
            gap: 5px;
            padding: 23px 19px 16px;
            min-height: auto;
            border-radius: 14px;
          }

          .brand-label {
            font-size: 8px;
            letter-spacing: 1.5px;
            margin-bottom: 13px;
          }

          .header-copy h1 {
            font-size: 33px;
            letter-spacing: -1.3px;
          }

          .header-copy > p {
            font-size: 12px;
            margin: 10px 0 13px;
          }

          .header-trust {
            gap: 12px;
          }

          .header-trust span {
            font-size: 9px;
          }

          .header-art {
            min-height: 145px;
          }

          .medical-illustration {
            width: 130px;
            height: 130px;
          }

          .art-orbit {
            width: 120px;
            height: 120px;
          }

          .art-caption {
            font-size: 7px;
            bottom: 0;
          }

          .checkout-progress {
            gap: 7px;
            padding: 13px 8px;
            margin-bottom: 15px;
            border-radius: 10px;
          }

          .progress-step {
            gap: 5px;
            font-size: 8px;
          }

          .step-number {
            width: 23px;
            height: 23px;
            font-size: 8px;
          }

          .progress-connector {
            width: 15px;
          }

          .checkout-main-card,
          .order-summary {
            padding: 17px;
            border-radius: 13px;
          }

          .section-heading {
            gap: 10px;
            margin-bottom: 18px;
          }

          .section-heading h2 {
            font-size: 15px;
          }

          .section-heading p {
            font-size: 10px;
          }

          .checkout-options {
            grid-template-columns: 1fr 1fr;
            gap: 8px;
          }

          .checkout-option {
            min-height: 163px;
            padding: 11px;
          }

          .checkout-option > strong {
            font-size: 11px;
          }

          .checkout-option > small {
            font-size: 9px;
          }

          .option-tag {
            font-size: 7px;
          }

          .field-grid {
            grid-template-columns: 1fr;
            gap: 0;
          }

          .premium-field.field-full {
            grid-column: auto;
          }

          .premium-field input {
            height: 46px;
            font-size: 16px;
          }

          .form-section {
            padding-top: 18px;
          }

          .form-section-title {
            font-size: 12px;
            margin-bottom: 14px;
          }

          .order-notice {
            padding: 12px;
          }

          .submit-order {
            min-height: 51px;
            font-size: 11px;
          }

          .summary-header h2 {
            font-size: 16px;
          }

          .product-image {
            width: 52px;
            height: 52px;
          }

          .product-info strong {
            font-size: 10px;
          }

          .product-price {
            font-size: 10px;
          }

          .grand-total > strong {
            font-size: 22px;
          }

          .checkout-bottom {
            flex-direction: column;
            align-items: center;
            text-align: center;
            font-size: 8px;
          }
        }

        @media (max-width: 350px) {
          .checkout-options {
            grid-template-columns: 1fr;
          }

          .checkout-option {
            min-height: 145px;
          }

          .progress-step {
            font-size: 7px;
          }

          .progress-connector {
            width: 8px;
          }

          .product-price {
            font-size: 9px;
          }
        }
      `}</style>
    </>
  );
};

export default Checkout;
