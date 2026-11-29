import { HONEYPOT } from "../lib/guard";

/**
 * A field people never see or reach with the keyboard, so they leave it
 * empty. Bots that fill in every field give themselves away. It is moved
 * off-screen rather than hidden with display: none, which some bots skip.
 */
function Honeypot({ id }: { id: string }) {
    return (
        <div
            aria-hidden="true"
            style={{ position: "absolute", left: "-10000px", width: 1, height: 1, overflow: "hidden" }}
        >
            <label htmlFor={id}>Website</label>
            <input id={id} name={HONEYPOT} type="text" tabIndex={-1} autoComplete="off" defaultValue="" />
        </div>
    );
}

export default Honeypot;
