import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import api from "../../../lib/api";
import { AttendancePayload, GradesPayload } from "../utils/Attendance";
import {
    attendanceUrl,
    AttendanceOverviewType,
    getAttendance,
    getEventGrades,
    getOwnGrades,
    GradeType,
} from "../utils/Grades";

export function useAttendanceQuery(competition: number) {
    // Always fresh: the form starts from what is saved now.
    return useQuery({
        queryKey: ["competition", competition, "attendance"],
        queryFn: (obj) => getAttendance(competition, obj.signal),
        gcTime: 0,
    });
}

export function useEventGradesQuery(event: number, enabled = true) {
    return useQuery({
        queryKey: ["event", event, "grades"],
        queryFn: (obj) => getEventGrades(event, obj.signal),
        enabled,
    });
}

export function useOwnGradesQuery() {
    return useQuery({
        queryKey: ["grades", "own"],
        queryFn: (obj) => getOwnGrades(obj.signal),
    });
}

function useSaveMutation<Payload>(competition: number, event: number, url: string) {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async (payload: Payload) => {
            const response = await api.put(url, payload);
            return response.data as AttendanceOverviewType;
        },
        onSuccess: (result) => {
            queryClient.setQueryData(["competition", competition, "attendance"], result);
            queryClient.invalidateQueries({ queryKey: ["event", event] });
            queryClient.invalidateQueries({ queryKey: ["grades"] });
            // The attendance may no longer be open.
            queryClient.invalidateQueries({ queryKey: ["events", "past"] });
        },
    });
}

/** Step 1: who attended, and referees added as attended. */
export function useSaveAttendanceMutation(competition: number, event: number) {
    return useSaveMutation<AttendancePayload>(competition, event, attendanceUrl(competition));
}

/** Step 2: the grades, notes and exam results. */
export function useSaveGradesMutation(competition: number, event: number) {
    return useSaveMutation<GradesPayload>(competition, event, `${attendanceUrl(competition)}grades/`);
}

/** Change the parts of a grade the user may change, such as a note. */
export function useUpdateGradeMutation() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async ({ id, data }: { id: number; data: Partial<GradeType> }) => {
            const response = await api.patch(`/api/grades/${id}/`, data);
            return response.data as GradeType;
        },
        onSuccess: (grade) => {
            queryClient.invalidateQueries({ queryKey: ["event", grade.event, "grades"] });
            queryClient.invalidateQueries({ queryKey: ["grades"] });
        },
    });
}
