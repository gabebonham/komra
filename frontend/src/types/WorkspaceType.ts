import { TabType } from "./Tab";

export type WorkspaceType = {
    id: string;
    tabs: TabType[];
    activeTabId: string;
};
