import NextAuth, { CredentialsSignin, type DefaultSession } from "next-auth";
import type { Provider } from "next-auth/providers";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";
import { signInSchema } from "@/lib/domain/auth";
import { env } from "@/lib/env";
import { checkPassword, PASSWORD_PROVIDER_ID } from "@/lib/server/auth/accounts";
import { authLimits } from "@/lib/server/auth/limits";
import { upsertUserForAccount } from "@/lib/server/users";

declare module "next-auth" {
  interface Session {
    user: { id: string } & DefaultSession["user"];
  }
}

declare module "@auth/core/jwt" {
  interface JWT {
    uid?: string;
  }
}

export const DEV_PROVIDER_ID = "dev";

/** An email that has had its tries for now, right password or not. */
export class TooManyTries extends CredentialsSignin {
  override code = "too_many_tries";
}

const passwordProvider = Credentials({
  id: PASSWORD_PROVIDER_ID,
  name: "Email and password",
  credentials: { email: { type: "email" }, password: { type: "password" } },
  // Checked here rather than in the sign-in form's action: Auth.js also takes direct requests.
  async authorize(credentials) {
    const { data } = signInSchema.safeParse(credentials);
    if (!data) return null;
    if (!authLimits.signIn.take(data.email, Date.now())) throw new TooManyTries();
    const account = await checkPassword(data);
    if (!account) return null;
    authLimits.signIn.clear(data.email);
    // The id within this provider; the jwt callback swaps it for our own user id.
    return { id: data.email, email: data.email, name: account.name };
  },
});

function providers(): Provider[] {
  const list: Provider[] = [passwordProvider];
  if (env.googleAuthConfigured) list.push(Google);
  if (env.devLoginEnabled) {
    list.push(
      Credentials({
        id: DEV_PROVIDER_ID,
        name: "Dev user",
        credentials: {},
        authorize: () => ({ id: "dev-user", email: "dev@pulse.local", name: "Dev User" }),
      }),
    );
  }
  return list;
}

// Lazy config: providers depend on env vars read at request time, not at build time.
export const { handlers, auth, signIn, signOut } = NextAuth(() => ({
  providers: providers(),
  session: { strategy: "jwt" },
  pages: { signIn: "/signin" },
  callbacks: {
    async jwt({ token, account, user }) {
      // `account` is only present on sign-in: map the identity to our own user id once.
      if (account) {
        token.uid = await upsertUserForAccount({
          provider: account.provider,
          providerAccountId: account.providerAccountId,
          email: user.email ?? null,
          name: user.name ?? null,
          image: user.image ?? null,
        });
      }
      return token;
    },
    session({ session, token }) {
      if (token.uid) session.user.id = token.uid;
      return session;
    },
  },
}));
