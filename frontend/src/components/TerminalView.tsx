import { ViewInstance } from "../types/ViewInstance";
import { useEffect, useRef, type FormEvent, type KeyboardEvent } from "react";
import { updateSession, useSession, setActive, type ShellKind } from "../stores/terminalStore";
import { ShellService } from "../../bindings/komra/internal/shell";
import { useTerminalClipboard } from "../hooks/useTerminalClipboard";

interface TerminalViewProps {
    view?: ViewInstance;
    onSplit: (viewId: string, direction: "horizontal" | "vertical", size?: number) => void;
    onRemove: (viewId: string) => void;
}

export default function TerminalView({ view, onSplit, onRemove }: TerminalViewProps) {
    const sessionId = view?.instanceId ?? "";
    const { draft, blocks, history } = useSession(sessionId);
    const paneRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null); // reaproveite se já existir

    const clip = useTerminalClipboard(
        paneRef,
        inputRef,
        draft => updateSession(sessionId, s => ({ ...s, draft })),
        () => ShellService.Cancel(sessionId),
    );
    const histPos = useRef<number | null>(null);
    const saved = useRef("");
    const tab = useRef<{ items: string[]; i: number; before: string; after: string } | null>(null);

    // mantém o prompt visível quando entra um bloco novo
    useEffect(() => {
        inputRef.current?.scrollIntoView({ block: "nearest" });
    }, [blocks]);

    const setDraft = (value: string) => updateSession(sessionId, s => ({ ...s, draft: value }));

    const handleKeyDown = async (e: KeyboardEvent<HTMLInputElement>) => {
        if (e.key !== "Tab") tab.current = null;

        if (e.key === "ArrowUp" || e.key === "ArrowDown") {
            e.preventDefault();
            if (!history.length) return;
            if (histPos.current === null) {
                if (e.key === "ArrowDown") return;
                saved.current = draft;
                histPos.current = history.length;
            }
            histPos.current = Math.max(0, histPos.current + (e.key === "ArrowUp" ? -1 : 1));
            if (histPos.current >= history.length) {
                histPos.current = null;
                setDraft(saved.current);
            } else setDraft(history[histPos.current]);
            return;
        }
        histPos.current = null;

        if (e.key === "Tab" && !e.shiftKey) {
            e.preventDefault();
            if (!tab.current) {
                const input = e.currentTarget;
                const r = await ShellService.Complete(sessionId, draft, input.selectionStart ?? draft.length);
                if (!r.items?.length || input.value !== draft) return;
                tab.current = { items: r.items, i: 0, before: draft.slice(0, r.start), after: draft.slice(r.start + r.length) };
            } else tab.current.i = (tab.current.i + 1) % tab.current.items.length;
            const t = tab.current;
            setDraft(t.before + t.items[t.i] + t.after);
        }
    };

    const handleSubmit = (e: FormEvent) => {
        e.preventDefault();
        const command = draft.trim();
        if (!command) return;

        histPos.current = null;
        updateSession(sessionId, s => ({ ...s, history: [...s.history, command] }));

        const [name, ...args] = command.split(/\s+/);

        if (view && (name === "split" || name === "close")) {
            updateSession(sessionId, s => ({ ...s, draft: "" }));

            if (name === "close") {
                ShellService.Close(sessionId);
                onRemove(view.id);
            } else {
                const direction = args.includes("v") ? "vertical" : "horizontal";
                const ratio = args.find(a => /^[1-9]$/.test(a)); // 1 a 9
                onSplit(view.id, direction, ratio ? Number(ratio) * 10 : undefined);
            }
            return;
        }

        if (name === "clear" || name === "cls") {
            updateSession(sessionId, s => ({ ...s, draft: "", blocks: [] }));
            return;
        }

        const id = crypto.randomUUID();
        updateSession(sessionId, s => ({
            ...s,
            draft: "",
            blocks: [...s.blocks, { id, command, output: "..." }],
        }));

        const finish = (output: string, extra: { shell?: ShellKind; cwd?: string } = {}) =>
            updateSession(sessionId, s => ({
                ...s,
                ...extra,
                blocks: s.blocks.map(b => (b.id === id ? { ...b, output } : b)),
            }));

        ShellService.Run(sessionId, command)
            .then(r => finish(r.output, { shell: r.shell as ShellKind, cwd: r.cwd }))
            .catch(e => finish(String(e)));
    };

    return (
        <div className=" flex flex-col w-full h-full min-w-0 min-h-0">
            <div className="flex gap-2 items-center h-full w-full">
                <div
                    className="!cursor-default terminal-body bg-charcoal h-full flex-1 min-h-0 max-h-none w-full"
                    onClick={() => {
                        // não rouba o foco de quem está selecionando texto
                        if (!window.getSelection()?.toString()) inputRef.current?.focus();
                    }}
                >
                    {blocks.map(b => (
                        <div key={b.id} className="!cursor-default cmd-block">
                            <div className="prompt-row">
                                <span className="prompt-symbol">❯</span>
                                <span>{b.command}</span>
                            </div>
                            <div className="output-block">
                                <div className="tone-muted whitespace-pre-wrap">{b.output}</div>
                            </div>
                        </div>
                    ))}

                    <form onSubmit={handleSubmit} className="!cursor-default prompt-input-row">
                        <span className="prompt-symbol">❯</span>
                        <input
                            ref={inputRef}
                            className="prompt-input !cursor-default"
                            onFocus={() => setActive(sessionId)}
                            onKeyDown={handleKeyDown}
                            value={draft}
                            onChange={e => setDraft(e.target.value)}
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