
import { useState } from "react";

import { WorkspaceType } from "../types/WorkspaceType";
import { TabType } from "../types/Tab";
import { PaneType } from "../types/Pane";
import { ViewInstance } from "../types/ViewInstance";

import TerminalView from "./TerminalView";

const createId = (prefix: string) => {
    return `${prefix}${crypto.randomUUID()}`;
};

function removePane(
    pane: PaneType,
    targetViewId: string
): PaneType | null {

    // Encontrou a View que será removida
    if (pane.type === "view" && pane.view?.id === targetViewId) {
        return null;
    }

    // Se for um Split, percorre seus filhos
    if (pane.type === "split" && pane.children) {

        const newChildren = pane.children
            .map(child => removePane(child, targetViewId))
            .filter((child): child is PaneType => child !== null);

        // Nenhum filho restante
        if (newChildren.length === 0) {
            return null;
        }

        // Sobrou apenas um filho: elimina o Split
        if (newChildren.length === 1) {
            return newChildren[0];
        }

        // Mantém o Split atualizado
        return {
            ...pane,
            children: newChildren,
            sizes: pane.sizes
                ? newChildren.map((_, index) => {
                    return pane.sizes?.[index] ?? 100 / newChildren.length;
                })
                : undefined
        };
    }

    return pane;
}

function createTerminalView(): ViewInstance {
    return {
        id: createId("v"),
        instanceId: createId("i"),
        type: "terminal"
    };
}

function splitPane(
    pane: PaneType,
    targetViewId: string,
    direction: "horizontal" | "vertical",
    size = 50
): PaneType {

    // Encontrou a View que será dividida
    if (pane.type === "view" && pane.view?.id === targetViewId) {

        const originalPane: PaneType = {
            id: createId("p"),
            type: "view",
            view: pane.view
        };

        const newPane: PaneType = {
            id: createId("p"),
            type: "view",
            view: createTerminalView()
        };

        return {
            ...pane,
            type: "split",
            direction,
            sizes: [size, 100 - size],
            view: undefined,
            children: [
                originalPane,
                newPane
            ]
        };
    }

    // Percorre recursivamente os filhos
    if (pane.type === "split" && pane.children) {

        return {
            ...pane,
            children: pane.children.map(child =>
                splitPane(child, targetViewId, direction, size)
            )
        };
    }

    return pane;
}

function updateTab(
    tabs: TabType[],
    tabId: string,
    newRootPane: PaneType
): TabType[] {

    return tabs.map(tab => {
        if (tab.id !== tabId) {
            return tab;
        }

        return {
            ...tab,
            rootPane: newRootPane
        };
    });
}

export default function Workspace({
    workspace
}: {
    workspace: WorkspaceType;
}) {

    const [tabs, setTabs] = useState<TabType[]>(workspace.tabs);

    const activeTab = tabs.find(
        tab => tab.id === workspace.activeTabId
    );

    const handleSplit = (
        viewId: string,
        direction: "horizontal" | "vertical",
        size?: number
    ) => {

        if (!activeTab) return;

        const newRootPane = splitPane(
            activeTab.rootPane,
            viewId,
            direction,
            size
        );

        setTabs(currentTabs =>
            updateTab(
                currentTabs,
                activeTab.id,
                newRootPane
            )
        );
    };
    const handleRemove = (viewId: string) => {
        if (!activeTab) return;

        const newRootPane = removePane(
            activeTab.rootPane,
            viewId
        );

        if (!newRootPane) return;

        setTabs(currentTabs =>
            updateTab(
                currentTabs,
                activeTab.id,
                newRootPane
            )
        );
    };
    const renderPane = (pane: PaneType): React.ReactNode => {

        if (pane.type === "view") {
            return (
                <TerminalView
                    key={pane.id}
                    view={pane.view}
                    onSplit={handleSplit}
                    onRemove={handleRemove}
                />
            );
        }

        if (pane.type === "split") {

            const directionClass =
                pane.direction === "horizontal"
                    ? "flex-row"
                    : "flex-col";

            return (
                <div
                    key={pane.id}
                    className={`flex ${directionClass} w-full h-full min-w-0 min-h-0`}
                >
                    {pane.children?.map((child, i) => (
                        <div
                            key={child.id}
                            className="flex min-w-0 min-h-0 border border-teal/30"
                            style={{ flex: `${pane.sizes?.[i] ?? 1} 1 0%` }}
                        >
                            {renderPane(child)}
                        </div>
                    ))}
                </div>
            );
        }

        return null;
    };

    if (!activeTab) {
        return (
            <div className="w-full h-full  flex items-center justify-center">
                No active tab
            </div>
        );
    }

    return (
        <div className="w-full h-full bg-charcoal ">
            <div className="w-full h-full  rounded-lg flex flex-col">

                <div className="flex-1 min-h-0 min-w-0 h-full">
                    {renderPane(activeTab.rootPane)}
                </div>

            </div>
        </div>
    );
}
