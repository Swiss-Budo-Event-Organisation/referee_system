import { usePkParam } from "../hooks/usePkParam";
import InvitationView from "../features/Invitations/components/InvitationView/InvitationView";
import NotFound from "../components/NotFound";

/** The invitation of a competition, for its invitor. */
function CompetitionInvitation() {
    const id = usePkParam();
    if (id === undefined) return <NotFound />;
    return <InvitationView key={id} pk={id} />;
}

export default CompetitionInvitation;
