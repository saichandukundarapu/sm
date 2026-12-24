
import { signIn, useSession } from "next-auth/react";
import { useRouter } from "next/router";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import HeadData from "~/components/Head";
import { formField } from "~/lib/clientFunctions";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  Instagram,
  Twitter,
  Youtube,
  Pinterest,
} from "@styled-icons/bootstrap";

const LoadingButton = dynamic(() => import("~/components/Ui/Button"));

export default function SignIn({ popup, hidePopup }) {
  const [state, setState] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const router = useRouter();
  const { data: session, status: sessionStatus } = useSession();
  const { t } = useTranslation();

  const settings = useSelector((state) => state.settings);
  const cartData = useSelector((state) => state.cart);

  const hasRedirected = useRef(false);

  const settingsData = settings?.settingsData || {};
  const loginSettings = settingsData.login || {};
  const social = settingsData.social || {};

  const google = loginSettings.google === true;
  const logo = settingsData.logo?.[0]?.url;

  // Check whether the customer has selected products.
  const cartItems = cartData?.items || [];
  const hasCartItems = cartItems.length > 0;

  // Validate callback URL to prevent external redirects.
  const getCallbackUrl = () => {
    const callbackUrl = router.query.callbackUrl;

    if (
      typeof callbackUrl === "string" &&
      callbackUrl.startsWith("/") &&
      !callbackUrl.startsWith("//")
    ) {
      return callbackUrl;
    }

    return "/";
  };

  // Decide where the customer should go after login.
  const getRedirectUrl = (user) => {
    // Highest priority: products already selected.
    if (hasCartItems) {
      return "/checkout";
    }

    // Admin users go to the dashboard.
    if (user?.a) {
      return "/dashboard";
    }

    // Otherwise use the requested callback URL.
    return getCallbackUrl();
  };

  const errors = {
    Signin: "Try signing with a different account.",
    OAuthSignin: "Try signing with a different account.",
    OAuthCallback: "Try signing with a different account.",
    OAuthCreateAccount: "Try signing with a different account.",
    EmailCreateAccount: "Try signing with a different account.",
    Callback: "Try signing with a different account.",
    OAuthAccountNotLinked:
      "To confirm your identity, sign in with the same account you used originally.",
    EmailSignin: "Check your email address.",
    CredentialsSignin:
      "Sign in failed. Check the details you provided are correct.",
    default: "Unable to sign in.",
  };

  // Credentials login.
  async function signinProcess(e) {
    e.preventDefault();

    if (state === "loading") return;

    setState("loading");

    try {
      const { username, password } = formField(e.target.elements);

      const res = await signIn("credentials", {
        redirect: false,
        username,
        password,
        callbackUrl: getCallbackUrl(),
      });

      if (!res?.ok) {
        toast.error(errors[res?.error] || errors.default);
        setState("");
        return;
      }

      toast.success("Login successful!");

      if (popup) {
        hidePopup?.();
        setState("");
        return;
      }

      hasRedirected.current = true;

      // Cart products take priority over the normal callback.
      const destination = getRedirectUrl(
        res.user || session?.user
      );

      await router.push(destination);
    } catch (err) {
      toast.error(err?.message || "Something went wrong. Please try again.");
    }

    setState("");
  }

  // Automatically redirect already authenticated customers.
  useEffect(() => {
    if (
      popup ||
      sessionStatus !== "authenticated" ||
      !session ||
      !router.isReady ||
      hasRedirected.current
    ) {
      return;
    }

    hasRedirected.current = true;

    const destination = getRedirectUrl(session.user);
    router.replace(destination);
  }, [
    session,
    sessionStatus,
    popup,
    router.isReady,
    router.query.callbackUrl,
    hasCartItems,
  ]);

  // Preserve the checkout destination when moving to registration.
  const signupUrl = hasCartItems
    ? "/signup?callbackUrl=%2Fcheckout"
    : router.query.callbackUrl
      ? `/signup?callbackUrl=${encodeURIComponent(getCallbackUrl())}`
      : "/signup";

  return (
    <>
      <HeadData title="Sign in | Brisbane Surgical Supplies" />

      <div className="signin-page">
        <div className="signin-wrapper">

          {/* LEFT BRAND PANEL */}
          <div className="brand-panel">
            <div className="brand-content">

              <div className="brand-logo">
                {logo ? (
                  <img
                    src={logo}
                    alt="Brisbane Surgical Supplies"
                  />
                ) : (
                  <div className="brand-fallback">
                    BRISBANE
                    <span>SURGICAL SUPPLIES</span>
                  </div>
                )}
              </div>

              <div className="brand-message">
                <span className="brand-tagline">
                  YOUR TRUSTED MEDICAL SUPPLIES PARTNER
                </span>

                <h2>
                  Quality Healthcare
                  <br />
                  <span>Starts Here.</span>
                </h2>

                <p>
                  Discover reliable surgical and medical supplies
                  with a seamless shopping experience from
                  Brisbane Surgical Supplies.
                </p>
              </div>

              <div className="brand-features">
                <div className="feature-item">
                  <span className="feature-check">✓</span>
                  Quality Medical Products
                </div>

                <div className="feature-item">
                  <span className="feature-check">✓</span>
                  Secure Online Shopping
                </div>

                <div className="feature-item">
                  <span className="feature-check">✓</span>
                  Trusted Customer Support
                </div>
              </div>

              <div className="brand-social">
                {social.instagram && (
                  <a
                    href={social.instagram}
                    target="_blank"
                    rel="noreferrer"
                    aria-label="Instagram"
                  >
                    <Instagram size={20} />
                  </a>
                )}

                {social.twitter && (
                  <a
                    href={social.twitter}
                    target="_blank"
                    rel="noreferrer"
                    aria-label="Twitter"
                  >
                    <Twitter size={20} />
                  </a>
                )}

                {social.youtube && (
                  <a
                    href={social.youtube}
                    target="_blank"
                    rel="noreferrer"
                    aria-label="Youtube"
                  >
                    <Youtube size={20} />
                  </a>
                )}

                {social.pinterest && (
                  <a
                    href={social.pinterest}
                    target="_blank"
                    rel="noreferrer"
                    aria-label="Pinterest"
                  >
                    <Pinterest size={20} />
                  </a>
                )}
              </div>
            </div>
          </div>

          {/* RIGHT SIGN-IN PANEL */}
          <div className="form-panel">
            <div className="form-inner">

              <div className="mobile-logo">
                {logo && (
                  <img
                    src={logo}
                    alt="Brisbane Surgical Supplies"
                  />
                )}
              </div>

              <div className="form-heading">
                <span className="welcome-label">
                  WELCOME BACK
                </span>

                <h1>Sign in to your account</h1>

                <p>
                  Access your account to continue shopping
                  with Brisbane Surgical Supplies.
                </p>
              </div>

              {hasCartItems && (
                <div className="cart-notice">
                  <span className="cart-notice-icon">🛒</span>
                  <div>
                    <strong>Your products are waiting!</strong>
                    <p>
                      Sign in to continue to checkout with{" "}
                      {cartItems.length} selected{" "}
                      {cartItems.length === 1 ? "product" : "products"}.
                    </p>
                  </div>
                </div>
              )}

              <form
                className="signin-form"
                onSubmit={signinProcess}
              >
                <div className="input-group">
                  <label htmlFor="signin-email">
                    Email Address
                  </label>

                  <input
                    id="signin-email"
                    type="email"
                    name="username"
                    placeholder="Enter your email address"
                    autoComplete="email"
                    required
                  />
                </div>

                <div className="input-group">
                  <label htmlFor="signin-password">
                    Password
                  </label>

                  <div className="password-wrapper">
                    <input
                      id="signin-password"
                      type={showPassword ? "text" : "password"}
                      name="password"
                      placeholder="Enter your password"
                      autoComplete="current-password"
                      required
                    />

                    <button
                      type="button"
                      className="password-toggle"
                      onClick={() => setShowPassword(!showPassword)}
                    >
                      {showPassword ? "Hide" : "Show"}
                    </button>
                  </div>
                </div>

                <div className="form-options">
                  <Link href="/reset">
                    Forgot password?
                  </Link>
                </div>

                <div className="submit-button">
                  <LoadingButton
                    text={t("signin")}
                    type="submit"
                    state={state}
                  />
                </div>
              </form>

              {google && (
                <>
                  <div className="separator">
                    <span>OR CONTINUE WITH</span>
                  </div>

                  <button
                    type="button"
                    className="google-button"
                    onClick={() =>
                      signIn("google", {
                        callbackUrl: hasCartItems
                          ? "/checkout"
                          : getCallbackUrl(),
                      })
                    }
                  >
                    <svg
                      width="19"
                      height="19"
                      viewBox="0 0 48 48"
                      aria-hidden="true"
                    >
                      <path
                        fill="#FFC107"
                        d="M43.6 24.5c0-1.4-.1-2.8-.4-4.1H24v7.8h11a9.4 9.4 0 0 1-4.1 6.2v5.1h6.7c3.9-3.6 6-8.8 6-15z"
                      />
                      <path
                        fill="#34A853"
                        d="M24 44c5.5 0 10.1-1.8 13.5-4.9l-6.7-5.1c-1.8 1.2-4 1.9-6.8 1.9-5.2 0-9.6-3.5-11.2-8.2H5.9v5.3A20 20 0 0 0 24 44z"
                      />
                      <path
                        fill="#4A90E2"
                        d="M12.8 27.7a12 12 0 0 1 0-7.4V15H5.9a20 20 0 0 0 0 17.9z"
                      />
                      <path
                        fill="#EA4335"
                        d="M24 12.1c3 0 5.7 1 7.8 3.1l5.9-5.9C34.1 6 29.5 4 24 4A20 20 0 0 0 5.9 15l6.9 5.3c1.6-4.7 6-8.2 11.2-8.2z"
                      />
                    </svg>

                    Continue with Google
                  </button>
                </>
              )}

              <div className="signup-prompt">
                Don&apos;t have an account?
                <Link href={signupUrl}>
                  Create an account
                </Link>
              </div>

              <div className="secure-note">
                <span>🔒</span>
                Your account information is protected.
              </div>

            </div>
          </div>
        </div>
      </div>

      <style jsx>{`
        .signin-page {
          min-height: 100vh;
          padding: 45px 20px;
          display: flex;
          align-items: center;
          justify-content: center;
          background: #f4f8f8;
          font-family: inherit;
        }

        .signin-wrapper {
          width: 100%;
          max-width: 1120px;
          min-height: 680px;
          display: grid;
          grid-template-columns: 1fr 1fr;
          background: #ffffff;
          border-radius: 22px;
          overflow: hidden;
          box-shadow: 0 18px 65px rgba(0, 75, 75, 0.10);
        }

        .brand-panel {
          background: linear-gradient(145deg, #078f8c 0%, #056d6b 100%);
          color: #ffffff;
          padding: 55px 48px;
          display: flex;
          align-items: center;
          position: relative;
          overflow: hidden;
        }

        .brand-panel::before {
          content: "";
          position: absolute;
          width: 360px;
          height: 360px;
          border: 1px solid rgba(255,255,255,0.10);
          border-radius: 50%;
          right: -170px;
          top: -100px;
        }

        .brand-panel::after {
          content: "";
          position: absolute;
          width: 260px;
          height: 260px;
          border: 1px solid rgba(255,255,255,0.10);
          border-radius: 50%;
          right: -100px;
          bottom: -130px;
        }

        .brand-content {
          position: relative;
          z-index: 1;
          width: 100%;
        }

        .brand-logo {
          display: inline-flex;
          padding: 13px 18px;
          background: #ffffff;
          border-radius: 12px;
          margin-bottom: 65px;
          align-items: center;
          justify-content: center;
          min-height: 75px;
        }

        .brand-logo img {
          max-width: 230px;
          max-height: 65px;
          width: auto;
          height: auto;
          object-fit: contain;
        }

        .brand-fallback {
          color: #078f8c;
          font-size: 23px;
          font-weight: 800;
          line-height: 1.1;
          text-align: center;
        }

        .brand-fallback span {
          display: block;
          font-size: 11px;
          letter-spacing: 2px;
        }

        .brand-tagline {
          color: #ffd18a;
          font-size: 11px;
          font-weight: 800;
          letter-spacing: 2px;
        }

        .brand-message h2 {
          font-size: 39px;
          line-height: 1.2;
          font-weight: 800;
          margin: 17px 0;
          color: #ffffff;
        }

        .brand-message h2 span {
          color: #ffb84d;
        }

        .brand-message p {
          color: rgba(255,255,255,0.85);
          font-size: 15px;
          line-height: 1.9;
          max-width: 390px;
          margin: 0;
        }

        .brand-features {
          display: grid;
          gap: 17px;
          margin-top: 38px;
        }

        .feature-item {
          display: flex;
          align-items: center;
          gap: 12px;
          font-size: 14px;
          color: #ffffff;
        }

        .feature-check {
          width: 22px;
          height: 22px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          background: #f39a16;
          color: #ffffff;
          border-radius: 50%;
          font-size: 13px;
          font-weight: 800;
        }

        .brand-social {
          display: flex;
          gap: 12px;
          margin-top: 45px;
        }

        .brand-social a {
          width: 38px;
          height: 38px;
          display: flex;
          align-items: center;
          justify-content: center;
          border-radius: 50%;
          border: 1px solid rgba(255,255,255,0.3);
          color: #ffffff;
          transition: 0.2s ease;
        }

        .brand-social a:hover {
          background: #f39a16;
          border-color: #f39a16;
          transform: translateY(-3px);
        }

        .form-panel {
          padding: 55px 65px;
          display: flex;
          justify-content: center;
          align-items: center;
          background: #ffffff;
        }

        .form-inner {
          width: 100%;
          max-width: 390px;
        }

        .mobile-logo {
          display: none;
        }

        .welcome-label {
          color: #078f8c;
          font-size: 11px;
          font-weight: 800;
          letter-spacing: 2px;
        }

        .form-heading h1 {
          color: #183b3a;
          font-size: 30px;
          font-weight: 800;
          margin: 12px 0 10px;
        }

        .form-heading p {
          color: #788b8a;
          font-size: 14px;
          line-height: 1.7;
          margin-bottom: 30px;
        }

        .cart-notice {
          display: flex;
          gap: 12px;
          align-items: flex-start;
          padding: 15px;
          margin-bottom: 23px;
          background: #fff8ed;
          border: 1px solid #f5d6a7;
          border-radius: 11px;
        }

        .cart-notice-icon {
          font-size: 21px;
        }

        .cart-notice strong {
          color: #79500e;
          font-size: 13px;
        }

        .cart-notice p {
          margin: 4px 0 0;
          color: #866b43;
          font-size: 12px;
          line-height: 1.5;
        }

        .signin-form {
          display: grid;
          gap: 19px;
        }

        .input-group label {
          display: block;
          color: #294746;
          font-size: 13px;
          font-weight: 700;
          margin-bottom: 9px;
        }

        .input-group input {
          width: 100%;
          height: 52px;
          border: 1px solid #dce7e6;
          border-radius: 9px;
          padding: 0 15px;
          color: #263f3e;
          background: #fbfdfd;
          outline: none;
          font-size: 14px;
          transition: 0.2s ease;
          box-sizing: border-box;
        }

        .input-group input:focus {
          border-color: #078f8c;
          background: #ffffff;
          box-shadow: 0 0 0 3px rgba(7,143,140,0.10);
        }

        .input-group input::placeholder {
          color: #a6b3b2;
        }

        .password-wrapper {
          position: relative;
        }

        .password-wrapper input {
          padding-right: 65px;
        }

        .password-toggle {
          position: absolute;
          right: 13px;
          top: 50%;
          transform: translateY(-50%);
          border: none;
          background: transparent;
          color: #078f8c;
          font-size: 12px;
          font-weight: 700;
          cursor: pointer;
        }

        .form-options {
          display: flex;
          justify-content: flex-end;
          margin-top: -7px;
        }

        .form-options a {
          color: #078f8c;
          font-size: 13px;
          font-weight: 600;
          text-decoration: none;
        }

        .submit-button {
          margin-top: 3px;
        }

        .submit-button :global(button) {
          width: 100%;
          min-height: 50px;
          border-radius: 9px;
          background: #078f8c;
          color: #ffffff;
          border: 1px solid #078f8c;
          font-weight: 700;
          transition: 0.2s ease;
        }

        .submit-button :global(button:hover) {
          background: #056d6b;
          border-color: #056d6b;
        }

        .separator {
          display: flex;
          align-items: center;
          gap: 14px;
          margin: 25px 0 19px;
          color: #9aabaa;
          font-size: 10px;
          font-weight: 700;
          letter-spacing: 1.3px;
        }

        .separator::before,
        .separator::after {
          content: "";
          height: 1px;
          flex: 1;
          background: #e8eeee;
        }

        .google-button {
          width: 100%;
          height: 49px;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 12px;
          border: 1px solid #dce7e6;
          border-radius: 9px;
          background: #ffffff;
          color: #314b4a;
          font-size: 14px;
          font-weight: 700;
          cursor: pointer;
          transition: 0.2s ease;
        }

        .google-button:hover {
          background: #f5fbfa;
          border-color: #078f8c;
        }

        .signup-prompt {
          margin-top: 28px;
          text-align: center;
          color: #778b89;
          font-size: 13px;
        }

        .signup-prompt a {
          margin-left: 5px;
          color: #078f8c;
          font-weight: 800;
          text-decoration: none;
        }

        .signup-prompt a:hover,
        .form-options a:hover {
          color: #f39a16;
        }

        .secure-note {
          display: flex;
          justify-content: center;
          align-items: center;
          gap: 7px;
          margin-top: 25px;
          color: #9aa9a8;
          font-size: 11px;
        }

        @media (max-width: 900px) {
          .signin-wrapper {
            max-width: 650px;
            grid-template-columns: 1fr;
          }

          .brand-panel {
            padding: 35px;
          }

          .brand-logo {
            margin-bottom: 35px;
          }

          .brand-message h2 {
            font-size: 31px;
          }

          .brand-features {
            grid-template-columns: 1fr 1fr;
          }

          .brand-social {
            margin-top: 25px;
          }

          .form-panel {
            padding: 45px 35px;
          }
        }

        @media (max-width: 520px) {
          .signin-page {
            padding: 12px;
            background: #ffffff;
          }

          .signin-wrapper {
            min-height: auto;
            border-radius: 14px;
            box-shadow: none;
          }

          .brand-panel {
            display: none;
          }

          .form-panel {
            padding: 25px 15px;
          }

          .mobile-logo {
            display: flex;
            justify-content: center;
            margin-bottom: 35px;
          }

          .mobile-logo img {
            max-width: 210px;
            max-height: 65px;
            object-fit: contain;
          }

          .form-heading h1 {
            font-size: 25px;
          }

          .brand-features {
            grid-template-columns: 1fr;
          }
        }
      `}</style>
    </>
  );
}
