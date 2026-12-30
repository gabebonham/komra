import { useEffect, useState, type KeyboardEvent, type MouseEvent, type RefObject } from "react";
import { Clipboard } from "@wailsio/runtime";

export function useTerminalClipboard(
    paneRef: RefObject<HTMLDivElement | null>,
    inputRef: RefObject<HTMLInputElement | null>,
    setDraft: (value: string) => void,
    onCancel: () => void,
) {
    const [pos, setPos] = useState<{ x: number; y: number; text: string } | null>(null);

    function getSelected() {
        const input = inputRef.current;
        if (input && document.activeElement === input && input.selectionStart !== input.selectionEnd) {
            return input.value.slice(input.selectionStart!, input.selectionEnd!);
        }
        const sel = window.getSelection();
        if (sel && !sel.isCollapsed && paneRef.current?.contains(sel.anchorNode)) return sel.toString();
        return "";
    }

    async function copy(text: string) {
        await Clipboard.SetText(text);
        window.getSelection()?.removeAllRanges();
        const input = inputRef.current;
        input?.setSelectionRange(input.selectionEnd, input.selectionEnd);
    }

    async function paste() {
        const text = (await Clipboard.Text()).replace(/[\r\n]+$/, "").replace(/\r?\n/g, "; ");
        const input = inputRef.current;
        if (!input || !text) return;
        const start = input.selectionStart ?? input.value.length;
        const end = input.selectionEnd ?? start;
        setDraft(input.value.slice(0, start) + text + input.value.slice(end));
        requestAnimationFrame(() => {
            input.focus();
            input.setSelectionRange(start + text.length, start + text.length);
        });
    }

    function onKeyDown(e: KeyboardEvent) {
        if (e.key === "Escape") return setPos(null);
        if (!e.ctrlKey || e.altKey) return; // altKey: não atrapalha o AltGr
        const key = e.key.toLowerCase();
        if (key === "c") {
            e.preventDefault();
            const text = getSelected();
            if (text) copy(text);
            else onCancel();
        }
        if (key === "v") {
            e.preventDefault();
            paste();
        }
    }

    function onContextMenu(e: MouseEvent) {
        e.preventDefault();
        setPos({
            x: Math.min(e.clientX, window.innerWidth - 150),
            y: Math.min(e.clientY, window.innerHeight - 90),
            text: getSelected(),
        });
    }

    useEffect(() => {
        const close = () => setPos(null);
        window.addEventListener("mousedown", close);
        window.addEventListener("blur", close);
        return () => {
            window.removeEventListener("mousedown", close);
            window.removeEventListener("blur", close);
        };
    }, []);

    const item = "block w-full px-3 py-1 text-left hover:bg-white/10 disabled:opacity-40";

    const menu = pos && (
        <div
            className="fixed z-50 w-36 rounded border border-white/20 bg-neutral-900 py-1 text-sm text-white"
            style={{ left: pos.x, top: pos.y }}
            onMouseDown={e => { e.preventDefault(); e.stopPropagation(); }}
        >
            <button type="button" className={item} disabled={!pos.text}
                onClick={() => { copy(pos.text); setPos(null); }}>Copiar</button>
            <button type="button" className={item}
                onClick={() => { paste(); setPos(null); }}>Colar</button>
        </div>
    );

    return { onKeyDown, onContextMenu, menu };
}