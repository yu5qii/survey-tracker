import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import Credentials from "next-auth/providers/credentials";
import { cookies } from "next/headers";
import bcrypt from "bcryptjs";
import { jwtVerify } from "jose";
import { ensureDatabaseReady, prisma } from "@/lib/prisma";
import { formatTitleCase } from "@/lib/textFormat";

function getSecretBytes() {
  const secret =
    process.env.AUTH_SECRET ||
    "survey-tracker-enterprise-secret-key-change-in-prod-2026";
  return new TextEncoder().encode(secret);
}

async function getExistingCookieUserId(): Promise<string | null> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get("surveyops_session")?.value;
    if (!token) return null;
    const { payload } = await jwtVerify(token, getSecretBytes());
    return typeof payload.userId === "string" ? payload.userId : null;
  } catch {
    return null;
  }
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  trustHost: true,
  secret:
    process.env.AUTH_SECRET ||
    "survey-tracker-enterprise-secret-key-change-in-prod-2026",
  session: {
    strategy: "jwt",
  },
  providers: [
    Google({
      clientId: process.env.GOOGLE_CLIENT_ID || "unconfigured-google-client-id",
      clientSecret:
        process.env.GOOGLE_CLIENT_SECRET || "unconfigured-google-client-secret",
      authorization: {
        params: {
          scope:
            "openid email profile https://www.googleapis.com/auth/gmail.send",
          access_type: "offline",
          prompt: "consent",
        },
      },
    }),
    Credentials({
      name: "Email & Password",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        await ensureDatabaseReady();
        const email = String(credentials?.email || "")
          .trim()
          .toLowerCase();
        const password = String(credentials?.password || "");
        if (!email || !password) return null;

        const user = await prisma.user.findUnique({ where: { email } });
        if (!user || !user.isActive || !user.passwordHash) return null;
        const ok = await bcrypt.compare(password, user.passwordHash);
        if (!ok) return null;

        return {
          id: user.id,
          email: user.email,
          name: user.fullName,
        };
      },
    }),
  ],
  callbacks: {
    async signIn({ user, account }) {
      await ensureDatabaseReady();

      if (account?.provider === "google") {
        const email = (user.email || "").trim().toLowerCase();
        if (!email) return false;

        const googleId = account.providerAccountId;
        const tokenExpiry = account.expires_at
          ? new Date(account.expires_at * 1000)
          : null;

        // If user is already logged in (connecting/reconnecting Gmail in Profile), link tokens to their account
        const loggedInUserId = await getExistingCookieUserId();
        if (loggedInUserId) {
          const existingSessionUser = await prisma.user.findUnique({
            where: { id: loggedInUserId },
          });
          if (existingSessionUser) {
            await prisma.user.update({
              where: { id: existingSessionUser.id },
              data: {
                googleId,
                googleEmail: email,
                googleAccessToken: account.access_token || null,
                ...(account.refresh_token
                  ? { googleRefreshToken: account.refresh_token }
                  : {}),
                tokenExpiry,
                gmailConnected: true,
                ...(user.image && !existingSessionUser.avatarUrl
                  ? { avatarUrl: user.image }
                  : {}),
              },
            });
            user.id = existingSessionUser.id;
            return true;
          }
        }

        let dbUser =
          (await prisma.user.findUnique({ where: { googleId } })) ||
          (await prisma.user.findUnique({ where: { email } }));

        if (!dbUser) {
          const userCount = await prisma.user.count();
          const isFirstUser = userCount === 0;
          const baseUsername = email
            .split("@")[0]
            .replace(/[^a-zA-Z0-9._-]/g, "")
            .toLowerCase();
          const uniqueCheck = await prisma.user.findUnique({
            where: { username: baseUsername },
          });
          const username = uniqueCheck
            ? `${baseUsername}.${Date.now().toString().slice(-4)}`
            : baseUsername;

          dbUser = await prisma.user.create({
            data: {
              email,
              username,
              fullName: formatTitleCase(user.name || baseUsername),
              roleTitle: isFirstUser ? "Super Admin" : "Team Member",
              clearanceLevel: isFirstUser ? 4 : 1,
              avatarUrl: user.image || null,
              isProfileComplete: false,
              googleId,
              googleEmail: email,
              googleAccessToken: account.access_token || null,
              googleRefreshToken: account.refresh_token || null,
              tokenExpiry,
              gmailConnected: Boolean(account.access_token || account.refresh_token),
            },
          });
        } else {
          if (!dbUser.isActive) return false;
          dbUser = await prisma.user.update({
            where: { id: dbUser.id },
            data: {
              googleId,
              googleEmail: email,
              googleAccessToken: account.access_token || dbUser.googleAccessToken,
              googleRefreshToken:
                account.refresh_token || dbUser.googleRefreshToken,
              tokenExpiry: tokenExpiry || dbUser.tokenExpiry,
              gmailConnected: true,
              ...(user.image && !dbUser.avatarUrl ? { avatarUrl: user.image } : {}),
            },
          });
        }

        user.id = dbUser.id;
      }

      return true;
    },
    async jwt({ token, user }) {
      if (user?.id) {
        token.userId = user.id;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user && typeof token.userId === "string") {
        session.user.id = token.userId;
      }
      return session;
    },
  },
});
