import "next-auth";
import "next-auth/jwt";

declare module "next-auth" {
  interface Session {
    googleAccountId?: string;
    accessToken?: string;
    error?: "RefreshAccessTokenError";
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    googleAccountId?: string;
    accessToken?: string;
    refreshToken?: string;
    expiresAt?: number;
    error?: "RefreshAccessTokenError";
  }
}
