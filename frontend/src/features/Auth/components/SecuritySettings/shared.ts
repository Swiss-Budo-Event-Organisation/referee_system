/** What the sections of the security settings share. */
import { ConfirmOptions } from "../../../../components/ConfirmModal";
import i18n from "../../../../i18n";
import { formatDate } from "../../../../lib/helper";
import { useReauth } from "../../hooks/useReauth";

export function date(timestamp: number | null): string {
    return timestamp ? formatDate(new Date(timestamp * 1000)) : i18n.t("auth:security.never");
}

export type Reauth = ReturnType<typeof useReauth>["withReauth"];
export type Confirm = (options: ConfirmOptions) => Promise<boolean>;
