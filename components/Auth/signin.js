
import { signIn, useSession } from "next-auth/react";
import { useRouter } from "next/router";
import {
  useEffect,
  useRef,
  useState,
  useCallback,
} from "react";
import { useTranslation } from "react-i18next";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import dynamic from "next/dynamic";
import Link from "next/link";

import HeadData from "~/components/Head";
import { formField } from "~/lib/clientFunctions";
import { getStorageData } from "~/utils/useLocalStorage";

const LoadingButton = dynamic(() => import("~/components/Ui/Button"));

export default function SignIn({ popup, hidePopup }) {
  const router = useRouter();
  const { data: session, status: sessionStatus } = useSession();
  const { t } = useTranslation();

  const settings = useSelector((state) => state.settings);
  const cartData = useSelector((state) => state.cart);

  const [state, setState] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const hasRedirected = useRef(false);

  const settingsData = settings?.settingsData || {};
  const google = settingsData.login?.google === true;
  const logo = settingsData.logo?.[0]?.url;

  // Cart structure confirmed from redux/cart.slice.js.
  const cartItems = Array.isArray(cartData?.items)
    ? cartData.items
    : [];

  const hasReduxProducts = cartItems.length > 0;

  const errors = {
    Signin: "Try signing with a different account.",
    OAuthSignin: "Try signing with a different account.",
    OAuthCallback: "Try signing with a different account.",
    OAuthCreateAccount: "Try signing with a different account.",
    EmailCreateAccount: "Try signing with a different account.",
    Callback: "Try signing with a different account.",
    OAuthAccountNotLinked:
      "Please sign in using the account you originally registered with.",
    EmailSignin: "Check your email address.",
    CredentialsSignin: "Invalid email or password.",
    default: "Unable to sign in. Please try again.",
  };

  // Check Redux and encrypted local storage before redirecting.
  const getDestination = useCallback(
    async (user) => {
      const callbackUrl = router.query.callbackUrl;

      // Explicit checkout requests must be preserved.
      if (
        typeof callbackUrl === "string" &&
        callbackUrl.startsWith("/") &&
        !callbackUrl.startsWith("//") &&
        callbackUrl.startsWith("/checkout")
      ) {
        return "/checkout";
      }

      let savedCart = null;

      try {
        savedCart = await getStorageData("CART");
      } catch (error) {
        console.error("Unable to load saved cart:", error);
      }

      const savedItems = Array.isArray(savedCart?.items)
        ? savedCart.items
        : [];

      // Products in either location mean checkout.
      if (hasReduxProducts || savedItems.length > 0) {
        return "/checkout";
      }

      if (user?.a) {
        return "/dashboard";
      }

      if (
        typeof callbackUrl === "string" &&
        callbackUrl.startsWith("/") &&
        !callbackUrl.startsWith("//")
      ) {
        return callbackUrl;
      }

      return "/";
    },
    [router.query.callbackUrl, hasReduxProducts]
  );

  // Credentials sign-in.
  async function signinProcess(e) {
    e.preventDefault();

    if (state === "loading") return;

    setState("loading");

    try {
      const { username, password } = formField(e.target.elements);

      const response = await signIn("credentials", {
        redirect: false,
        username,
        password,
      });

      if (!response?.ok) {
        toast.error(errors[response?.error] || errors.default);
        return;
      }

      toast.success("Login successful!");

      if (popup) {
        hidePopup?.();
      }

      // Wait for the saved cart before deciding the destination.
      const destination = await getDestination();

      hasRedirected.current = true;

      await router.replace(destination);
    } catch (error) {
      toast.error(
        error?.message || "Unable to sign in. Please try again."
      );
    } finally {
      setState("");
    }
  }

  // Google sign-in.
  async function googleSignin() {
    if (state === "loading") return;

    try {
      setState("loading");

      const destination = await getDestination();

      await signIn("google", {
        callbackUrl: destination,
      });
    } catch (error) {
      toast.error(error?.message || "Google sign-in failed.");
      setState("");
    }
  }

  // Redirect users who are already authenticated.
  useEffect(() => {
    if (
      !router.isReady ||
      sessionStatus !== "authenticated" ||
      !session ||
      hasRedirected.current
    ) {
      return;
    }

    // authCheck loads the saved cart asynchronously.
    // Wait until its initial cart loading has completed.
    if (cartData?.loaded === false && !hasReduxProducts) {
      return;
    }

    let cancelled = false;

    async function redirectAuthenticatedUser() {
      const destination = await getDestination(session.user);

      if (cancelled || hasRedirected.current) return;

      hasRedirected.current = true;
      await router.replace(destination);
    }

    redirectAuthenticatedUser();

    return () => {
      cancelled = true;
    };
  }, [
    router,
    session,
    sessionStatus,
    cartData?.loaded,
    hasReduxProducts,
    getDestination,
  ]);

  const signupUrl = hasReduxProducts
    ? "/signup?callbackUrl=%2Fcheckout"
    : typeof router.query.callbackUrl === "string"
      ? `/signup?callbackUrl=${encodeURIComponent(
          router.query.callbackUrl
        )}`
      : "/signup";

  return (
    <>
      <HeadData title="Sign In | Brisbane Surgical Supplies" />

      <main className="signin-page">
        <div className="signin-card">

          <div className="logo-area">
            {logo ? (
              <img
                src={logo}
                alt="Brisbane Surgical Supplies"
                className="brand-logo"
              />
            ) : (
              <div className="fallback-logo">
                BRISBANE
                <span>SURGICAL SUPPLIES</span>
              </div>
            )}
          </div>

          <div className="heading">
            <div className="welcome-label">WELCOME BACK</div>

            <h1>Sign in to your account</h1>

            <p>
              Welcome back! Enter your details to access
              your Brisbane Surgical Supplies account.
            </p>
          </div>

          {hasReduxProducts && (
            <div className="cart-notice">
              <div className="cart-icon">🛒</div>

              <div>
                <strong>Your shopping cart is ready!</strong>
                <p>
                  You have {cartItems.length} selected{" "}
                  {cartItems.length === 1 ? "product" : "products"}.
                  Sign in to continue to checkout.
                </p>
              </div>
            </div>
          )}

          <form className="signin-form" onSubmit={signinProcess}>
            <div className="field">
              <label htmlFor="username">Email Address</label>

              <input
                id="username"
                type="email"
                name="username"
                placeholder="Enter your email address"
                autoComplete="email"
                required
              />
            </div>

            <div className="field">
              <label htmlFor="password">Password</label>

              <div className="password-box">
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  name="password"
                  placeholder="Enter your password"
                  autoComplete="current-password"
                  required
                />

                <button
                  type="button"
                  className="show-password"
                  onClick={() =>
                    setShowPassword((previous) => !previous)
                  }
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
            </div>

            <div className="forgot-row">
              <Link href="/reset">Forgot password?</Link>
            </div>

            <div className="login-button">
              <LoadingButton
                text={t("signin")}
                type="submit"
                state={state}
              />
            </div>
          </form>

          {google && (
            <>
              <div className="divider">
                <span>OR</span>
              </div>

              <button
                type="button"
                className="google-button"
                onClick={googleSignin}
                disabled={state === "loading"}
              >
                <svg
                  width="20"
                  height="20"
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

          <div className="signup-row">
            Don&apos;t have an account?
            <Link href={signupUrl}>Create an account</Link>
          </div>

          <div className="security-note">
            <span>🔒</span>
            Secure sign in · Brisbane Surgical Supplies
          </div>

        </div>
      </main>

      <style jsx>{`
        .signin-page {
          min-height: 100vh;
          padding: 45px 18px;
          display: flex;
          align-items: center;
          justify-content: center;
          background: #f3f8f8;
        }

        .signin-card {
          width: 100%;
          max-width: 465px;
          padding: 42px 42px 35px;
          background: #ffffff;
          border: 1px solid #e8efee;
          border-radius: 17px;
          box-shadow: 0 15px 50px rgba(10, 75, 73, 0.09);
        }

        .logo-area {
          display: flex;
          justify-content: center;
          align-items: center;
          min-height: 65px;
          margin-bottom: 30px;
        }

        .brand-logo {
          max-width: 225px;
          max-height: 65px;
          object-fit: contain;
        }

        .fallback-logo {
          color: #078f8c;
          font-size: 23px;
          font-weight: 800;
          text-align: center;
        }

        .fallback-logo span {
          display: block;
          font-size: 11px;
          letter-spacing: 2px;
        }

        .heading {
          text-align: center;
          margin-bottom: 27px;
        }

        .welcome-label {
          color: #078f8c;
          font-size: 11px;
          font-weight: 800;
          letter-spacing: 2px;
          margin-bottom: 11px;
        }

        .heading h1 {
          color: #173d3b;
          font-size: 27px;
          font-weight: 800;
          margin: 0 0 10px;
        }

        .heading p {
          color: #879694;
          font-size: 13px;
          line-height: 1.7;
          margin: 0;
        }

        .cart-notice {
          display: flex;
          gap: 12px;
          align-items: center;
          padding: 13px;
          margin-bottom: 23px;
          background: #fff8ed;
          border: 1px solid #f3d5a8;
          border-radius: 9px;
        }

        .cart-icon {
          font-size: 21px;
        }

        .cart-notice strong {
          color: #77500e;
          font-size: 12px;
        }

        .cart-notice p {
          color: #8b7047;
          font-size: 11px;
          margin: 4px 0 0;
          line-height: 1.5;
        }

        .signin-form {
          display: flex;
          flex-direction: column;
          gap: 19px;
        }

        .field {
          width: 100%;
        }

        .field label {
          display: block;
          color: #294846;
          font-size: 13px;
          font-weight: 700;
          margin-bottom: 9px;
        }

        .field input {
          display: block;
          width: 100%;
          height: 49px;
          padding: 0 14px;
          border: 1px solid #dce7e5;
          border-radius: 8px;
          outline: none;
          background: #fbfdfd;
          color: #244240;
          font-size: 13px;
          box-sizing: border-box;
          transition: border-color .2s, box-shadow .2s;
        }

        .field input:focus {
          border-color: #078f8c;
          box-shadow: 0 0 0 3px rgba(7,143,140,.09);
          background: #ffffff;
        }

        .field input::placeholder {
          color: #a5b1af;
        }

        .password-box {
          position: relative;
        }

        .password-box input {
          padding-right: 65px;
        }

        .show-password {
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

        .forgot-row {
          display: flex;
          justify-content: flex-end;
          margin-top: -7px;
        }

        .forgot-row a {
          color: #078f8c;
          font-size: 12px;
          font-weight: 600;
          text-decoration: none;
        }

        .login-button {
          width: 100%;
          margin-top: 1px;
        }

        .login-button :global(button) {
          width: 100%;
          min-height: 49px;
          border-radius: 8px;
          background: #078f8c;
          border: 1px solid #078f8c;
          color: #ffffff;
          font-weight: 700;
          transition: .2s ease;
        }

        .login-button :global(button:hover) {
          background: #056d6b;
          border-color: #056d6b;
        }

        .divider {
          display: flex;
          align-items: center;
          gap: 13px;
          margin: 23px 0;
          color: #a1afad;
          font-size: 10px;
          font-weight: 700;
        }

        .divider::before,
        .divider::after {
          content: "";
          height: 1px;
          flex: 1;
          background: #e8eeee;
        }

        .google-button {
          width: 100%;
          height: 48px;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 11px;
          background: #ffffff;
          border: 1px solid #dce7e5;
          border-radius: 8px;
          color: #354b49;
          font-size: 13px;
          font-weight: 700;
          cursor: pointer;
          transition: .2s ease;
        }

        .google-button:hover {
          border-color: #078f8c;
          background: #f7fbfb;
        }

        .google-button:disabled {
          opacity: .6;
          cursor: not-allowed;
        }

        .signup-row {
          margin-top: 25px;
          text-align: center;
          color: #84918f;
          font-size: 12px;
        }

        .signup-row a {
          color: #078f8c;
          font-weight: 800;
          text-decoration: none;
          margin-left: 5px;
        }

        .signup-row a:hover,
        .forgot-row a:hover {
          color: #f39a16;
        }

        .security-note {
          margin-top: 24px;
          text-align: center;
          color: #9aa8a6;
          font-size: 10px;
        }

        .security-note span {
          margin-right: 5px;
        }

        @media (max-width: 520px) {
          .signin-page {
            padding: 18px 12px;
            background: #ffffff;
          }

          .signin-card {
            padding: 30px 20px;
            border-radius: 12px;
            box-shadow: 0 8px 30px rgba(10,75,73,.07);
          }

          .heading h1 {
            font-size: 24px;
          }
        }
      `}</style>
    </>
  );
}
