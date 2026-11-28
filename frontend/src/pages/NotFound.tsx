import { Link } from "react-router-dom";

function NotFound() {
    return (
        <div>
            <h1>Page not found</h1>
            <p>The page you are looking for does not exist or was moved.</p>
            <Link to="/events" className="btn btn-outline-primary">
                <i className="bi bi-arrow-left me-1" aria-hidden="true" /> Go to the events
            </Link>
        </div>
    );
}

export default NotFound;
