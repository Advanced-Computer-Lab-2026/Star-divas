import Link from "next/link";
import Alert from "@/components/ui/alert";
import { secondaryButtonClasses } from "@/components/ui/secondaryButton";
import { LOGIN_PATH } from "@/constants/auth";
import PageHeader from "./pageHeader";
import PageShell from "./pageShell";

/** Full-page gate shown when the session cannot access the requested screen. */
export default function SignInRequired({
    kicker,
    title,
    message,
}: {
    kicker?: string;
    title: string;
    message: string;
}) {
    return (
        <PageShell>
            <PageHeader kicker={kicker} title={title} />
            <section className="space-y-4 py-section">
                <Alert tone="error">{message}</Alert>
                <Link href={LOGIN_PATH} className={secondaryButtonClasses({ size: "sm" })}>Sign in</Link>
            </section>
        </PageShell>
    );
}

export { SignInRequired };
