import Image from "next/image";
import { redirect } from "next/navigation";
import LoginForm from "@/components/login-form";
import styles from "@/components/ui.module.css";
import { getSession } from "@/lib/session";

export const metadata = { title: "Sign In" };

export default async function LoginPage() {
  if (await getSession()) {
    redirect("/");
  }

  return (
    <main className={styles.loginPage}>
      <section className={styles.loginCard}>
        <Image
          className={styles.loginLogo}
          src="/content-social-hub.svg"
          alt=""
          width={120}
          height={120}
          unoptimized
        />
        <h1>Content Social Hub</h1>
        <p>Sign in to manage clients, source content, and private media.</p>
        <LoginForm />
      </section>
    </main>
  );
}
