import React from "react";
import AuthSlides from "./authSlides";

/** Split frame shared by the log-in and password-reset screens: form left, brand slides right. */
export default function AuthCard({
    title,
    description,
    children,
    footer,
}: {
    title: string;
    description?: React.ReactNode;
    children: React.ReactNode;
    footer?: React.ReactNode;
}) {
    return (
        <main id="main-content" tabIndex={-1} className="grid min-h-screen bg-canvas text-ink lg:grid-cols-2">
            <div className="flex min-w-0 flex-col px-4 py-6 md:px-6 lg:px-12 lg:py-12">
                <div className="flex items-center gap-2 text-base font-medium text-ink">
                    <span className="flex h-7 w-7 items-center justify-center rounded-sm bg-primary text-sm font-medium text-on-primary">
                        G
                    </span>
                    <span>GUC Advising</span>
                </div>
                <section className="mx-auto flex w-full max-w-[400px] flex-1 flex-col justify-center py-section">
                    <h1 className="text-display-md font-semibold text-ink">{title}</h1>
                    {description ? <p className="mt-3 text-base text-body">{description}</p> : null}
                    <div className="mt-8">{children}</div>
                    {footer ? <div className="mt-6 text-sm text-muted">{footer}</div> : null}
                </section>
            </div>
            <AuthSlides />
        </main>
    );
}

export { AuthCard };
