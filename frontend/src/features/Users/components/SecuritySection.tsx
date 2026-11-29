import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Alert, Button } from "react-bootstrap";
import { toast } from "react-toastify";
import SubmitButton from "../../../components/SubmitButton";
import { fieldErrors } from "../../Accounts/utils/Accounts";
import { describeFactors, ManagedUserType, removeSecondFactors, SecurityType, sendPasswordLink } from "../utils/Users";

const errorText = (error: unknown) => Object.values(fieldErrors(error)).flat().join(" ");

/**
 * Lets staff members reset another user's login security: remove their
 * second factors, for example after they lost their phone, and send them a
 * link to set a new password. Both take effect at once, apart from saving
 * the details above.
 */
function SecuritySection({ user, security }: { user: ManagedUserType; security: SecurityType }) {
    const [confirming, setConfirming] = useState(false);
    const queryClient = useQueryClient();
    const name = [user.first_name, user.last_name].filter(Boolean).join(" ") || user.username;
    const factors = describeFactors(security);
    const headingId = `security-${user.id}`;

    const remove = useMutation({
        mutationFn: () => removeSecondFactors(user.id),
        onSuccess: (data) => {
            setConfirming(false);
            queryClient.invalidateQueries({ queryKey: ["users", user.id, "manage"] });
            toast.success(data.detail);
        },
    });
    const link = useMutation({
        mutationFn: () => sendPasswordLink(user.id),
        onSuccess: (data) => toast.success(data.detail),
    });

    return (
        <section aria-labelledby={headingId} className="mt-4 pt-3 border-top">
            <h5 id={headingId} className="h6">
                Security
            </h5>
            <p className="small text-body-secondary">These actions take effect at once, without saving.</p>

            <p className="mb-2">
                {factors ? `${name} has set up ${factors}.` : `${name} has not set up a second factor.`}
            </p>
            {confirming ? (
                <Alert variant="warning">
                    <p>
                        Remove {factors} of {name}? They then log in with their password alone and can set up a second
                        factor again.
                    </p>
                    <div className="d-flex flex-wrap gap-2">
                        <SubmitButton
                            type="button"
                            variant="danger"
                            size="sm"
                            busy={remove.isPending}
                            busyLabel="Removing…"
                            onClick={() => remove.mutate()}
                        >
                            Remove
                        </SubmitButton>
                        <Button variant="secondary" size="sm" onClick={() => setConfirming(false)}>
                            Cancel
                        </Button>
                    </div>
                </Alert>
            ) : (
                <Button
                    variant="outline-danger"
                    size="sm"
                    disabled={!factors}
                    onClick={() => {
                        remove.reset();
                        setConfirming(true);
                    }}
                >
                    Remove second factors
                </Button>
            )}
            {remove.isError && (
                <Alert variant="danger" className="mt-2" role="alert">
                    {errorText(remove.error)}
                </Alert>
            )}

            <p className="mt-3 mb-2 small text-body-secondary" id={`${headingId}-link-help`}>
                Sends {name} an e-mail with a link to set a new password. Links sent before stop working; the current
                password keeps working until a new one is set.
            </p>
            <SubmitButton
                type="button"
                variant="outline-secondary"
                size="sm"
                busy={link.isPending}
                busyLabel="Sending…"
                disabled={!user.email}
                aria-describedby={`${headingId}-link-help`}
                onClick={() => link.mutate()}
            >
                Send password link
            </SubmitButton>
            {!user.email && <p className="small text-body-secondary mt-1 mb-0">{name} has no e-mail address.</p>}
            {link.isError && (
                <Alert variant="danger" className="mt-2" role="alert">
                    {errorText(link.error)}
                </Alert>
            )}
        </section>
    );
}

export default SecuritySection;
