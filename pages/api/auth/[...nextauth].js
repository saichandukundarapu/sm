
import { MongoDBAdapter } from "@next-auth/mongodb-adapter";
import bcrypt from "bcrypt";
import NextAuth from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import FacebookProvider from "next-auth/providers/facebook";
import GoogleProvider from "next-auth/providers/google";
import userModel from "~/models/user";
import clientPromise from "~/utils/mongoDriver";

export default NextAuth({
  adapter: MongoDBAdapter(clientPromise),

  providers: [
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    }),

    FacebookProvider({
      clientId: process.env.FACEBOOK_CLIENT_ID,
      clientSecret: process.env.FACEBOOK_CLIENT_SECRET,
    }),

    CredentialsProvider({
      name: "Credentials",

      credentials: {
        username: {
          label: "Username",
          type: "email",
        },
        password: {
          label: "Password",
          type: "password",
        },
      },

      async authorize(credentials) {
        if (!credentials?.username || !credentials?.password) {
          return null;
        }

        const { username, password } = credentials;

        const userData = await userModel.findOne({
          email: username,
        });

        if (!userData) {
          return null;
        }

        const validPassword = await bcrypt.compare(
          password,
          userData.hash
        );

        if (!validPassword) {
          return null;
        }

        return userData;
      },
    }),
  ],

  secret: process.env.AUTH_SECRET,

  session: {
    strategy: "jwt",
    maxAge: 3 * 60 * 60,
  },

  jwt: {
    secret: process.env.AUTH_SECRET,
    maxAge: 3 * 60 * 60,
  },

  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.user = {
          id: user.id,
          name: user.name,
          email: user.email,
          a: user.isAdmin ? user.isAdmin : false,
          s:
            user.isStaff && user.isStaff.status
              ? user.isStaff
              : { status: false },
        };
      }

      return token;
    },

    async session({ session, token }) {
      if (token.user) {
        session.user = token.user;
      }

      return session;
    },

    // Preserve safe internal redirect destinations.
    async redirect({ url, baseUrl }) {
      try {
        // Relative internal URLs.
        if (url.startsWith("/") && !url.startsWith("//")) {
          return `${baseUrl}${url}`;
        }

        // Absolute URLs are allowed only for the same website.
        const requestedUrl = new URL(url);
        const websiteUrl = new URL(baseUrl);

        if (requestedUrl.origin === websiteUrl.origin) {
          return requestedUrl.toString();
        }

        return baseUrl;
      } catch (error) {
        return baseUrl;
      }
    },
  },

  pages: {
    signIn: "/signin",
  },

  theme: {
    colorScheme: "light",
  },
});
