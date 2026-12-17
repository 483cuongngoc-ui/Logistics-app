import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import Credentials from "next-auth/providers/credentials";

// Đăng nhập thử bằng email: chỉ bật khi chạy `npm run dev` VÀ đặt AUTH_DEV_LOGIN=1.
// Không bao giờ hoạt động trên bản production.
export const devLoginEnabled =
  process.env.NODE_ENV !== "production" && process.env.AUTH_DEV_LOGIN === "1";

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [
    // Đọc rõ ràng và cắt khoảng trắng/xuống dòng thừa khi dán giá trị trên Vercel.
    Google({
      clientId: process.env.AUTH_GOOGLE_ID?.trim(),
      clientSecret: process.env.AUTH_GOOGLE_SECRET?.trim(),
    }),
    ...(devLoginEnabled
      ? [
          Credentials({
            id: "dev",
            name: "Dev",
            credentials: { email: { label: "Email" } },
            authorize: async (c) => {
              const email = String(c?.email ?? "").trim().toLowerCase();
              return email ? { id: email, email, name: email.split("@")[0] } : null;
            },
          }),
        ]
      : []),
  ],
  session: { strategy: "jwt" },
  pages: { signIn: "/" },
});
