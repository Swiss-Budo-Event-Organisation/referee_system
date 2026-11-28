import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import api from "../../../lib/api";
import { getInvitation, InvitationEmailType, InvitationOverviewType, InvitationPayload } from "../utils/Invitation";

function invitationUrl(competition: number) {
    return `/api/competition/${competition}/invitation/`;
}

export function useInvitationQuery(competition: number) {
    // Always fresh: the form starts from what is saved now.
    return useQuery({
        queryKey: ["competition", competition, "invitation"],
        queryFn: (obj) => getInvitation(competition, obj.signal),
        gcTime: 0,
    });
}

/** The e-mail of the given form, to send it yourself; nothing is saved. */
export function useInvitationEmailMutation(competition: number) {
    return useMutation({
        mutationFn: async (payload: InvitationPayload) => {
            const response = await api.post(`${invitationUrl(competition)}email/`, payload);
            return response.data as InvitationEmailType;
        },
    });
}

type MarkSentCallbacks = {
    onSuccess: (result: InvitationOverviewType) => void;
    onError: (error: unknown) => void;
};

/**
 * Mark the invitation as sent without sending the e-mail. The callbacks are
 * options of the mutation, so they run even when the form is replaced by the
 * new data.
 */
export function useMarkSentMutation(competition: number, event: number, { onSuccess, onError }: MarkSentCallbacks) {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async (payload: InvitationPayload) => {
            const response = await api.post(`${invitationUrl(competition)}mark-sent/`, payload);
            return response.data as InvitationOverviewType;
        },
        onSuccess: (result) => {
            queryClient.setQueryData(["competition", competition, "invitation"], result);
            queryClient.invalidateQueries({ queryKey: ["event", event] });
            onSuccess(result);
        },
        onError,
    });
}
