import { PaneType } from "../types/Pane";
import { TabType } from "../types/Tab";
import { ViewInstance } from "../types/ViewInstance";
import { WorkspaceType } from "../types/WorkspaceType";

export const terminalViewMock: ViewInstance = {
    id: "v1",
    type: "terminal",
    instanceId: "i1"
};

export const webViewMock: ViewInstance = {
    id: "v2",
    type: "web",
    instanceId: "i2"
};

export const simplePaneMock: PaneType = {
    id: "p2",
    type: "view",
    view: terminalViewMock
};

export const simplePaneMock2: PaneType = {
    id: "p3",
    type: "view",
    view: webViewMock
};

export const complexPaneMock: PaneType = {
    id: "p4",
    type: "split",
    children: [simplePaneMock, simplePaneMock2],
    direction: "horizontal",
    sizes: [70, 30]
};

export const tabMock1: TabType = {
    id: "t1",
    rootPane: complexPaneMock,
    title: "titulo 1"
};

export const tabMock2: TabType = {
    id: "t2",
    rootPane: simplePaneMock,
    title: "titulo 2"
};

export const workspaceMock: WorkspaceType= {
    id: "t2",
    activeTabId: "t2",
    tabs: [tabMock1, tabMock2]
};