import { useSearchParams } from "react-router-dom";
import SetPasswordForm from "../features/Accounts/components/SetPasswordForm";

function SetPasswordPage() {
    const token = useSearchParams()[0].get("token");
    return <SetPasswordForm token={token} />;
}

export default SetPasswordPage;
