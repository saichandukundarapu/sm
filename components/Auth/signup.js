
import { signIn } from "next-auth/react";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import Link from "next/link";

import HeadData from "~/components/Head";
import { postData } from "~/lib/clientFunctions";

export default function SignUp() {
  const name = useRef(null);
  const email = useRef(null);
  const password = useRef(null);
  const passwordConfirm = useRef(null);

  const [loading, setLoading] = useState(false);

  const { t } = useTranslation();
  const settings = useSelector((state) => state.settings);

  const data = settings?.settingsData || {};
  const google = data.login?.google === true;
  const logo = data.logo?.[0]?.url;

  // Registration handler
  const handleForm = async (e) => {
    e.preventDefault();

    if (loading) return;

    if (password.current.value !== passwordConfirm.current.value) {
      toast.error("Both password fields do not match.");
      passwordConfirm.current.focus();
      return;
    }

    if (password.current.value.length < 8) {
      toast.error("Password must contain at least 8 characters.");
      password.current.focus();
      return;
    }

    setLoading(true);

    try {
      const formData = new FormData();

      formData.append("name", name.current.value.trim());
      formData.append("email", email.current.value.trim());
      formData.append("password", password.current.value);

      const response = await postData(
        "/api/auth/signup",
        formData
      );

      if (response?.success) {
        toast.success("Your account has been created successfully!");

        e.target.reset();

      } else if (response?.duplicate) {
        toast.error("An account with this email already exists.");

      } else {
        toast.error(
          response?.err || "Something went wrong. Please try again."
        );
      }

    } catch (err) {
      console.error("Registration error:", err);
      toast.error("Unable to create your account. Please try again.");

    } finally {
      setLoading(false);
    }
  };

  // Google authentication
  async function googleSignup() {
    try {
      await signIn("google", {
        callbackUrl: "/",
      });
    } catch (err) {
      toast.error("Google registration failed. Please try again.");
    }
  }

  // Inline styles
  const styles = {
    page: {
      minHeight: "650px",
      padding: "55px 20px",
      display: "flex",
      justifyContent: "center",
      alignItems: "center",
      background: "#f7f8fa",
      boxSizing: "border-box",
    },

    card: {
      width: "100%",
      maxWidth: "460px",
      padding: "38px 42px 28px",
      background: "#ffffff",
      border: "1px solid #eeeeee",
      borderRadius: "12px",
      boxShadow: "0 8px 35px rgba(0,0,0,0.08)",
      boxSizing: "border-box",
    },

    brand: {
      display: "flex",
      justifyContent: "center",
      marginBottom: "22px",
    },

    logo: {
      width: "240px",
      height: "75px",
      objectFit: "contain",
    },

    heading: {
      textAlign: "center",
      marginBottom: "28px",
    },

    title: {
      fontSize: "27px",
      fontWeight: "700",
      color: "#333333",
      margin: "0 0 8px",
    },

    subtitle: {
      fontSize: "14px",
      color: "#777777",
      lineHeight: "1.6",
      margin: 0,
    },

    label: {
      display: "block",
      fontSize: "14px",
      fontWeight: "600",
      color: "#333333",
      marginBottom: "8px",
    },

    input: {
      width: "100%",
      height: "47px",
      padding: "0 14px",
      border: "1px solid #dddddd",
      borderRadius: "6px",
      background: "#ffffff",
      fontSize: "14px",
      outline: "none",
      marginBottom: "16px",
      boxSizing: "border-box",
    },

    loginLink: {
      display: "block",
      textAlign: "right",
      marginBottom: "22px",
      color: "#d70020",
      fontSize: "13px",
      fontWeight: "600",
      textDecoration: "none",
    },

    submit: {
      width: "100%",
      height: "49px",
      border: "none",
      borderRadius: "6px",
      background: "#d70020",
      color: "#ffffff",
      fontSize: "15px",
      fontWeight: "700",
      cursor: loading ? "wait" : "pointer",
      opacity: loading ? 0.7 : 1,
    },

    divider: {
      display: "flex",
      alignItems: "center",
      gap: "12px",
      color: "#999999",
      fontSize: "12px",
      margin: "22px 0",
    },

    line: {
      flex: 1,
      height: "1px",
      background: "#e5e5e5",
    },

    google: {
      width: "100%",
      height: "49px",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      gap: "12px",
      background: "#ffffff",
      color: "#333333",
      border: "1px solid #dadce0",
      borderRadius: "6px",
      fontSize: "14px",
      fontWeight: "600",
      cursor: "pointer",
    },

    googleIcon: {
      fontSize: "21px",
      fontWeight: "700",
      color: "#4285f4",
      fontFamily: "Arial, sans-serif",
    },

    footer: {
      borderTop: "1px solid #eeeeee",
      marginTop: "28px",
      paddingTop: "17px",
      textAlign: "center",
      color: "#888888",
      fontSize: "12px",
    },
  };

  return (
    <>
      <HeadData title="Create Customer Account" />

      <div style={styles.page}>
        <div style={styles.card}>

          {/* BUSINESS LOGO */}
          <div style={styles.brand}>
            {logo && (
              <img
                src={logo}
                alt="Brisbane Surgical Supplies"
                style={styles.logo}
              />
            )}
          </div>

          {/* HEADING */}
          <div style={styles.heading}>
            <h1 style={styles.title}>
              Create Your Account
            </h1>

            <p style={styles.subtitle}>
              Join Brisbane Surgical Supplies for a better shopping experience.
            </p>
          </div>

          {/* REGISTRATION FORM */}
          <form onSubmit={handleForm} id="signup_form">

            <label style={styles.label} htmlFor="signup-name">
              Full Name
            </label>

            <input
              id="signup-name"
              type="text"
              ref={name}
              required
              placeholder="Enter your full name"
              autoComplete="name"
              style={styles.input}
            />

            <label style={styles.label} htmlFor="signup-email">
              Email Address
            </label>

            <input
              id="signup-email"
              type="email"
              ref={email}
              required
              placeholder="Enter your email address"
              autoComplete="email"
              style={styles.input}
            />

            <label style={styles.label} htmlFor="signup-password">
              Password
            </label>

            <input
              id="signup-password"
              type="password"
              ref={password}
              required
              minLength={8}
              placeholder="Create a password"
              autoComplete="new-password"
              style={styles.input}
            />

            <label
              style={styles.label}
              htmlFor="signup-confirm-password"
            >
              Confirm Password
            </label>

            <input
              id="signup-confirm-password"
              type="password"
              ref={passwordConfirm}
              required
              minLength={8}
              placeholder="Confirm your password"
              autoComplete="new-password"
              style={styles.input}
            />

            <Link href="/signin" style={styles.loginLink}>
              Already have an account? Sign In
            </Link>

            <button
              type="submit"
              disabled={loading}
              style={styles.submit}
            >
              {loading ? "CREATING ACCOUNT..." : "CREATE ACCOUNT"}
            </button>

          </form>

          {/* GOOGLE REGISTRATION */}
          {google && (
            <>
              <div style={styles.divider}>
                <span style={styles.line}></span>
                OR
                <span style={styles.line}></span>
              </div>

              <button
                type="button"
                onClick={googleSignup}
                style={styles.google}
              >
                <span style={styles.googleIcon}>G</span>
                Continue with Google
              </button>
            </>
          )}

          {/* FOOTER */}
          <div style={styles.footer}>
            <p style={{ margin: "0 0 5px", fontWeight: "600" }}>
              Secure Customer Registration
            </p>

            © {new Date().getFullYear()} Brisbane Surgical Supplies
          </div>

        </div>
      </div>
    </>
  );
}
