export type ViewInstance = {
    id: string;
    type: "terminal" | "file-explorer" | "process-monitor" | "web";
    instanceId: string;
};