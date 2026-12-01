import { useParams } from "react-router-dom";
import GradesStep from "../features/Grades/components/GradesStep";
import NotFound from "../components/NotFound";

/** Step 2 of the attendance of a competition: the grades and exam results. */
function CompetitionGrades() {
    const { pk } = useParams();
    const id = Number(pk);
    if (!pk || !Number.isInteger(id)) return <NotFound />;
    return <GradesStep key={id} pk={id} />;
}

export default CompetitionGrades;
