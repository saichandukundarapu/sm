
import { signIn, useSession } from "next-auth/react";
import { useRouter } from "next/router";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import Link from "next/link";

import HeadData from "~/components/Head";
import { formField } from "~/lib/clientFunctions";

export default function SignIn({ popup, hidePopup }) {
  const [state, setState] = useState("");
  const router = useRouter();

  const settings = useSelector((state) => state.settings);
  const { data: session } = useSession();
  const { t } = useTranslation();

  const data = settings?.settingsData || {};
  const google = data.login?.google === true;
  const logo = data.logo?.[0]?.url;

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
    setState("loading");

    try {
      const { username, password } = formField(e.target.elements);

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
          router.push("/");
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
    try {
      await signIn("google", {
        callbackUrl: "/",
      });
    } catch (err) {
      toast.error("Google login failed. Please try again.");
    }
  }

  // Redirect authenticated users
  useEffect(() => {
    if (session && !popup) {
      const url = session.user.a ? "/dashboard" : "/";
      router.push(url);
    }
  }, [session, popup, router]);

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
      height: "49px",
      padding: "0 14px",
      border: "1px solid #dddddd",
      borderRadius: "6px",
      background: "#ffffff",
      fontSize: "14px",
      outline: "none",
      marginBottom: "19px",
      boxSizing: "border-box",
    },

    links: {
      display: "flex",
      justifyContent: "space-between",
      flexWrap: "wrap",
      gap: "10px",
      marginBottom: "22px",
    },

    link: {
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
      cursor: state ? "wait" : "pointer",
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
      <HeadData title="Customer Sign In" />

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
            <h1 style={styles.title}>Welcome Back</h1>

            <p style={styles.subtitle}>
              Sign in to your Brisbane Surgical Supplies account
            </p>
          </div>

          {/* MANUAL LOGIN */}
          <form onSubmit={signinProcess}>

            <label style={styles.label} htmlFor="username">
              Email Address
            </label>

            <input
              id="username"
              type="email"
              name="username"
              placeholder="Enter your email address"
              autoComplete="email"
              required
              style={styles.input}
            />

            <label style={styles.label} htmlFor="password">
              Password
            </label>

            <input
              id="password"
              type="password"
              name="password"
              placeholder="Enter your password"
              autoComplete="current-password"
              required
              style={styles.input}
            />

            {/* INTERNAL NEXT.JS LINKS */}
            <div style={styles.links}>
              <Link href="/reset" style={styles.link}>
                Forgot Password?
              </Link>

              <Link href="/signup" style={styles.link}>
                Create an Account
              </Link>
            </div>

            <button
              type="submit"
              disabled={!!state}
              style={styles.submit}
            >
              {state ? "SIGNING IN..." : "SIGN IN"}
            </button>

          </form>

          {/* GOOGLE LOGIN */}
          {google && (
            <>
              <div style={styles.divider}>
                <span style={styles.line}></span>
                OR
                <span style={styles.line}></span>
              </div>

              <button
                type="button"
                onClick={googleSignin}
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
              Secure Customer Access
            </p>

            © {new Date().getFullYear()} Brisbane Surgical Supplies
          </div>

        </div>
      </div>
    </>
  );
}
