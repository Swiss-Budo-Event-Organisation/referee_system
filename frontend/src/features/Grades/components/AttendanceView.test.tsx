import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import api, { getRequest } from "../../../lib/api";
import { expectNoAxeViolations } from "../../../test/axe";
import AttendanceView from "./AttendanceView";
import { AttendanceOverviewType } from "../utils/Grades";

vi.mock("../../../lib/api", () => {
    const api = { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() };
    return { default: api, api, getRequest: vi.fn() };
});

const attendance: AttendanceOverviewType = {
    competition: {
        id: 3,
        event: 1,
        event_name: "Swiss Open",
        start: "2030-12-01T09:00",
        end: "2030-12-01T17:00",
        days: 2,
    },
    can_edit_admin_note: false,
    referees: [
        {
            application: 10,
            referee: 7,
            name: "Hanna Head",
            role: "head_referee",
            role_display: "Head referee",
            status: 2,
            status_display: "Invited",
            attended: null,
            attended_other_day: false,
            passed_exam: false,
            can_grade: false,
            grade: null,
        },
        {
            application: 11,
            referee: 8,
            name: "Anna Arm",
            role: "referee",
            role_display: "Referee",
            status: 2,
            status_display: "Invited",
            attended: null,
            attended_other_day: false,
            passed_exam: false,
            can_grade: true,
            grade: null,
        },
        {
            application: 12,
            referee: 9,
            name: "Eva Exam",
            role: "exam_candidate",
            role_display: "Exam candidate",
            status: 2,
            status_display: "Invited",
            attended: null,
            attended_other_day: false,
            passed_exam: true,
            can_grade: true,
            grade: null,
        },
    ],
};

beforeEach(() => {
    (getRequest as Mock).mockImplementation(async (url: string) => {
        if (url !== "/api/competition/3/attendance/") throw new Error(`Unexpected request ${url}`);
        return attendance;
    });
    (api.put as Mock).mockReset();
});

function renderView() {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const router = createMemoryRouter(
        [
            {
                path: "/competitions/3/attendance",
                element: (
                    <main>
                        <AttendanceView pk={3} />
                    </main>
                ),
            },
        ],
        { initialEntries: ["/competitions/3/attendance"] },
    );
    return render(
        <QueryClientProvider client={client}>
            <RouterProvider router={router} />
        </QueryClientProvider>,
    );
}

describe("AttendanceView", () => {
    it("has no accessibility violations", async () => {
        const { container } = renderView();
        await screen.findByRole("heading", { name: "Attendance and grades" });
        await expectNoAxeViolations(container);
    });

    it("explains that a multi-day event gets one grade", async () => {
        renderView();
        expect(await screen.findByText(/only one grade for all of it/)).toBeInTheDocument();
    });

    it("asks for the grade only once the referee attended", async () => {
        const user = userEvent.setup();
        renderView();
        await screen.findByRole("heading", { name: "Anna Arm" });
        expect(screen.queryByLabelText("Grade (optional)")).not.toBeInTheDocument();
        expect(screen.getByText("You can't grade yourself.")).toBeInTheDocument();
        expect(screen.getByText(/only the exam grade is recorded/)).toBeInTheDocument();

        const group = screen.getByRole("group", { name: "Attendance of Anna Arm" });
        await user.click(within(group).getByRole("radio", { name: "Attended" }));
        expect(screen.getByLabelText("Grade (optional)")).toBeInTheDocument();
    });

    it("saves attendance and grade", async () => {
        const user = userEvent.setup();
        (api.put as Mock).mockResolvedValue({ data: attendance });
        renderView();
        const group = await screen.findByRole("group", { name: "Attendance of Anna Arm" });
        await user.click(within(group).getByRole("radio", { name: "Attended" }));
        await user.type(screen.getByLabelText("Grade (optional)"), "8.75");
        await user.type(screen.getByLabelText("Note to Anna Arm"), "Well done");
        await user.click(screen.getByRole("button", { name: "Save" }));

        await waitFor(() => expect(api.put).toHaveBeenCalled());
        const [url, payload] = (api.put as Mock).mock.calls[0];
        expect(url).toBe("/api/competition/3/attendance/");
        expect(payload.referees).toEqual([
            { application: 10, attended: null },
            { application: 11, attended: true, grade: "8.75", feedback_note: "Well done" },
            { application: 12, attended: null },
        ]);
    });

    it("rejects grades out of range before saving", async () => {
        const user = userEvent.setup();
        renderView();
        const group = await screen.findByRole("group", { name: "Attendance of Anna Arm" });
        await user.click(within(group).getByRole("radio", { name: "Attended" }));
        await user.type(screen.getByLabelText("Grade (optional)"), "11");
        expect(screen.getByText("Enter a grade from 1 to 10.")).toBeInTheDocument();
        await user.click(screen.getByRole("button", { name: "Save" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("Correct the grades");
        expect(api.put).not.toHaveBeenCalled();
    });
});
