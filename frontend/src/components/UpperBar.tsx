import { Dot, Minus, Square, X } from "lucide-react";
import { useActiveSession } from "../stores/terminalStore";

export default function UpperBar() {
    const { shell, cwd } = useActiveSession();

    return (
        <div className="titlebar py-3 px-2 terminal-header">

            <div className="w-full terminal-context flex items-center justify-between">
                <div className="flex items-center">
                    <Dot className="status-dot" />
                    <p className="context-branch">{shell === "bash" ? "BASH" : "PS"}</p>
                    <Dot className="context-sep" />
                    <p className="context-path">{cwd || "~"}</p>
                    <Dot className="context-sep" />
                    <p className="context-branch">main</p>
                </div>
                <div className="window-controls flex items-center gap-4 px-2">
                    <Minus className="win-btn size-4" />
                    <Square className="win-btn size-3" />
                    <X className="win-btn size-4" />
                </div>
            </div>
        </div>
    )
}