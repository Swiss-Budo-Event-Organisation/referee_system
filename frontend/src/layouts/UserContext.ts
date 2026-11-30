import { createContext } from "react";
import { ThemeLiteral, UserType } from "../lib/types";

type ContextProp = {
    user: UserType;
    setUser: CallableFunction;
    theme: ThemeLiteral;
    /** Shows the theme and remembers it in this browser; see useChangeTheme to also save it on the profile. */
    setTheme: (theme: ThemeLiteral) => void;
};
export const UserContext = createContext<ContextProp>({
    user: {},
    setUser: () => {},
    theme: "light",
    setTheme: () => {},
});
