import { Trans } from "react-i18next";

export function Footer() {
    return (
        <footer className="bg-body-tertiary border-top text-body-secondary mt-5">
            <div className="container py-3 py-xl-4">
                <Trans
                    i18nKey="footer.copyright"
                    values={{ year: new Date().getFullYear(), name: "Florian Koch" }}
                    components={{
                        author: (
                            // The text comes from the translation.
                            // eslint-disable-next-line jsx-a11y-x/anchor-has-content
                            <a
                                href="mailto:florian.koch@sbeo.ch"
                                className="link-body-emphasis link-underline-opacity-25 link-underline-opacity-100-hover"
                            />
                        ),
                    }}
                />
            </div>
        </footer>
    );
}
