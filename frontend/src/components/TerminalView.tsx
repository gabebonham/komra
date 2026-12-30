import { ViewInstance } from "../types/ViewInstance";
import { useEffect, useRef, type FormEvent } from "react";
import { updateSession, useSession } from "../stores/terminalStore";

interface TerminalViewProps {
    view?: ViewInstance;
    onSplit: (viewId: string, direction: "horizontal" | "vertical", size?: number) => void;
    onRemove: (viewId: string) => void;
}

export default function TerminalView({
    view,
    onSplit,
    onRemove
}: TerminalViewProps) {
    const sessionId = view?.instanceId ?? "";
    const { draft, blocks } = useSession(sessionId);
    const inputRef = useRef<HTMLInputElement>(null);

    // mantém o prompt visível quando entra um bloco novo
    useEffect(() => {
        inputRef.current?.scrollIntoView({ block: "nearest" });
    }, [blocks.length]);

    const handleSubmit = (e: FormEvent) => {
        e.preventDefault();
        const command = draft.trim();
        if (!command) return;

        const [name, ...args] = command.split(/\s+/);

        if (view && (name === "split" || name === "close")) {
            updateSession(sessionId, s => ({ ...s, draft: "" }));

            if (name === "close") {
                onRemove(view.id);
            } else {
                const direction = args.includes("v") ? "vertical" : "horizontal";
                const ratio = args.find(a => /^[1-9]$/.test(a)); // 1 a 9
                onSplit(view.id, direction, ratio ? Number(ratio) * 10 : undefined);
            }
            return;
        }

        updateSession(sessionId, s => ({
            draft: "",
            blocks: [...s.blocks, {
                id: crypto.randomUUID(),
                command,
                output: `(eco) ${command}`, // depois: saída vinda do Go
            }],
        }));
    };
    return (
        <div className="flex  flex-col w-full h-full min-w-0 min-h-0 ">

            <div className="flex  gap-2 items-center h-full w-full">
                <div
                    className="terminal-body bg-charcoal h-full flex-1 min-h-0 max-h-none w-full"
                    onClick={() => {
                        // não rouba o foco de quem está selecionando texto
                        if (!window.getSelection()?.toString()) inputRef.current?.focus();
                    }}
                >
                    {blocks.map(b => (
                        <div key={b.id} className="cmd-block">
                            <div className="prompt-row">
                                <span className="prompt-symbol">❯</span>
                                <span>{b.command}</span>
                            </div>
                            <div className="output-block ">
                                <div className="tone-muted whitespace-pre-wrap">
                                    {b.output}
                                </div>
                            </div>
                        </div>
                    ))}

                    <form onSubmit={handleSubmit} className="prompt-input-row">
                        <span className="prompt-symbol">❯</span>
                        <input
                            ref={inputRef}
                            className="prompt-input"
                            value={draft}
                            onChange={e => {
                                const value = e.target.value;
                                updateSession(sessionId, s => ({ ...s, draft: value }));
                            }}
                            autoFocus
                            spellCheck={false}
                            autoComplete="off"
                        />
                    </form>
                </div>

            </div>
        </div>
    );
}