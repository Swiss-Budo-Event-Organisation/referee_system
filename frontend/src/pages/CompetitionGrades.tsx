import { usePkParam } from "../hooks/usePkParam";
import GradesStep from "../features/Grades/components/GradesStep";
import NotFound from "../components/NotFound";

/** Step 2 of the attendance of a competition: the grades and exam results. */
function CompetitionGrades() {
    const id = usePkParam();
    if (id === undefined) return <NotFound />;
    return <GradesStep key={id} pk={id} />;
}

export default CompetitionGrades;
