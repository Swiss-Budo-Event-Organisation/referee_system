import { usePkParam } from "../hooks/usePkParam";
import AttendanceStep from "../features/Grades/components/AttendanceStep";
import NotFound from "../components/NotFound";

/** Step 1 of the attendance of a competition, for its head referee and staff. */
function CompetitionAttendance() {
    const id = usePkParam();
    if (id === undefined) return <NotFound />;
    return <AttendanceStep key={id} pk={id} />;
}

export default CompetitionAttendance;
