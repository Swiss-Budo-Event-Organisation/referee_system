/** The notes of a grade that can be edited, with their texts and icons. */
export const NOTES = {
    personal_note: {
        label: "grade.personalNote",
        inline: "grade.yourPersonalNote",
        help: "grade.personalNoteHelp",
        modalTitle: "grade.personalNoteFor",
        add: "grade.addPersonalNote",
        addFor: "grade.addPersonalNoteFor",
        editFor: "grade.editPersonalNoteFor",
        icon: "bi-lock",
    },
    admin_note: {
        label: "grade.adminNote",
        inline: "grade.adminNoteLabel",
        help: "grade.adminNoteHelp",
        modalTitle: "grade.adminNoteFor",
        add: "grade.addAdminNote",
        addFor: "grade.addAdminNoteFor",
        editFor: "grade.editAdminNoteFor",
        icon: "bi-shield-lock",
    },
} as const;

export type NoteField = keyof typeof NOTES;
