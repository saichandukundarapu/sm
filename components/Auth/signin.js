
import { signIn, useSession } from "next-auth/react";
import { useRouter } from "next/router";
import { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import Link from "next/link";

import HeadData from "~/components/Head";
import { formField } from "~/lib/clientFunctions";

export default function SignIn({ popup, hidePopup }) {
  const [state, setState] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const router = useRouter();
  const settings = useSelector((state) => state.settings);
  const { data: session, status } = useSession();

  const data = settings?.settingsData || {};
  const google = data.login?.google === true;
  const logo = data.logo?.[0]?.url;

  // Preserve the requested destination after login.
  const callbackUrl =
    typeof router.query.callbackUrl === "string" &&
    router.query.callbackUrl.startsWith("/") &&
    !router.query.callbackUrl.startsWith("//")
      ? router.query.callbackUrl
      : "/";

  const errors = {
    Signin: "Try signing with a different account.",
    OAuthSignin: "Try signing with a different account.",
    OAuthCallback: "Google authentication failed.",
    OAuthCreateAccount: "Unable to create your account.",
    EmailCreateAccount: "Unable to create your account.",
    Callback: "Authentication failed.",
    OAuthAccountNotLinked:
      "Please sign in using the account originally linked to this email.",
    EmailSignin: "Check your email address.",
    CredentialsSignin: "Incorrect email or password.",
    default: "Unable to sign in.",
  };

  // Manual email and password login
  async function signinProcess(e) {
    e.preventDefault();

    if (state) return;

    setState("loading");

    try {
      const { username, password } = formField(
        e.target.elements
      );

      const res = await signIn("credentials", {
        redirect: false,
        password,
        username,
      });

      if (res?.error) {
        toast.error(errors[res.error] || errors.default);
      } else if (res?.ok) {
        toast.success("Login successful");

        if (popup) {
          hidePopup();
        } else {
          const destination = session?.user?.a
            ? "/dashboard"
            : callbackUrl;

          await router.push(destination);
        }
      }
    } catch (err) {
      toast.error(err.message || "Login failed");
    } finally {
      setState("");
    }
  }

  // Google authentication
  async function googleSignin() {
    if (state) return;

    try {
      setState("google");

      await signIn("google", {
        callbackUrl: session?.user?.a
          ? "/dashboard"
          : callbackUrl,
      });
    } catch (err) {
      toast.error("Google login failed. Please try again.");
      setState("");
    }
  }

  // Redirect already authenticated customers
  useEffect(() => {
    if (status === "authenticated" && !popup) {
      const destination = session?.user?.a
        ? "/dashboard"
        : callbackUrl;

      router.replace(destination);
    }
  }, [status, session, popup, callbackUrl, router]);

  const styles = {
    page: {
      minHeight: "calc(100vh - 100px)",
      padding: "45px 18px",
      display: "flex",
      justifyContent: "center",
      alignItems: "center",
      boxSizing: "border-box",
      background:
        "radial-gradient(circle at 5% 5%, rgba(7,143,140,.09), transparent 32%), radial-gradient(circle at 95% 90%, rgba(243,154,22,.09), transparent 30%), #f5f9f8",
    },

    card: {
      width: "100%",
      maxWidth: "460px",
      padding: "38px 38px 27px",
      background: "#ffffff",
      border: "1px solid #e4eeec",
      borderRadius: "17px",
      boxShadow: "0 14px 45px rgba(27,76,75,.09)",
      boxSizing: "border-box",
    },

    brand: {
      display: "flex",
      justifyContent: "center",
      alignItems: "center",
      minHeight: "75px",
      marginBottom: "19px",
    },

    logo: {
      display: "block",
      width: "auto",
      maxWidth: "230px",
      maxHeight: "75px",
      objectFit: "contain",
    },

    heading: {
      textAlign: "center",
      marginBottom: "27px",
    },

    eyebrow: {
      display: "block",
      color: "#078F8C",
      fontSize: "10px",
      fontWeight: "850",
      letterSpacing: "2px",
      marginBottom: "10px",
    },

    title: {
      fontSize: "29px",
      fontWeight: "850",
      color: "#243B45",
      margin: "0 0 9px",
      letterSpacing: "-0.8px",
    },

    titleAccent: {
      color: "#F39A16",
    },

    subtitle: {
      fontSize: "13px",
      color: "#849394",
      lineHeight: "1.7",
      margin: 0,
    },

    label: {
      display: "block",
      fontSize: "12px",
      fontWeight: "750",
      color: "#354C56",
      marginBottom: "8px",
    },

    inputWrapper: {
      position: "relative",
      width: "100%",
      marginBottom: "19px",
    },

    input: {
      display: "block",
      width: "100%",
      height: "49px",
      padding: "0 14px",
      border: "1px solid #dce8e6",
      borderRadius: "8px",
      background: "#fbfdfc",
      color: "#304750",
      fontSize: "13px",
      outline: "none",
      boxSizing: "border-box",
      transition: "all .2s ease",
    },

    passwordInput: {
      paddingRight: "55px",
    },

    passwordToggle: {
      position: "absolute",
      top: "50%",
      right: "13px",
      transform: "translateY(-50%)",
      border: "none",
      background: "transparent",
      color: "#078F8C",
      fontSize: "11px",
      fontWeight: "750",
      cursor: "pointer",
      padding: "5px",
    },

    links: {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      flexWrap: "wrap",
      gap: "10px",
      margin: "0 0 22px",
    },

    link: {
      color: "#078F8C",
      fontSize: "11px",
      fontWeight: "750",
      textDecoration: "none",
    },

    submit: {
      width: "100%",
      height: "50px",
      border: "none",
      borderRadius: "8px",
      background: "linear-gradient(105deg, #078F8C, #0AA7A0)",
      color: "#ffffff",
      fontSize: "13px",
      fontWeight: "850",
      letterSpacing: ".4px",
      cursor: state ? "wait" : "pointer",
      boxShadow: "0 6px 17px rgba(7,143,140,.2)",
      transition: "all .2s ease",
    },

    divider: {
      display: "flex",
      alignItems: "center",
      gap: "13px",
      color: "#9aa8a8",
      fontSize: "10px",
      fontWeight: "750",
      margin: "23px 0",
    },

    line: {
      flex: 1,
      height: "1px",
      background: "#e7eeec",
    },

    google: {
      width: "100%",
      minHeight: "49px",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      gap: "11px",
      background: "#ffffff",
      color: "#354C56",
      border: "1px solid #dce8e6",
      borderRadius: "8px",
      fontSize: "12px",
      fontWeight: "750",
      cursor: state ? "wait" : "pointer",
      transition: "all .2s ease",
    },

    googleIcon: {
      width: "19px",
      height: "19px",
    },

    footer: {
      borderTop: "1px solid #edf1ef",
      marginTop: "27px",
      paddingTop: "18px",
      textAlign: "center",
      color: "#94a2a1",
      fontSize: "10px",
      lineHeight: "1.7",
    },

    footerTitle: {
      margin: "0 0 5px",
      color: "#078F8C",
      fontWeight: "850",
      fontSize: "11px",
    },

    signup: {
      textAlign: "center",
      marginTop: "21px",
      color: "#829191",
      fontSize: "11px",
    },

    signupLink: {
      color: "#F39A16",
      fontWeight: "850",
      textDecoration: "none",
      marginLeft: "4px",
    },

    loadingMessage: {
      textAlign: "center",
      color: "#078F8C",
      fontSize: "12px",
      padding: "20px 0",
    },
  };

  if (status === "loading" && !popup) {
    return (
      <div style={styles.page}>
        <div style={styles.loadingMessage}>
          Loading your account...
        </div>
      </div>
    );
  }

  return (
    <>
      <HeadData title="Customer Sign In | Brisbane Surgical Supplies" />

      <main className="brand-signin" style={styles.page}>
        <div className="signin-card" style={styles.card}>

          {/* LOGO */}
          <div style={styles.brand}>
            {logo && (
              <img
                src={logo}
                alt="Brisbane Surgical Supplies"
                style={styles.logo}
              />
            )}

            {!logo && (
              <div className="signin-fallback">
                BRISBANE
                <strong>SURGICAL SUPPLIES</strong>
              </div>
            )}
          </div>

          {/* HEADING */}
          <div style={styles.heading}>
            <span style={styles.eyebrow}>
              CUSTOMER ACCOUNT
            </span>

            <h1 style={styles.title}>
              Welcome <span style={styles.titleAccent}>Back</span>
            </h1>

            <p style={styles.subtitle}>
              Sign in to your Brisbane Surgical Supplies account
              to continue.
            </p>
          </div>

          {/* LOGIN FORM */}
          <form onSubmit={signinProcess}>
            <label style={styles.label} htmlFor="username">
              Email address
            </label>

            <div className="signin-input-wrapper" style={styles.inputWrapper}>
              <input
                id="username"
                type="email"
                name="username"
                placeholder="Enter your email address"
                autoComplete="email"
                required
                style={styles.input}
                disabled={!!state}
              />
            </div>

            <label style={styles.label} htmlFor="password">
              Password
            </label>

            <div className="signin-input-wrapper" style={styles.inputWrapper}>
              <input
                id="password"
                type={showPassword ? "text" : "password"}
                name="password"
                placeholder="Enter your password"
                autoComplete="current-password"
                required
                style={{
                  ...styles.input,
                  ...styles.passwordInput,
                }}
                disabled={!!state}
              />

              <button
                type="button"
                style={styles.passwordToggle}
                onClick={() =>
                  setShowPassword((previous) => !previous)
                }
              >
                {showPassword ? "HIDE" : "SHOW"}
              </button>
            </div>

            {/* LINKS */}
            <div style={styles.links}>
              <Link href="/reset" style={styles.link}>
                Forgot password?
              </Link>

              <Link href="/signup" style={styles.link}>
                Create account
              </Link>
            </div>

            {/* SUBMIT */}
            <button
              type="submit"
              disabled={!!state}
              style={styles.submit}
            >
              {state === "loading"
                ? "SIGNING IN..."
                : "SIGN IN"}
            </button>
          </form>

          {/* GOOGLE LOGIN */}
          {google && (
            <>
              <div style={styles.divider}>
                <span style={styles.line} />
                OR CONTINUE WITH
                <span style={styles.line} />
              </div>

              <button
                type="button"
                onClick={googleSignin}
                disabled={!!state}
                style={styles.google}
              >
                <svg
                  style={styles.googleIcon}
                  viewBox="0 0 48 48"
                  xmlns="http://www.w3.org/2000/svg"
                  aria-label="Google"
                >
                  <path
                    fill="#4285F4"
                    d="M43.6 24.5c0-1.4-.1-2.8-.4-4.1H24v7.8h11c-.5 2.5-1.9 4.6-4 6v5h6.5c3.8-3.5 6.1-8.6 6.1-14.7z"
                  />
                  <path
                    fill="#34A853"
                    d="M24 44c5.4 0 9.9-1.8 13.2-4.8l-6.5-5c-1.8 1.2-4 1.9-6.7 1.9-5.2 0-9.6-3.5-11.2-8.2H6.1v5.2C9.4 39.6 16.2 44 24 44z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M12.8 27.9c-.4-1.2-.7-2.5-.7-3.9s.2-2.7.7-3.9v-5.2H6.1C4.7 17.7 4 20.8 4 24s.7 6.3 2.1 9.1l6.7-5.2z"
                  />
                  <path
                    fill="#EA4335"
                    d="M24 11.9c2.9 0 5.5 1 7.5 2.9l5.6-5.6C33.9 6 29.4 4 24 4 16.2 4 9.4 8.4 6.1 14.9l6.7 5.2c1.6-4.7 6-8.2 11.2-8.2z"
                  />
                </svg>

                Continue with Google
              </button>
            </>
          )}

          {/* SIGNUP */}
          <div style={styles.signup}>
            Don't have an account?
            <Link href="/signup" style={styles.signupLink}>
              Create one
            </Link>
          </div>

          {/* FOOTER */}
          <div style={styles.footer}>
            <p style={styles.footerTitle}>
              Secure Customer Access
            </p>

            Your account information is protected.

            <div style={{ marginTop: "9px" }}>
              © {new Date().getFullYear()} Brisbane Surgical Supplies
            </div>
          </div>
        </div>
      </main>

      <style jsx>{`
        .brand-signin {
          width: 100%;
        }

        .signin-card {
          position: relative;
          overflow: hidden;
        }

        .signin-card::before {
          content: "";
          position: absolute;
          top: 0;
          left: 0;
          right: 0;
          height: 4px;
          background: linear-gradient(
            90deg,
            #078f8c 0%,
            #0aa7a0 65%,
            #f39a16 100%
          );
        }

        .signin-fallback {
          color: #078f8c;
          font-size: 20px;
          font-weight: 900;
          line-height: 1.1;
        }

        .signin-fallback strong {
          display: block;
          color: #f39a16;
          font-size: 12px;
          letter-spacing: 1.4px;
        }

        .signin-input-wrapper input:focus {
          border-color: #078f8c !important;
          background: #fff !important;
          box-shadow: 0 0 0 3px rgba(7, 143, 140, 0.1);
        }

        .signin-input-wrapper input:disabled {
          opacity: 0.65;
          cursor: wait;
        }

        @media (max-width: 520px) {
          .brand-signin {
            min-height: 100vh !important;
            padding: 25px 13px !important;
          }

          .signin-card {
            padding: 30px 21px 23px !important;
            border-radius: 13px !important;
          }
        }

        @media (max-width: 350px) {
          .signin-card {
            padding: 27px 16px 20px !important;
          }
        }
      `}</style>
    </>
  );
}
