import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import api from "../../../lib/api";
import {
    AttendanceOverviewType,
    AttendancePayload,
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

export function useSaveAttendanceMutation(competition: number, event: number) {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async (payload: AttendancePayload) => {
            const response = await api.put(`/api/competition/${competition}/attendance/`, payload);
            return response.data as AttendanceOverviewType;
        },
        onSuccess: (result) => {
            queryClient.setQueryData(["competition", competition, "attendance"], result);
            queryClient.invalidateQueries({ queryKey: ["event", event] });
            queryClient.invalidateQueries({ queryKey: ["grades"] });
        },
    });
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
