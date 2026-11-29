import "i18next";
import { resources } from "./resources";

// Checks the keys passed to t() against the English texts, so a typo or a
// missing text fails the type check.
declare module "i18next" {
    interface CustomTypeOptions {
        defaultNS: "common";
        resources: (typeof resources)["en"];
    }
}
