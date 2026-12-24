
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

const styles = {
  page: {
    minHeight: "100vh",
    background: "#f4f7fb",
    padding: "48px 16px 70px",
    color: "#172b4d",
  },
  container: {
    maxWidth: "1180px",
    margin: "0 auto",
  },
  header: {
    marginBottom: "30px",
  },
  eyebrow: {
    color: "#078b87",
    fontSize: "12px",
    fontWeight: 800,
    letterSpacing: "1.8px",
    textTransform: "uppercase",
    marginBottom: "9px",
  },
  title: {
    color: "#102a43",
    fontSize: "clamp(27px, 4vw, 36px)",
    fontWeight: 800,
    letterSpacing: "-1px",
    margin: "0 0 9px",
  },
  subtitle: {
    color: "#718096",
    fontSize: "15px",
    lineHeight: 1.7,
    margin: 0,
  },
  layout: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1.55fr) minmax(310px, 0.85fr)",
    gap: "25px",
    alignItems: "start",
  },
  card: {
    background: "#ffffff",
    border: "1px solid #e6edf3",
    borderRadius: "18px",
    padding: "28px",
    boxShadow: "0 8px 30px rgba(16,42,67,0.045)",
    minWidth: 0,
  },
  sectionTitle: {
    color: "#183b56",
    fontSize: "17px",
    fontWeight: 800,
    margin: "0 0 6px",
  },
  sectionDescription: {
    color: "#8493a5",
    fontSize: "13px",
    margin: "0 0 22px",
    lineHeight: 1.6,
  },
  optionGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
    gap: "13px",
    marginBottom: "26px",
  },
  option: {
    textAlign: "left",
    width: "100%",
    minHeight: "112px",
    padding: "17px",
    borderRadius: "13px",
    cursor: "pointer",
    transition: "all 0.2s ease",
    fontFamily: "inherit",
  },
  optionTitle: {
    display: "block",
    fontSize: "14px",
    fontWeight: 800,
    marginBottom: "7px",
  },
  optionDescription: {
    display: "block",
    fontSize: "12px",
    lineHeight: 1.6,
  },
  divider: {
    height: "1px",
    background: "#edf1f5",
    border: 0,
    margin: "24px 0",
  },
  fieldGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
    gap: "16px",
  },
  field: {
    marginBottom: "17px",
    minWidth: 0,
  },
  label: {
    display: "block",
    color: "#34495e",
    fontSize: "12px",
    fontWeight: 750,
    marginBottom: "8px",
  },
  input: {
    width: "100%",
    height: "47px",
    border: "1px solid #dce5ed",
    borderRadius: "9px",
    padding: "0 13px",
    color: "#243b53",
    background: "#ffffff",
    outline: "none",
    fontSize: "13px",
    boxSizing: "border-box",
    transition: "border 0.2s ease",
    fontFamily: "inherit",
  },
  fullWidth: {
    gridColumn: "1 / -1",
  },
  info: {
    background: "#eff8fb",
    border: "1px solid #d9edf3",
    borderRadius: "11px",
    padding: "15px",
    color: "#426477",
    fontSize: "12px",
    lineHeight: 1.7,
    marginTop: "10px",
    marginBottom: "19px",
  },
  submit: {
    width: "100%",
    minHeight: "51px",
    border: 0,
    borderRadius: "10px",
    background: "#087f83",
    color: "#ffffff",
    fontSize: "14px",
    fontWeight: 800,
    cursor: "pointer",
    boxShadow: "0 6px 16px rgba(8,127,131,0.18)",
    transition: "all 0.2s ease",
  },
  summaryCard: {
    position: "sticky",
    top: "22px",
  },
  summaryHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: "22px",
    gap: "10px",
  },
  itemCount: {
    background: "#eaf6f5",
    color: "#087f83",
    fontSize: "11px",
    fontWeight: 800,
    padding: "6px 10px",
    borderRadius: "20px",
    whiteSpace: "nowrap",
  },
  productList: {
    display: "flex",
    flexDirection: "column",
    gap: "16px",
  },
  product: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    minWidth: 0,
  },
  productImage: {
    width: "62px",
    height: "62px",
    borderRadius: "10px",
    background: "#f4f7fa",
    border: "1px solid #edf1f5",
    overflow: "hidden",
    flexShrink: 0,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
  },
  productDetails: {
    flex: 1,
    minWidth: 0,
  },
  productName: {
    color: "#243b53",
    fontSize: "13px",
    fontWeight: 750,
    margin: "0 0 5px",
    lineHeight: 1.5,
    overflowWrap: "anywhere",
  },
  productMeta: {
    color: "#8795a5",
    fontSize: "11px",
    margin: 0,
    lineHeight: 1.6,
  },
  productPrice: {
    color: "#183b56",
    fontSize: "13px",
    fontWeight: 800,
    whiteSpace: "nowrap",
  },
  priceRow: {
    display: "flex",
    justifyContent: "space-between",
    gap: "12px",
    marginBottom: "14px",
    color: "#718096",
    fontSize: "13px",
  },
  totalRow: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: "12px",
    paddingTop: "19px",
    marginTop: "5px",
    borderTop: "1px solid #e9eef3",
  },
  totalLabel: {
    color: "#183b56",
    fontSize: "15px",
    fontWeight: 800,
  },
  totalValue: {
    color: "#087f83",
    fontSize: "24px",
    fontWeight: 850,
    letterSpacing: "-0.7px",
  },
  coupon: {
    display: "flex",
    gap: "8px",
    marginTop: "23px",
  },
  couponInput: {
    flex: 1,
    minWidth: 0,
    height: "44px",
    border: "1px solid #dce5ed",
    borderRadius: "8px",
    padding: "0 11px",
    outline: "none",
    fontSize: "12px",
    color: "#243b53",
  },
  couponButton: {
    border: 0,
    borderRadius: "8px",
    padding: "0 14px",
    background: "#183b56",
    color: "#fff",
    fontSize: "12px",
    fontWeight: 750,
    cursor: "pointer",
    whiteSpace: "nowrap",
  },
  secureNote: {
    display: "flex",
    alignItems: "center",
    gap: "9px",
    background: "#f7fafc",
    borderRadius: "9px",
    padding: "12px",
    marginTop: "20px",
    color: "#75869a",
    fontSize: "11px",
    lineHeight: 1.6,
  },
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

  const openMembershipCheckout = () => {
    router.push("/signin?callbackUrl=%2Fcheckout");
  };

  const selectedOption = (mode) => ({
    ...styles.option,
    border:
      checkoutMode === mode
        ? "2px solid #078b87"
        : "1px solid #e1e9ef",
    background:
      checkoutMode === mode ? "#f0faf9" : "#ffffff",
    color: "#183b56",
    boxShadow:
      checkoutMode === mode
        ? "0 5px 16px rgba(8,127,131,0.08)"
        : "none",
  });

  const renderField = (
    label,
    name,
    placeholder,
    type = "text",
    fullWidth = false
  ) => (
    <div
      style={{
        ...styles.field,
        ...(fullWidth ? styles.fullWidth : {}),
      }}
    >
      <label style={styles.label}>
        {label} *
      </label>

      <input
        style={styles.input}
        type={type}
        name={name}
        value={customer[name]}
        onChange={handleChange}
        placeholder={placeholder}
        required
        onFocus={(e) => {
          e.currentTarget.style.borderColor = "#078b87";
          e.currentTarget.style.boxShadow =
            "0 0 0 3px rgba(8,139,135,0.08)";
        }}
        onBlur={(e) => {
          e.currentTarget.style.borderColor = "#dce5ed";
          e.currentTarget.style.boxShadow = "none";
        }}
      />
    </div>
  );

  return (
    <>
      <HeadData title="Checkout" />

      <main style={styles.page}>
        <div style={styles.container}>
          <header style={styles.header}>
            <div style={styles.eyebrow}>
              BRISBANE SURGICAL SUPPLIES
            </div>

            <h1 style={styles.title}>
              Complete Your Order
            </h1>

            <p style={styles.subtitle}>
              Provide your details and review your order before submitting.
            </p>
          </header>

          <div style={styles.layout}>
            {/* LEFT: CUSTOMER DETAILS */}
            <section style={styles.card}>
              <h2 style={styles.sectionTitle}>
                Customer Details
              </h2>

              <p style={styles.sectionDescription}>
                Choose your preferred checkout method.
              </p>

              {status !== "authenticated" && (
                <div style={styles.optionGrid}>
                  <button
                    type="button"
                    style={selectedOption("guest")}
                    onClick={() => setCheckoutMode("guest")}
                  >
                    <span style={styles.optionTitle}>
                      {checkoutMode === "guest" ? "✓ " : ""}
                      Continue as Guest
                    </span>

                    <span style={styles.optionDescription}>
                      Place your order without creating an account.
                    </span>
                  </button>

                  <button
                    type="button"
                    style={{
                      ...styles.option,
                      border: "1px solid #dce5ed",
                      background: "#fff",
                      color: "#183b56",
                    }}
                    onClick={openMembershipCheckout}
                  >
                    <span style={styles.optionTitle}>
                      Membership Checkout
                    </span>

                    <span style={styles.optionDescription}>
                      Sign in or create an account to manage your orders.
                    </span>
                  </button>
                </div>
              )}

              {status === "authenticated" && (
                <div style={styles.info}>
                  <strong>Membership Checkout</strong>
                  <br />
                  You are signed in as {session?.user?.email}.
                  Your order will be associated with your account.
                </div>
              )}

              {checkoutMode === "guest" &&
                status !== "authenticated" && (
                  <div style={styles.info}>
                    Guest checkout selected. You can submit your order
                    without creating a membership account.
                  </div>
                )}

              {(checkoutMode === "guest" ||
                (checkoutMode === "member" &&
                  status === "authenticated")) && (
                <form onSubmit={submitOrder}>
                  <hr style={styles.divider} />

                  <h3 style={styles.sectionTitle}>
                    Contact Information
                  </h3>

                  <p style={styles.sectionDescription}>
                    Enter the details our team can use to contact you.
                  </p>

                  <div style={styles.fieldGrid}>
                    {renderField(
                      "Full Name",
                      "fullName",
                      "Your full name",
                      "text",
                      true
                    )}

                    {renderField(
                      "Email Address",
                      "email",
                      "you@example.com",
                      "email"
                    )}

                    {renderField(
                      "Phone Number",
                      "phone",
                      "Your contact number",
                      "tel"
                    )}
                  </div>

                  <hr style={styles.divider} />

                  <h3 style={styles.sectionTitle}>
                    Delivery Address
                  </h3>

                  <p style={styles.sectionDescription}>
                    Where should we arrange delivery for your order?
                  </p>

                  <div style={styles.fieldGrid}>
                    {renderField(
                      "Street Address",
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

                  <div style={styles.info}>
                    <strong>Order request information</strong>
                    <br />
                    This is an order request, not an online payment.
                    Our team will contact you to confirm availability,
                    delivery and purchase details.
                  </div>

                  <button
                    type="submit"
                    disabled={loading || status === "loading"}
                    style={{
                      ...styles.submit,
                      opacity: loading ? 0.7 : 1,
                      cursor: loading ? "not-allowed" : "pointer",
                    }}
                    onMouseEnter={(e) => {
                      if (!loading) {
                        e.currentTarget.style.background = "#06696d";
                      }
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.background = "#087f83";
                    }}
                  >
                    {loading
                      ? "Submitting Your Order..."
                      : "Submit Order Request"}
                  </button>
                </form>
              )}
            </section>

            {/* RIGHT: ORDER SUMMARY */}
            <aside style={{ ...styles.card, ...styles.summaryCard }}>
              <div style={styles.summaryHeader}>
                <div>
                  <h2 style={styles.sectionTitle}>
                    Order Summary
                  </h2>

                  <p style={{ ...styles.sectionDescription, margin: "5px 0 0" }}>
                    Review your selected products.
                  </p>
                </div>

                <span style={styles.itemCount}>
                  {(cartData.items || []).length} ITEMS
                </span>
              </div>

              <div style={styles.productList}>
                {(cartData.items || []).map((item, index) => (
                  <div
                    key={item.uid || item._id || index}
                    style={styles.product}
                  >
                    <div style={styles.productImage}>
                      <ImageLoader
                        src={item.image?.[0]?.url}
                        height={58}
                        width={58}
                        alt={item.name}
                      />
                    </div>

                    <div style={styles.productDetails}>
                      <p style={styles.productName}>
                        {item.name}
                      </p>

                      <p style={styles.productMeta}>
                        {item.color?.name
                          ? `Color: ${item.color.name} · `
                          : ""}
                        Qty: {item.qty}
                      </p>

                      {item.attribute?.name && (
                        <p style={styles.productMeta}>
                          {item.attribute.for}: {item.attribute.name}
                        </p>
                      )}
                    </div>

                    <div style={styles.productPrice}>
                      {currencySymbol}
                      {decimalBalance(item.qty * item.price)}
                    </div>
                  </div>
                ))}
              </div>

              <hr style={styles.divider} />

              <div style={styles.priceRow}>
                <span>Subtotal</span>
                <span>
                  {currencySymbol}{getTotalPrice}
                </span>
              </div>

              <div style={styles.priceRow}>
                <span>Tax</span>
                <span>
                  {currencySymbol}{getTotalTax}
                </span>
              </div>

              <div style={styles.priceRow}>
                <span>VAT</span>
                <span>
                  {currencySymbol}{getTotalVat}
                </span>
              </div>

              <div style={styles.priceRow}>
                <span>Discount</span>
                <span style={{ color: "#078b87" }}>
                  -{currencySymbol}{decimalBalance(discountPrice)}
                </span>
              </div>

              <div style={styles.priceRow}>
                <span>Delivery</span>
                <span>{currencySymbol}0</span>
              </div>

              <div style={styles.totalRow}>
                <span style={styles.totalLabel}>
                  Total Amount
                </span>

                <span style={styles.totalValue}>
                  {currencySymbol}{finalPrice}
                </span>
              </div>

              {/* COUPON */}
              <div style={styles.coupon}>
                <input
                  type="text"
                  value={couponCode}
                  onChange={(e) => setCouponCode(e.target.value)}
                  placeholder="Enter promo code"
                  style={styles.couponInput}
                />

                <button
                  type="button"
                  onClick={checkCoupon}
                  style={styles.couponButton}
                >
                  Apply
                </button>
              </div>

              <div style={styles.secureNote}>
                <span style={{ fontSize: "19px" }}>✓</span>
                <span>
                  Your order details are submitted securely.
                  Our team will contact you to confirm your request.
                </span>
              </div>
            </aside>
          </div>

          <div
            style={{
              textAlign: "center",
              color: "#96a3b2",
              fontSize: "11px",
              marginTop: "25px",
            }}
          >
            © {new Date().getFullYear()} Brisbane Surgical Supplies
          </div>
        </div>
      </main>

      {/* RESPONSIVE INLINE STYLES */}
      <style jsx>{`
        @media (max-width: 850px) {
          main > div > div:nth-of-type(1) {
            grid-template-columns: 1fr !important;
          }

          aside {
            position: static !important;
          }
        }

        @media (max-width: 520px) {
          main {
            padding: 28px 12px 45px !important;
          }

          section,
          aside {
            padding: 19px !important;
            border-radius: 13px !important;
          }

          input {
            font-size: 16px !important;
          }
        }
      `}</style>
    </>
  );
};

export default Checkout;
