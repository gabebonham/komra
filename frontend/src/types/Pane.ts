import { ViewInstance } from "./ViewInstance";

export type PaneType = {
    id: string;
    type: "view" | "split";
    view?: ViewInstance;
    direction?: "horizontal" | "vertical";
    children?: PaneType[];
    sizes?: number[];
};

