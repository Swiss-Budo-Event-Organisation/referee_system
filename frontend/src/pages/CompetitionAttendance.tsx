import { useParams } from "react-router-dom";
import AttendanceStep from "../features/Grades/components/AttendanceStep";
import NotFound from "../components/NotFound";

/** Step 1 of the attendance of a competition, for its head referee and staff. */
function CompetitionAttendance() {
    const { pk } = useParams();
    const id = Number(pk);
    if (!pk || !Number.isInteger(id)) return <NotFound />;
    return <AttendanceStep key={id} pk={id} />;
}

export default CompetitionAttendance;
