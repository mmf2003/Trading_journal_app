import { Link } from "react-router-dom";

import "./AuthPlaceholder.css";

export function AuthPlaceholder({ title }: { title: string }) {
    return (
        <main className="auth-placeholder">
            <section className="auth-placeholder__card" aria-labelledby="auth-heading">
                <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" width={48} height={48} />

                <h1 id="auth-heading">{title}</h1>

                <p>
                    Account authentication is planned for the backend release. You can use the
                    journal without an account in the current version.
                </p>

                <Link to="/dashboard" className="auth-placeholder__link">
                    Open journal
                </Link>
            </section>
        </main>
    );
}
