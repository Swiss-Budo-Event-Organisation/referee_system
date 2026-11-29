import { useParams } from "react-router-dom";
import AttendanceView from "../features/Grades/components/AttendanceView";
import NotFound from "./NotFound";

/** The attendance and grades of a competition, for its head referee and staff. */
function CompetitionAttendance() {
    const { pk } = useParams();
    const id = Number(pk);
    if (!pk || !Number.isInteger(id)) return <NotFound />;
    return <AttendanceView key={id} pk={id} />;
}

export default CompetitionAttendance;
