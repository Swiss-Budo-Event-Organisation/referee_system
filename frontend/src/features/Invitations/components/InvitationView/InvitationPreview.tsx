import { useTranslation } from "react-i18next";
import { InvitationForm, invitedGroups } from "../../utils/Invitation";

function InvitationPreview({ form, names }: { form: InvitationForm; names: Map<number, string> }) {
    const { t } = useTranslation(["invitations", "common", "grades"]);
    const groups = invitedGroups(form, names);
    const count = groups.reduce((sum, group) => sum + group.referees.length, 0);
    return (
        <div className="border rounded p-3 bg-body-tertiary small" role="region" aria-label={t("preview.label")}>
            <strong>{t("preview.invited", { count })}</strong>
            {groups.length === 0 ? (
                <div className="text-body-secondary">{t("preview.none")}</div>
            ) : (
                groups.map((group) => (
                    <div key={group.role} className="mt-2">
                        <div id={`preview-${group.role}`} className="fw-semibold">
                            {group.label}
                        </div>
                        <ul className="mb-0 ps-3" aria-labelledby={`preview-${group.role}`}>
                            {group.referees.map((r) => (
                                <li key={r.id}>{r.name}</li>
                            ))}
                        </ul>
                    </div>
                ))
            )}
        </div>
    );
}

export default InvitationPreview;
