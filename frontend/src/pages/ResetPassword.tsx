import { useSearchParams } from "react-router-dom";
import { ResetPasswordForm } from "../features/Auth/components/PasswordReset";

function ResetPasswordPage() {
    return <ResetPasswordForm resetKey={useSearchParams()[0].get("key")} />;
}

export default ResetPasswordPage;
