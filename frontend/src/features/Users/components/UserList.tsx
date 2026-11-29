import { ReactNode, useMemo, useState } from "react";
import { Alert, Button, Form, InputGroup, Table } from "react-bootstrap";
import LoadingIndicator from "../../../components/LoadingIndicator";
import { useUserProfilesQuery } from "../hooks/useUserProfilesQuery";
import DeleteUserModal from "./DeleteUserModal";
import EditUserModal from "./EditUserModal";
import { formatAddress, formatBirthday, searchUsers, UserProfileType } from "../utils/Users";

/** A piece of information, or a dash if the user does not share it. */
function Shared({ children }: { children: ReactNode }) {
    if (children) return <>{children}</>;
    return (
        <>
            <span className="text-body-secondary" aria-hidden="true">
                –
            </span>
            <span className="visually-hidden">Not shared</span>
        </>
    );
}

function PhoneLink({ label, icon, number }: { label: string; icon: string; number: string }) {
    return (
        <span className="text-nowrap">
            <i className={`bi ${icon} me-1`} aria-hidden="true" />
            <span className="visually-hidden">{label}: </span>
            <a href={`tel:${number.replace(/\s+/g, "")}`}>{number}</a>
        </span>
    );
}

/** The buttons to edit and delete the user, those the logged-in user may use. */
function UserActions({ user }: { user: UserProfileType }) {
    const [editing, setEditing] = useState(false);
    const [deleting, setDeleting] = useState(false);
    return (
        <div className="d-flex justify-content-end gap-2">
            {user.can_change && (
                <>
                    <Button
                        size="sm"
                        variant="outline-primary"
                        onClick={() => setEditing(true)}
                        aria-label={`Edit ${user.name}`}
                    >
                        <i className="bi bi-pencil me-1" aria-hidden="true" /> Edit
                    </Button>
                    <EditUserModal user={user} show={editing} onHide={() => setEditing(false)} />
                </>
            )}
            {user.can_delete && (
                <>
                    <Button
                        size="sm"
                        variant="outline-danger"
                        onClick={() => setDeleting(true)}
                        aria-label={`Delete ${user.name}`}
                    >
                        <i className="bi bi-trash me-1" aria-hidden="true" /> Delete
                    </Button>
                    <DeleteUserModal user={user} show={deleting} onHide={() => setDeleting(false)} />
                </>
            )}
        </div>
    );
}

function UserRow({ user, actions }: { user: UserProfileType; actions: boolean }) {
    const shared = Boolean(user.email || user.phone || user.mobile);
    return (
        <tr>
            <th scope="row" className="fw-normal">
                <div className="fw-semibold">{user.name}</div>
                {user.name !== user.username && <div className="small text-body-secondary">{user.username}</div>}
            </th>
            <td>
                {user.highest_license ? (
                    <span className="badge text-bg-primary">{user.highest_license.name}</span>
                ) : (
                    <span className="text-body-secondary">No license</span>
                )}
            </td>
            <td>
                <Shared>
                    {shared && (
                        <div className="d-flex flex-column">
                            {user.email && (
                                <a href={`mailto:${user.email}`} className="text-break">
                                    {user.email}
                                </a>
                            )}
                            {user.phone && <PhoneLink label="Phone" icon="bi-telephone" number={user.phone} />}
                            {user.mobile && <PhoneLink label="Mobile" icon="bi-phone" number={user.mobile} />}
                        </div>
                    )}
                </Shared>
            </td>
            <td className="text-nowrap">
                <Shared>{user.dob && formatBirthday(user.dob)}</Shared>
            </td>
            <td>
                <Shared>{user.address && formatAddress(user.address)}</Shared>
            </td>
            {actions && (
                <td className="text-nowrap">
                    <UserActions user={user} />
                </td>
            )}
        </tr>
    );
}

/**
 * All active users with their highest license and whatever else they
 * share, searched in the browser.
 */
function UserList() {
    const query = useUserProfilesQuery();
    const [search, setSearch] = useState("");
    const users = useMemo(() => searchUsers(query.data ?? [], search), [query.data, search]);
    const total = query.data?.length ?? 0;
    // The actions column is only there if the logged-in user may manage anyone.
    const actions = useMemo(() => (query.data ?? []).some((u) => u.can_change || u.can_delete), [query.data]);

    let content: ReactNode;
    if (query.isPending) {
        content = <LoadingIndicator />;
    } else if (query.isError) {
        content = (
            <Alert variant="danger" className="d-flex flex-wrap align-items-center gap-2">
                <span className="me-auto">The users could not be loaded.</span>
                <Button variant="outline-danger" size="sm" onClick={() => query.refetch()}>
                    Try again
                </Button>
            </Alert>
        );
    } else if (users.length === 0) {
        content = (
            <p className="text-body-secondary" role="status">
                {search.trim() ? "No user matches the search." : "There are no users yet."}
            </p>
        );
    } else {
        content = (
            <Table responsive hover className="align-middle">
                <caption className="visually-hidden">Users</caption>
                <thead>
                    <tr>
                        <th scope="col">Name</th>
                        <th scope="col">Highest license</th>
                        <th scope="col">Contact</th>
                        <th scope="col">Date of birth</th>
                        <th scope="col">Address</th>
                        {actions && (
                            <th scope="col">
                                <span className="visually-hidden">Actions</span>
                            </th>
                        )}
                    </tr>
                </thead>
                <tbody>
                    {users.map((user) => (
                        <UserRow key={user.id} user={user} actions={actions} />
                    ))}
                </tbody>
            </Table>
        );
    }

    return (
        <>
            <p className="text-body-secondary">
                Contact details, dates of birth and addresses are only shown if the user shares them on their profile.
            </p>
            <Form onSubmit={(e) => e.preventDefault()} role="search" className="mb-3">
                <InputGroup>
                    <InputGroup.Text>
                        <i className="bi bi-search" aria-hidden="true" />
                    </InputGroup.Text>
                    <Form.Control
                        type="search"
                        placeholder="Search by name, license, e-mail, phone or address…"
                        aria-label="Search users"
                        value={search}
                        onChange={(e) => setSearch(e.target.value.trimStart())}
                    />
                    {search && (
                        <Button variant="outline-secondary" onClick={() => setSearch("")}>
                            Clear
                        </Button>
                    )}
                </InputGroup>
            </Form>
            {query.isSuccess && search.trim() && users.length > 0 && (
                <p className="small text-body-secondary" role="status">
                    {users.length} of {total} user{total === 1 ? "" : "s"} found.
                </p>
            )}
            {content}
        </>
    );
}

export default UserList;
