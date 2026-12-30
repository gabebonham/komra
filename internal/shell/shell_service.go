package shell

import (
	"bufio"
	"encoding/base64"
	"errors"
	"fmt"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"syscall"
	"unicode/utf16"
)

const marker = "__KOMRA_END__|"

type Result struct {
	Output string `json:"output"`
	Shell  string `json:"shell"`
	Cwd    string `json:"cwd"`
}

type proc struct {
	cmd *exec.Cmd
	in  io.WriteCloser
	out *bufio.Reader
}

type session struct {
	running  *proc      // protegido por ShellService.mu
	canceled bool       // protegido por ShellService.mu
	run      sync.Mutex // um comando por vez
	current  string
	cwd      string
	procs    map[string]*proc // protegido por ShellService.mu
}

type ShellService struct {
	mu       sync.Mutex
	sessions map[string]*session
}

func New() *ShellService {
	return &ShellService{sessions: map[string]*session{}}
}

func (s *ShellService) Run(id, command string) (Result, error) {
	ss := s.getSession(id)
	ss.run.Lock()
	defer ss.run.Unlock()

	// comandos que trocam de shell
	target := ""
	switch strings.ToLower(strings.TrimSpace(command)) {
	case "bash":
		target = "bash"
	case "powershell", "pwsh", "exit":
		target = "ps"
	}

	if target != "" {
		// leva a pasta atual para o outro shell
		if _, err := s.exec(ss, target, cdCommand(target, ss.cwd)); err != nil {
			return Result{}, err
		}
		ss.current = target
		return Result{Shell: ss.current, Cwd: ss.cwd}, nil
	}

	out, err := s.exec(ss, ss.current, command)
	if err != nil {
		return Result{}, err
	}
	return Result{Output: out, Shell: ss.current, Cwd: ss.cwd}, nil
}

func cdCommand(kind, dir string) string {
	if kind == "bash" {
		return "cd '" + strings.ReplaceAll(dir, "'", `'\''`) + "'"
	}
	return "Set-Location -LiteralPath '" + strings.ReplaceAll(dir, "'", "''") + "'"
}

func (s *ShellService) exec(ss *session, kind, command string) (string, error) {
	s.mu.Lock()
	p := ss.procs[kind]
	if p == nil {
		var err error
		if p, err = start(kind, ss.cwd); err != nil {
			ss.running, ss.canceled = p, false
			s.mu.Unlock()
			defer func() {
				s.mu.Lock()
				ss.running = nil
				s.mu.Unlock()
			}()
			return "", err
		}
		ss.procs[kind] = p
	}
	s.mu.Unlock()

	b := base64.StdEncoding.EncodeToString([]byte(command))
	var line string
	if kind == "bash" {
		line = fmt.Sprintf("eval \"$(echo %s | base64 -d)\" </dev/null 2>&1; printf '\\n%s%%s\\n' \"$(pwd -W)\"\n", b, marker)
	} else {
		line = fmt.Sprintf("try { . { Invoke-Expression ([Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('%s'))) } *>&1 | Out-String -Stream -Width 200 | ForEach-Object { [Console]::Out.WriteLine($_) } } catch { [Console]::Out.WriteLine(($_ | Out-String)) }; [Console]::Out.WriteLine(); [Console]::Out.WriteLine('%s' + $PWD.ProviderPath)\n\n", b, marker)
	}

	if _, err := io.WriteString(p.in, line); err != nil {
		s.drop(ss, kind)
		return "", err
	}

	var out strings.Builder
	for {
		l, err := p.out.ReadString('\n')
		if i := strings.Index(l, marker); i >= 0 {
			ss.cwd = strings.TrimSpace(l[i+len(marker):])
			return strings.Trim(out.String(), "\r\n"), nil
		}
		out.WriteString(l)
		if err != nil {
			s.drop(ss, kind)
			s.mu.Lock()
			canceled := ss.canceled
			s.mu.Unlock()
			if canceled {
				return strings.TrimSpace(out.String() + "\n^C"), nil
			}
			return "", errors.New("o shell foi encerrado: " + out.String())
		}
	}
}

