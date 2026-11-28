export function Footer() {
    return (
        <footer className="bg-body-tertiary border-top text-body-secondary mt-5">
            <div className="container py-3 py-xl-4">
                Copyright &copy; {new Date().getFullYear()} by{" "}
                <a
                    href="mailto:florian.koch@sbeo.ch"
                    className="link-body-emphasis link-underline-opacity-25 link-underline-opacity-100-hover"
                >
                    Florian Koch
                </a>
            </div>
        </footer>
    );
}
