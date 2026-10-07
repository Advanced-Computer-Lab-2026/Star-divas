import Alert from "@/components/ui/alert";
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
            <section className="py-section">
                <Alert tone="error">{message}</Alert>
            </section>
        </PageShell>
    );
}

export { SignInRequired };