func start(kind, dir string) (*proc, error) {
	var cmd *exec.Cmd
	var init string

	if kind == "bash" {
		path, err := findGitBash()
		if err != nil {
			return nil, err
		}
		cmd = exec.Command(path, "--login")
		init = "shopt -s expand_aliases; [ -f ~/.bashrc ] && . ~/.bashrc\n"
	} else {
		exe, err := exec.LookPath("pwsh.exe")
		if err != nil {
			exe = "powershell.exe"
		}
		cmd = exec.Command(exe, "-NoLogo", "-Command", "-")
		init = "[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false); $ProgressPreference = 'SilentlyContinue'; if ($PSStyle) { $PSStyle.OutputRendering = 'PlainText' }\n"
	}

	cmd.Env = append(os.Environ(), "CHERE_INVOKING=1")
	cmd.SysProcAttr = &syscall.SysProcAttr{HideWindow: true, CreationFlags: 0x08000000} // sem janela de console

	in, err := cmd.StdinPipe()
	if err != nil {
		return nil, err
	}
	out, err := cmd.StdoutPipe()
	if err != nil {
		return nil, err
	}
	cmd.Stderr = cmd.Stdout
	if info, err := os.Stat(dir); err == nil && info.IsDir() {
		cmd.Dir = dir
	}
	if err := cmd.Start(); err != nil {
		return nil, err
	}
	if _, err := io.WriteString(in, init); err != nil {
		return nil, err
	}
	return &proc{cmd: cmd, in: in, out: bufio.NewReader(out)}, nil
}
func (s *ShellService) Cancel(id string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	ss := s.sessions[id]
	if ss == nil || ss.running == nil {
		return
	}
	ss.canceled = true
	k := exec.Command("taskkill", "/T", "/F", "/PID", strconv.Itoa(ss.running.cmd.Process.Pid))
	k.SysProcAttr = &syscall.SysProcAttr{HideWindow: true, CreationFlags: 0x08000000}
	_ = k.Run()
}

// Não use LookPath("bash"): no Windows pode cair no bash do WSL.
func findGitBash() (string, error) {
	paths := []string{
		filepath.Join(os.Getenv("ProgramFiles"), "Git", "bin", "bash.exe"),
		filepath.Join(os.Getenv("LocalAppData"), "Programs", "Git", "bin", "bash.exe"),
	}
	if git, err := exec.LookPath("git"); err == nil {
		paths = append(paths, filepath.Join(filepath.Dir(git), "..", "bin", "bash.exe"))
	}
	for _, p := range paths {
		if _, err := os.Stat(p); err == nil {
			return p, nil
		}
	}
	return "", errors.New("Git Bash não encontrado")
}

func kill(p *proc) {
	_ = p.cmd.Process.Kill()
	go p.cmd.Wait()
}

func (s *ShellService) drop(ss *session, kind string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if p := ss.procs[kind]; p != nil {
		kill(p)
		delete(ss.procs, kind)
	}
}

func (s *ShellService) Close(id string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if ss := s.sessions[id]; ss != nil {
		for kind, p := range ss.procs {
			kill(p)
			delete(ss.procs, kind)
		}
		delete(s.sessions, id)
	}
}

func (s *ShellService) ServiceShutdown() error {
	s.mu.Lock()
	defer s.mu.Unlock()
	for _, ss := range s.sessions {
		for _, p := range ss.procs {
			kill(p)
		}
	}
	return nil
}
func (s *ShellService) getSession(id string) *session {
	s.mu.Lock()
	defer s.mu.Unlock()
	ss := s.sessions[id]
	if ss == nil {
		home, _ := os.UserHomeDir()
		ss = &session{current: "ps", cwd: home, procs: map[string]*proc{}}
		s.sessions[id] = ss
	}
	return ss
}

type Completion struct {
	Start  int      `json:"start"`
	Length int      `json:"length"`
	Items  []string `json:"items"`
}

func (s *ShellService) Complete(id, line string, cursor int) (Completion, error) {
	ss := s.getSession(id)
	if !ss.run.TryLock() { // há um comando rodando
		return Completion{}, nil
	}
	defer ss.run.Unlock()

	u := utf16.Encode([]rune(line))
	cursor = max(0, min(cursor, len(u)))

	var res Completion
	var script string
	if ss.current == "bash" {
		prefix := string(utf16.Decode(u[:cursor]))
		i := strings.LastIndexAny(prefix, " \t") + 1
		word := "'" + strings.ReplaceAll(prefix[i:], "'", `'\''`) + "'"
		res.Start = len(utf16.Encode([]rune(prefix[:i])))
		res.Length = cursor - res.Start
		if i == 0 {
			script = "compgen -c -- " + word + " | head -50"
		} else {
			script = "compgen -f -- " + word + ` | head -50 | while IFS= read -r f; do [ -d "$f" ] && echo "$f/" || echo "$f"; done`
		}
	} else {
		script = fmt.Sprintf("$r = TabExpansion2 -inputScript '%s' -cursorColumn %d\n\"$($r.ReplacementIndex) $($r.ReplacementLength)\"\n$r.CompletionMatches | Select-Object -First 50 -ExpandProperty CompletionText",
			strings.ReplaceAll(line, "'", "''"), cursor)
	}

	out, err := s.exec(ss, ss.current, script)
	if err != nil {
		return Completion{}, err
	}
	lines := strings.Split(strings.ReplaceAll(out, "\r", ""), "\n")
	if ss.current != "bash" {
		fmt.Sscan(lines[0], &res.Start, &res.Length)
		lines = lines[1:]
		if res.Start < 0 {
			return Completion{}, nil
		}
	}
	for _, l := range lines {
		if l != "" {
			res.Items = append(res.Items, l)
		}
	}
	return res, nil
}
