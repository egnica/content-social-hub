import Link from "next/link";
import styles from "../privacy-policy/page.module.css";

export const metadata = {
  title: "Data Deletion Instructions",
  description: "How to request deletion of personal and social-account data stored by Content Social Hub.",
  alternates: {
    canonical: "https://main.d1yfjibipwjpld.amplifyapp.com/data-deletion",
  },
};

export default function DataDeletionPage() {
  return (
    <main className={styles.page}>
      <article className={styles.article}>
        <header>
          <Link href="/" className={styles.home}>Content Social Hub</Link>
          <h1>Data Deletion Instructions</h1>
          <p className={styles.date}>Last updated: December 9, 2026</p>
        </header>
        <p>
          If you have authorized Content Social Hub to access your Facebook,
          Instagram, or other social account, you may request deletion of
          personal and platform data stored by our application. You do not
          need to sign in to Content Social Hub to make a request.
        </p>
        <h2>Request deletion of your data</h2>
        <ol>
          <li>
            Email <a href="mailto:nick@nicholasegner.com?subject=Content%20Social%20Hub%20Data%20Deletion%20Request">nick@nicholasegner.com</a> with the subject
            Content Social Hub Data Deletion Request.
          </li>
          <li>
            Include your name, the connected platform, the relevant account
            or Page name or public identifier, and the data you want deleted.
            Do not send passwords, access tokens, or other credentials.
          </li>
          <li>
            We may ask for additional information to verify your identity
            and authority over the account. We will process verified requests
            promptly, subject to applicable legal requirements, and email
            you confirmation of the outcome.
          </li>
        </ol>
        <h2>What deletion covers</h2>
        <p>
          Depending on your request, deletion may include stored social-account
          identifiers, authorization credentials, connection records, and
          associated personal or platform data held by Content Social Hub.
          Any information that must be retained for applicable legal or
          security obligations will be limited to what is necessary.
          Removing a connection may prevent future scheduled publications.
        </p>
        <h2>Revoke Facebook or Instagram access</h2>
        <p>
          In Facebook settings, review Apps and Websites or Business
          Integrations and remove Content Social Hub if listed. For Instagram,
          review your connected apps and websites in your account settings
          and remove the integration if listed. You can also revoke access
          through the relevant provider settings for other platforms.
        </p>
        <p>
          Revoking access does not necessarily delete information already
          stored by Content Social Hub. Email us using the instructions above
          to request deletion of that information. Posts already published
          on social networks are not automatically deleted; manage those
          directly on the relevant platform.
        </p>
        <h2>Contact</h2>
        <p>
          Content Social Hub is operated by Nicholas Egner, Minneapolis,
          Minnesota, USA. For deletion requests or questions, email{" "}
          <a href="mailto:nick@nicholasegner.com">nick@nicholasegner.com</a>.
        </p>
        <p><Link href="/privacy-policy">Privacy Policy</Link>{" · "}<Link href="/terms-of-service">Terms of Service</Link></p>
      </article>
    </main>
  );
}
